import { expect, test } from '@playwright/test';

import { dearestFirst, figure, openKeypad, openTill, poundsFrom, pressAmount, seedSubtotalAbove, wholeMenuMinor } from './helpers/seed';

/*
 * The order must always be payable, and a six-digit figure must not break the
 * frame (FR-029, FR-030, SC-010).
 *
 * Added after end-to-end testing found a dead-end: the keypad entry was capped
 * at five digits, so once the total passed 99,999 SDG the cashier could not
 * tender what was owed. With no clear-order and no complete-sale control on
 * this screen, the till stuck in a permanent underpayment and the only way out
 * was to decrement items one tap at a time. Eleven taps of the dearest item
 * reached it.
 *
 * The cap is a real constraint, not a bug in itself — it stops a keypad mash
 * from producing a figure that breaks the panel. What matters is that it sits
 * above any total the fixtures can reach, and that the wider figure it now
 * admits still fits.
 */

const MAX_ENTRY_DIGITS = 6;

test.beforeEach(async ({ page }) => {
  await openTill(page);
  await page.waitForSelector('[data-region="rail"] [data-tab]');
});

test('the keypad ceiling sits above the dearest order the menu can produce', () => {
  // Arithmetic, not rendering: if this fails the screen cannot be paid, whatever
  // it looks like. One of every item is the ceiling of a single-tap-each order;
  // quantities go higher, so the cap carries real headroom above it.
  const ceiling = 10 ** MAX_ENTRY_DIGITS - 1; // in whole pounds
  expect(wholeMenuMinor).toBeLessThan(ceiling);
});

test('an order past the old five-digit ceiling can still be paid in full (FR-029)', async ({
  page,
}) => {
  // 113,800 SDG territory — comfortably past 99,999, reached the way a cashier
  // would reach it.
  await seedSubtotalAbove(page, 100_000);

  const total = poundsFrom(await figure(page, 'total'));
  expect(total, 'the seeded total should exceed the old five-digit cap').toBeGreaterThan(
    99_999,
  );

  await pressAmount(page, total);

  // The exact amount was enterable: received matches, and nothing is owed.
  expect(poundsFrom(await figure(page, 'received'))).toBe(total);
  expect(poundsFrom(await figure(page, 'change'))).toBe(0);

  await expect(page.locator('[data-region="change-window"]')).toHaveAttribute(
    'data-underpaid',
    'false',
  );
});

test('a six-digit change due neither clips nor widens the panel (SC-010)', async ({
  page,
}) => {
  const widthBefore = (await page.locator('[data-region="panel"]').boundingBox())!
    .width;

  await seedSubtotalAbove(page, 100_000);

  /*
   * The shortfall is KEYED now, where it used to arrive by itself.
   *
   * An untouched received field used to read zero, so seeding a six-figure
   * order was enough to put a six-figure shortfall in the window. The received
   * amount now defaults to the order total (Ruling D), so an untouched order
   * of any size shows a change of nothing — which is the point of the default
   * and leaves this test with no six-digit figure to measure.
   *
   * One pound received against a six-figure order is the same shortfall the
   * test always meant, reached deliberately. The first key replaces the
   * default rather than appending to it.
   */
  await openKeypad(page);
  await page.locator('[data-key="1"]').click();

  const change = page.locator('[data-figure="change"]');
  await expect(change).toContainText(/\d{3},\d{3}/);

  const geometry = await change.evaluate((el) => {
    const win = el.closest('[data-region="change-window"]')!;
    const e = el.getBoundingClientRect();
    const w = win.getBoundingClientRect();
    return {
      escapesWindow: e.left < w.left - 1 || e.right > w.right + 1,
      overflowsOwnBox: el.scrollWidth > el.clientWidth + 1,
      ellipsis: (el.textContent ?? '').includes('…'),
    };
  });

  expect(geometry.escapesWindow, 'the change figure escapes its window').toBe(false);
  expect(geometry.overflowsOwnBox, 'the change figure overflows its box').toBe(false);
  expect(geometry.ellipsis, 'the change figure is truncated').toBe(false);

  expect(
    (await page.locator('[data-region="panel"]').boundingBox())!.width,
  ).toBe(widthBefore);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    ),
    'a six-digit figure introduced horizontal scroll',
  ).toBe(false);
});

test('the keypad still refuses a digit past the cap (SC-010)', async ({ page }) => {
  await openKeypad(page);
  for (let i = 0; i < MAX_ENTRY_DIGITS + 3; i++) {
    await page.locator('[data-key="9"]').click();
  }
  const received = await figure(page, 'received');
  expect(String(poundsFrom(received))).toHaveLength(MAX_ENTRY_DIGITS);
});

test('repeated taps on one card all register, as one line (FR-021)', async ({
  page,
}) => {
  // A cashier ringing up twenty of something taps fast. Every tap must land,
  // and it must stay one line.
  const item = dearestFirst.find((i) => i.categoryId === 'grills')!;
  const card = page.locator(`[data-item="${item.id}"]`);
  for (let i = 0; i < 20; i++) await card.click();

  await expect(page.locator('[data-line]')).toHaveCount(1);
  await expect(page.locator('[data-figure="qty"]')).toHaveText('20');
  expect(poundsFrom(await figure(page, 'subtotal'))).toBe(
    item.priceMinor * 20,
  );
});

test('decrementing past empty settles at zero rather than going negative (FR-023)', async ({
  page,
}) => {
  const item = dearestFirst.find((i) => i.categoryId === 'grills')!;
  const card = page.locator(`[data-item="${item.id}"]`);
  for (let i = 0; i < 5; i++) await card.click();

  const less = page.locator('[data-line]').first().getByRole('button', {
    name: 'أقل',
  });
  // Ten presses against five items: the extra five must be absorbed.
  for (let i = 0; i < 10; i++) {
    if (await less.isVisible()) await less.click();
  }

  await expect(page.locator('[data-line]')).toHaveCount(0);
  await expect(page.locator('[data-region="order-empty"]')).toBeVisible();
  expect(poundsFrom(await figure(page, 'subtotal'))).toBe(0);
  expect(poundsFrom(await figure(page, 'total'))).toBe(0);
});
