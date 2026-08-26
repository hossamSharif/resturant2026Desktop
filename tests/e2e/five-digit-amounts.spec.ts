import { expect, test } from '@playwright/test';

import { catalogItems, categories } from '../../src/fixtures/catalog';
import { openKeypad, openTill } from './helpers/seed';

/*
 * T049 — five-digit amounts render in full, and the panel does not grow
 * (FR-012a, SC-010).
 *
 * The failure this guards against is quiet: an order crosses ten thousand
 * pounds, the total gains a character, and the panel widens by a few pixels —
 * moving every control in it. That is the muscle-memory failure the brief
 * calls out, and it only appears at the end of a busy order.
 */

const first = categories[0]!;
const grills = catalogItems.filter((i) => i.categoryId === first.id);

/** The dearest items, so the total reaches five digits in few taps. */
const dearest = [...grills].sort((a, b) => b.priceMinor - a.priceMinor);

const FIVE_DIGITS = /\d{2},\d{3}/;

test.beforeEach(async ({ page }) => {
  await openTill(page);
  await page.waitForSelector('[data-region="rail"] [data-tab]');
});

test('subtotal, discount, and total render in full at five digits (FR-012a)', async ({
  page,
}) => {
  const widthBefore = (await page.locator('[data-region="panel"]').boundingBox())!
    .width;

  // Push the subtotal past ten thousand pounds.
  let subtotal = 0;
  for (const item of dearest) {
    await page.locator(`[data-item="${item.id}"]`).click();
    subtotal += item.priceMinor;
    if (subtotal >= 1_500_000) break;
  }

  const total = page.locator('[data-figure="total"]');
  await expect(total).toContainText(FIVE_DIGITS);
  await expect(page.locator('[data-figure="subtotal"]')).toContainText(FIVE_DIGITS);

  /*
   * WHAT THIS ASSERTS REVERSED, DELIBERATELY (FR-032, SC-010).
   *
   * It used to require the `ج.س` marker to travel with every figure — "never
   * dropped to save room" — and that was the right rule while the marker was
   * part of what an amount IS on screen. It is not any more: the marker is
   * stripped for the screen and kept on the printed documents, which are the
   * only place it does work (a receipt leaves the building and has to name its
   * currency; a till in a Sudanese restaurant does not).
   *
   * The underlying concern is unchanged and is what is checked now: at five
   * digits the FIGURE is intact and nothing has been dropped to make it fit.
   * So the assertion inverts rather than disappearing — if the marker ever
   * comes back to the screen, this fails and somebody has to decide again.
   */
  for (const figure of ['total', 'subtotal', 'discount']) {
    await expect(page.locator(`[data-figure="${figure}"]`)).not.toContainText('ج.س');
  }

  const widthAfter = (await page.locator('[data-region="panel"]').boundingBox())!
    .width;
  expect(widthAfter).toBe(widthBefore);
});

test('no footer figure is truncated or clipped at five digits (SC-010)', async ({
  page,
}) => {
  let subtotal = 0;
  for (const item of dearest) {
    await page.locator(`[data-item="${item.id}"]`).click();
    subtotal += item.priceMinor;
    if (subtotal >= 1_500_000) break;
  }

  for (const figure of ['subtotal', 'discount', 'total']) {
    const clipped = await page
      .locator(`[data-figure="${figure}"]`)
      .evaluate((el) => {
        const parent = el.parentElement!;
        const e = el.getBoundingClientRect();
        const p = parent.getBoundingClientRect();
        return {
          overflowsOwnBox: el.scrollWidth > el.clientWidth + 1,
          escapesParent: e.left < p.left - 1 || e.right > p.right + 1,
          ellipsis: (el.textContent ?? '').includes('…'),
        };
      });

    expect(clipped.overflowsOwnBox, `${figure} overflows its box`).toBe(false);
    expect(clipped.escapesParent, `${figure} escapes the footer`).toBe(false);
    expect(clipped.ellipsis, `${figure} is truncated`).toBe(false);
  }
});

test('a five-digit change due renders in full without widening the panel (SC-010)', async ({
  page,
}) => {
  const widthBefore = (await page.locator('[data-region="panel"]').boundingBox())!
    .width;

  await page.locator(`[data-item="${dearest[0]!.id}"]`).click();

  // Five 9s: the largest five-digit amount, which is what this case is about.
  await openKeypad(page);
  for (const key of ['9', '9', '9', '9', '9']) {
    await page.locator(`[data-key="${key}"]`).click();
  }

  const received = page.locator('[data-figure="received"]');
  const change = page.locator('[data-figure="change"]');
  await expect(received).toContainText(FIVE_DIGITS);
  await expect(change).toContainText(FIVE_DIGITS);
  // The marker is off the screen and stays off — see the note above.
  await expect(change).not.toContainText('ج.س');

  const escapes = await change.evaluate((el) => {
    const win = el.closest('[data-region="change-window"]')!;
    const e = el.getBoundingClientRect();
    const w = win.getBoundingClientRect();
    return e.left < w.left - 1 || e.right > w.right + 1;
  });
  expect(escapes, 'the change figure escapes the change window').toBe(false);

  expect(
    (await page.locator('[data-region="panel"]').boundingBox())!.width,
  ).toBe(widthBefore);
});

test('the keypad refuses a seventh digit (SC-010)', async ({ page }) => {
  // The cap is six digits, not five: see data-model.md's amendment and
  // tests/e2e/large-order-limits.spec.ts. A cap below a reachable total leaves
  // the cashier unable to tender what is owed.
  await openKeypad(page);
  for (const key of ['9', '8', '7', '6', '5', '4', '3']) {
    await page.locator(`[data-key="${key}"]`).click();
  }
  await expect(page.locator('[data-figure="received"]')).toContainText('987,654');
});
