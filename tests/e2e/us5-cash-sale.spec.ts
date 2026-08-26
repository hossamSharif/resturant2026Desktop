import { expect, test } from '@playwright/test';

import { defaultSeed, installMockIpc } from './helpers/mockIpc';
import { figure, openKeypad, openTill, poundsFrom, seedOrder } from './helpers/seed';

/*
 * T170 — a cash sale, first tap to committed, by touch alone (SC-013, FR-057).
 *
 * SC-013's budget is **30 seconds**. This spec measures the real thing: every
 * step is a click on a control a thumb can reach, with no keyboard anywhere,
 * and the clock runs from the first item tap to the moment the till is ready
 * for the next customer.
 *
 * It is not a benchmark of the machine — it is a bound on the number of taps
 * the design imposes. A flow that grew a confirmation dialog would fail here
 * long before it got slow.
 */

const ITEM = 'shawaya-dani';

test.beforeEach(async ({ page }) => {
  await installMockIpc(page, {}, defaultSeed());
  await openTill(page, 'cashier');
});

test('first item tap to committed sale, by touch alone, under 30 seconds (SC-013)', async ({
  page,
}) => {
  const started = Date.now();

  await seedOrder(page, [ITEM]);
  const total = poundsFrom(await figure(page, 'total'));
  expect(total).toBeGreaterThan(0);

  // Cash is preselected, so the method needs no tap on the common path.
  await expect(page.locator('[data-method="cash"]')).toHaveAttribute(
    'aria-checked',
    'true',
  );

  // Key a round amount above the total, on the pad the cashier already knows.
  await openKeypad(page);
  for (const digit of '5000') await page.locator(`[data-key="${digit}"]`).click();

  await page.locator('[data-action="commit-order"]').click();

  // The till is ready for the next customer: the order is cleared, the grid is
  // back, and no confirmation stands between the two.
  await expect(page.locator('[data-line]')).toHaveCount(0);
  await expect(page.locator('[data-region="grid"] [data-item]').first()).toBeVisible();

  expect(Date.now() - started).toBeLessThan(30_000);
});

test('change due is shown before committing (FR-057)', async ({ page }) => {
  await seedOrder(page, [ITEM]);
  const total = poundsFrom(await figure(page, 'total'));

  await openKeypad(page);
  for (const digit of '5000') await page.locator(`[data-key="${digit}"]`).click();

  // The signature element carries it, at the largest size on the screen.
  expect(poundsFrom(await figure(page, 'change'))).toBe(5_000 - total);
});

test('the commit action is inert while the cash is short (FR-057)', async ({
  page,
}) => {
  /*
   * WHAT CHANGED: the untouched state is no longer a short payment.
   *
   * This used to open with "nothing received yet → disabled", which was true
   * while an untouched received field read as zero. The received amount now
   * DEFAULTS to the order total — the exact payment is the common case at this
   * counter and making it cost four keypresses made the till slower than the
   * paper it replaced — so an order that is complete is settleable the moment
   * it is complete.
   *
   * FR-057 is untouched and is still what this asserts: cash that does not
   * cover the total cannot settle the sale. It just takes keying a short
   * amount to get there now, rather than keying nothing.
   */
  await seedOrder(page, [ITEM]);

  // The exact payment is the default, so the action is live immediately.
  await expect(page.locator('[data-action="commit-order"]')).toBeEnabled();

  // Underpaid — one pound short of anything the order could cost. The first
  // key REPLACES the default rather than appending to it.
  await openKeypad(page);
  await page.locator('[data-key="1"]').click();
  await expect(page.locator('[data-action="commit-order"]')).toBeDisabled();

  for (const digit of '0000') await page.locator(`[data-key="${digit}"]`).click();
  await expect(page.locator('[data-action="commit-order"]')).toBeEnabled();

  // Clearing the entry hands the field back to the default, so the cashier
  // cannot get stuck behind a shortfall they deleted their way into.
  for (let i = 0; i < 5; i++) await page.locator('[data-key="back"]').click();
  await expect(page.locator('[data-action="commit-order"]')).toBeEnabled();
});

test('an empty order cannot be committed', async ({ page }) => {
  await expect(page.locator('[data-line]')).toHaveCount(0);
  await expect(page.locator('[data-action="commit-order"]')).toBeDisabled();
});

test('a short cash payment that reaches Rust is refused without losing the order', async ({
  page,
}) => {
  /*
   * The disabled action is the courtesy; FR-057 is enforced in `commit_order`.
   * This drives the refusal path directly, because the property that matters
   * is what the till does with a `Validation` — and it must not discard the
   * order in front of a waiting customer.
   */
  await installMockIpc(
    page,
    {
      commit_order: {
        __throw: {
          kind: 'Validation',
          message: 'المبلغ المستلم أقل من الإجمالي. المطلوب 3800.',
        },
      },
    },
    defaultSeed(),
  );
  await openTill(page, 'cashier');
  await seedOrder(page, [ITEM]);
  await openKeypad(page);
  for (const digit of '9999') await page.locator(`[data-key="${digit}"]`).click();

  await page.locator('[data-action="commit-order"]').click();

  const refusal = page.locator('[data-figure="commit-refusal"]');
  await expect(refusal).toBeVisible();
  // The Arabic message is shown, not recomposed — it already says what to do.
  await expect(refusal).toContainText('المبلغ المستلم أقل');

  await page.locator('[data-action="dismiss-refusal"]').click();
  // Every line is still there.
  await expect(page.locator('[data-line]')).toHaveCount(1);
});

test('the whole sale is reachable without a keyboard (FR-096, SC-013)', async ({
  page,
}) => {
  /*
   * Asserted as a property of the controls rather than by not typing: every
   * element the flow touches is a real button, so there is no text input on
   * the cash path at all.
   */
  await seedOrder(page, [ITEM]);
  await openKeypad(page);
  for (const digit of '5000') await page.locator(`[data-key="${digit}"]`).click();

  const inputs = await page.locator('[data-region="panel"] input, [data-region="keypad-float"] input').count();
  expect(inputs).toBe(0);
});
