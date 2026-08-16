import { expect, test } from '@playwright/test';

import { defaultSeed, installMockIpc } from './helpers/mockIpc';
import { figure, openTill, poundsFrom } from './helpers/seed';

/*
 * T139 — the shift lifecycle (FR-038, FR-042, FR-044, SC-011).
 *
 * Open with a float, record a payout, close with a counted amount, and see the
 * correct expected figure and variance.
 *
 * The figures are hand-calculated and they are the same ones
 * `tests/unit/shiftMath.test.ts`, `domain/shifts.rs`, and
 * design-plan-002.md §B.1.4 all reconcile against — one worked day, checked at
 * every layer, rather than three plausible days that never meet.
 *
 *   2,000 float + 38,400 cash sales − 1,500 payout = 38,900 expected
 *   38,600 counted − 38,900 expected               = −300 variance
 */

/** A seed with no shift open, so the spec can open one itself. */
function noShift() {
  return { ...defaultSeed(), shifts: [] };
}

/** A seed with an open shift and a day's takings already on it. */
function tradedDay() {
  const seed = defaultSeed();
  seed.orders = [
    order(seed.shifts[0]!.id, 1, 30_000, 'cash', null),
    order(seed.shifts[0]!.id, 2, 8_400, 'cash', null),
    order(seed.shifts[0]!.id, 3, 12_000, 'bank', 'bank-khartoum'),
  ];
  return seed;
}

function order(
  shiftId: string,
  orderNumber: number,
  totalMinor: number,
  method: 'cash' | 'bank',
  bankAccountId: string | null,
) {
  return {
    id: `o${orderNumber}`,
    orderNumber,
    businessDate: '2026-08-16',
    shiftId,
    createdAt: '2026-08-16T12:00:00',
    lines: [],
    subtotalMinor: totalMinor,
    discountType: null,
    discountValue: null,
    discountAmountMinor: 0,
    totalMinor,
    method,
    bankAccountId,
    referenceNo: bankAccountId ? `REF-${orderNumber}` : null,
    receivedMinor: method === 'cash' ? totalMinor : null,
    isVoided: false,
    voidReason: null,
    voidedByUserId: null,
  };
}

/** Keys `pounds` on whichever money pad is currently on screen. */
async function key(page: import('@playwright/test').Page, pounds: number) {
  for (const digit of String(pounds)) {
    await page.locator(`[data-key="${digit}"]`).click();
  }
}

test('a shift opens with a counted float (FR-038)', async ({ page }) => {
  await installMockIpc(page, {}, noShift());
  await openTill(page, 'cashier');

  // FR-040 — with no open shift, this is what the till is.
  await expect(page.locator('[data-screen="shift-open"]')).toBeVisible();

  await key(page, 2000);
  await expect(page.locator('[data-figure="opening-float"]')).toContainText('2,000');

  await page.locator('[data-action="open-shift"]').click();

  // The till arrives. The float screen is gone, not merely hidden.
  await expect(page.locator('[data-region="grid"]')).toBeVisible();
  await expect(page.locator('[data-screen="shift-open"]')).toHaveCount(0);
});

test('a payout is recorded with an amount and a reason (FR-042)', async ({ page }) => {
  await installMockIpc(page, {}, defaultSeed());
  await openTill(page, 'cashier');

  await page.locator('[data-nav="shift"]').click();
  await page.locator('[data-action="open-payout"]').click();
  await expect(page.locator('[data-screen="payout"]')).toBeVisible();

  // §B.3 Change 2 — the consequence is in the label BEFORE anything is typed,
  // not only on refusal. That is what makes the reasons useful to the owner.
  await expect(page.locator('[data-field]').first()).toContainText('يظهر في تقرير الوردية');

  // Both fields are required, so the action is inert until both are given.
  await expect(page.locator('[data-action="record-payout"]')).toBeDisabled();
  await key(page, 1500);
  await expect(page.locator('[data-action="record-payout"]')).toBeDisabled();
  await page.locator('[data-control="payout-reason"]').fill('أسطوانة غاز');
  await expect(page.locator('[data-action="record-payout"]')).toBeEnabled();

  await page.locator('[data-action="record-payout"]').click();

  // Recorded, and the till comes straight back — the interruption is over.
  await expect(page.locator('[data-region="grid"]')).toBeVisible();
});

test('closing shows the expected figure and the variance (FR-044, SC-011)', async ({
  page,
}) => {
  await installMockIpc(page, {}, tradedDay());
  await openTill(page, 'cashier');

  // The 1,500 payout, on top of the seeded 38,400 of cash takings.
  await page.locator('[data-nav="shift"]').click();
  await page.locator('[data-action="open-payout"]').click();
  await key(page, 1500);
  await page.locator('[data-control="payout-reason"]').fill('أسطوانة غاز');
  await page.locator('[data-action="record-payout"]').click();

  await page.locator('[data-nav="shift"]').click();
  await page.locator('[data-action="open-close-shift"]').click();
  await expect(page.locator('[data-screen="shift-close"]')).toBeVisible();

  // The opening float is in front of the cashier while they key the count.
  await expect(page.locator('[data-figure="opening-float"]')).toContainText('2,000');

  await key(page, 38600);
  await page.locator('[data-action="close-shift"]').click();

  await expect(page.locator('[data-step="handover"]')).toBeVisible();
  expect(poundsFrom(await figure(page, 'handover-expected'))).toBe(38_900);
  expect(poundsFrom(await figure(page, 'handover-counted'))).toBe(38_600);
  expect(poundsFrom(await figure(page, 'variance'))).toBe(-300);
});

/*
 * §B.1.4: variance takes `--color-alert` when SHORT only. An over is a
 * miscount in the other direction and is **never red merely for being
 * non-zero** — the screen exists to surface a shortfall, and colouring both
 * ends alike would spend the alert on the case that is not the problem.
 *
 * Compared against the resolved token rather than a literal, so the assertion
 * survives a value change in `theme.css` and fails on a role change (FR-094).
 */
async function closeAndReadTone(
  page: import('@playwright/test').Page,
  counted: number,
): Promise<string> {
  await page.locator('[data-nav="shift"]').click();
  await page.locator('[data-action="open-close-shift"]').click();
  await key(page, counted);
  await page.locator('[data-action="close-shift"]').click();
  await expect(page.locator('[data-step="handover"]')).toBeVisible();
  return page
    .locator('[data-figure="variance-tone"]')
    .evaluate((element) => getComputedStyle(element).color);
}

async function alertColour(page: import('@playwright/test').Page): Promise<string> {
  return page.evaluate(() => {
    const probe = document.createElement('span');
    probe.style.color = 'var(--color-alert)';
    document.body.append(probe);
    const resolved = getComputedStyle(probe).color;
    probe.remove();
    return resolved;
  });
}

test('a shortfall is marked in alert (FR-044)', async ({ page }) => {
  // 40,400 expected (2,000 float + 38,400 cash, no payout). Counted 40,000.
  await installMockIpc(page, {}, tradedDay());
  await openTill(page, 'cashier');

  const tone = await closeAndReadTone(page, 40_000);
  expect(tone).toBe(await alertColour(page));
  expect(poundsFrom(await figure(page, 'variance'))).toBe(-400);
});

test('an over is a variance but is not marked in alert (FR-044)', async ({ page }) => {
  await installMockIpc(page, {}, tradedDay());
  await openTill(page, 'cashier');

  const tone = await closeAndReadTone(page, 40_900);
  expect(tone).not.toBe(await alertColour(page));
  // Still reported — an over is a miscount, and reporting it as zero would
  // hide it.
  expect(poundsFrom(await figure(page, 'variance'))).toBe(500);
});

test('the shift-open screen offers no way to dismiss it (§B.1.1 rule 6)', async ({
  page,
}) => {
  // FR-040 means there is nothing to go back to. A dialog you cannot close is a
  // failed dialog; this is not a dialog, and the absence of `إلغاء` is the
  // honest expression of that.
  await installMockIpc(page, {}, noShift());
  await openTill(page, 'cashier');

  await expect(page.locator('[data-screen="shift-open"]')).toBeVisible();
  await expect(page.locator('[data-action="cancel-shift"]')).toHaveCount(0);
  await expect(page.locator('[data-action="cancel-close"]')).toHaveCount(0);

  // Escape does not rescue it either — there is no state behind it to return to.
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-screen="shift-open"]')).toBeVisible();

  // Signing out remains reachable, which is the one other legitimate action.
  await expect(page.locator('[data-nav="logout"]')).toBeVisible();
});
