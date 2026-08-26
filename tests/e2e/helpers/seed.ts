import type { Page } from '@playwright/test';

import { catalogItems } from '../../../src/fixtures/catalog';

/*
 * Order-seeding helpers for the end-to-end suite.
 *
 * These drive the real controls — a card is tapped, a key is pressed — rather
 * than reaching into React state. A helper that seeded state directly would
 * pass while the thing the cashier actually touches was broken, which is the
 * failure the whole suite exists to catch.
 *
 * Imports come from `catalog.ts`, never `menu.ts`: the latter resolves images
 * through `import.meta.glob` and does not load outside Vite.
 */

/*
 * Reaching the till, now that FR-030 puts sign-in in front of it.
 *
 * Story 3 made the till unreachable until somebody signs in, which is exactly
 * what FR-030 asks for — and it changed the entry point for every spec written
 * before it. `page.goto('/')` now lands on the sign-in screen and waits forever
 * for a selector that will never appear.
 *
 * `openTill` is that entry point: navigate, pick the name, key the PIN, arrive.
 * It drives the real controls rather than injecting a session, for the same
 * reason `seedOrder` taps real cards — a helper that reached past the interface
 * would pass while the thing the cashier actually touches was broken.
 *
 * The ids and PINs are the ones seeded by BOTH `helpers/mockIpc.ts` and
 * `src/lib/devIpc.ts`, so a spec works whether or not it installed a mock.
 */
const SIGN_IN = {
  admin: { mock: 'u-admin', dev: 'dev-admin', pin: '4271' },
  cashier: { mock: 'u-cashier', dev: 'dev-cashier', pin: '1122' },
} as const;

/** Navigate to the application and sign in. Defaults to the administrator. */
export async function openTill(
  page: Page,
  as: 'admin' | 'cashier' = 'admin',
): Promise<void> {
  await page.goto('/');
  await signInAs(page, as);
}

/** Sign in on an already-loaded sign-in screen. */
export async function signInAs(
  page: Page,
  as: 'admin' | 'cashier' = 'admin',
): Promise<void> {
  const who = SIGN_IN[as];

  const tile = page.locator(`[data-user="${who.mock}"], [data-user="${who.dev}"]`);
  await tile.first().waitFor({ state: 'visible' });
  await tile.first().click();

  /*
   * The name is now SELECTED, then confirmed — the sign-in screen gained the
   * mock's `تأكيد الاختيار` step. This is the screen that decides whose name
   * goes on every financial row of the shift, so a mis-tap should be visible
   * before it is committed rather than only on the PIN step afterwards.
   */
  await page.locator('[data-action="confirm-user"]').click();

  for (const digit of who.pin) {
    await page.locator(`[data-key="${digit}"]`).click();
  }
  await page.locator('[data-key="done"]').click();

  // Arrived: the nav rail only exists once there is a session.
  await page.locator('[data-region="nav"]').waitFor({ state: 'visible' });
}

/** The catalogue sorted dearest first, so a total is reached in few taps. */
export const dearestFirst = [...catalogItems].sort(
  (a, b) => b.priceMinor - a.priceMinor,
);

/** One of every item on the menu, in minor units. The ceiling of a single-tap order. */
export const wholeMenuMinor = catalogItems.reduce(
  (sum, i) => sum + i.priceMinor,
  0,
);

/**
 * Brings an item's card on screen by selecting its category tab. The grid only
 * renders the selected category, so tapping an item from any other one silently
 * waits on a card that is not in the DOM.
 */
async function showCategory(page: Page, itemId: string): Promise<void> {
  const item = catalogItems.find((i) => i.id === itemId);
  if (!item) throw new Error(`no such fixture item: ${itemId}`);
  await page.locator(`[data-tab="${item.categoryId}"]`).click();
}

/** Taps each named item once, in order, switching categories as needed. */
export async function seedOrder(page: Page, itemIds: string[]): Promise<void> {
  for (const id of itemIds) {
    await showCategory(page, id);
    await page.locator(`[data-item="${id}"]`).click();
  }
}

/**
 * Taps the dearest item until the subtotal passes `poundsTarget`, and returns
 * the subtotal reached in minor units.
 *
 * T016 — the `* 100` is gone. One minor unit is one whole pound (FR-093a), so
 * the target and the returned subtotal are now the same scale, and the trap
 * this helper used to warn about — passing minor units where pounds were
 * wanted and quietly seeding an order two orders of magnitude too small — no
 * longer exists to fall into.
 */
export async function seedSubtotalAbove(
  page: Page,
  poundsTarget: number,
): Promise<number> {
  const item = dearestFirst[0]!;
  const taps = Math.ceil((poundsTarget + 1) / item.priceMinor);
  await showCategory(page, item.id);
  const card = page.locator(`[data-item="${item.id}"]`);
  for (let i = 0; i < taps; i++) await card.click();
  return taps * item.priceMinor;
}

/**
 * Brings the keypad on screen the way a cashier does: by tapping the
 * amount-received field (FR-031 as amended 2026-08-15).
 *
 * Before that amendment the pad was always mounted and this step did not
 * exist. It is idempotent, so a spec may call it without first checking.
 */
export async function openKeypad(page: Page): Promise<void> {
  const pad = page.locator('[data-region="keypad-float"]');
  if (await pad.count()) return;
  await page.locator('[data-control="received"]').click();
  await pad.waitFor({ state: 'visible' });
}

/** Dismisses the keypad by tapping the item grid, well away from the pad. */
export async function closeKeypad(page: Page): Promise<void> {
  await page.keyboard.press('Escape');
  await page.locator('[data-region="keypad-float"]').waitFor({ state: 'detached' });
}

/**
 * Presses `pounds` on the keypad, digit by digit, as a cashier would —
 * summoning the pad first if it is not already up.
 */
export async function pressAmount(page: Page, pounds: number): Promise<void> {
  await openKeypad(page);
  for (const digit of String(pounds)) {
    await page.locator(`[data-key="${digit}"]`).click();
  }
}

/** The rendered text of a `data-figure`, whitespace-collapsed. */
export async function figure(page: Page, name: string): Promise<string> {
  return (await page.locator(`[data-figure="${name}"]`).innerText())
    .replace(/\s+/g, ' ')
    .trim();
}

/** Digits only, as a number — for comparing a rendered figure against arithmetic. */
export function poundsFrom(text: string): number {
  const negative = /[-−]/.test(text);
  const digits = text.replace(/[^\d]/g, '');
  return (negative ? -1 : 1) * Number(digits);
}
