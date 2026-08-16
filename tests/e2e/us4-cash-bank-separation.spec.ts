import { expect, test } from '@playwright/test';

import { defaultSeed, installMockIpc } from './helpers/mockIpc';
import { figure, openTill, poundsFrom } from './helpers/seed';

/*
 * T141 — bank amounts appear in ZERO drawer reconciliation figures
 * (FR-046, FR-047, SC-012).
 *
 * The single most expensive misreading available in this feature is treating a
 * bank transfer as cash in the drawer. §B.1.4 makes the separation structural
 * rather than careful — two blocks, separated by counter, with different
 * headings, and no total spanning them — and this spec asserts the structure
 * rather than trusting it.
 *
 * The worked day:
 *
 *   float          2,000
 *   cash sales     5,000        ← the only takings that reach the drawer
 *   bank           12,000 + 4,500 = 16,500 across two accounts
 *   expected       2,000 + 5,000 = 7,000
 *
 * 7,000 and 23,500 are deliberately far apart, and neither is a prefix of the
 * other, so a figure that wrongly included bank cannot pass by coincidence.
 */

function tradedDay() {
  const seed = defaultSeed();
  const shiftId = seed.shifts[0]!.id;
  seed.orders = [
    order(shiftId, 1, 5_000, 'cash', null),
    order(shiftId, 2, 12_000, 'bank', 'bank-khartoum'),
    order(shiftId, 3, 4_500, 'bank', 'bank-omdurman'),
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

async function closeWith(page: import('@playwright/test').Page, counted: number) {
  await page.locator('[data-nav="shift"]').click();
  await page.locator('[data-action="open-close-shift"]').click();
  for (const digit of String(counted)) {
    await page.locator(`[data-key="${digit}"]`).click();
  }
  await page.locator('[data-action="close-shift"]').click();
  await expect(page.locator('[data-step="handover"]')).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await installMockIpc(page, {}, tradedDay());
  await openTill(page, 'cashier');
});

test('the expected drawer figure excludes every bank taking (FR-046, SC-012)', async ({
  page,
}) => {
  await closeWith(page, 7_000);

  expect(poundsFrom(await figure(page, 'handover-expected'))).toBe(7_000);
  expect(poundsFrom(await figure(page, 'variance'))).toBe(0);

  // The wrong answers, named explicitly so a regression says which mistake it
  // made rather than only that a number moved.
  expect(poundsFrom(await figure(page, 'handover-expected'))).not.toBe(23_500);
  expect(poundsFrom(await figure(page, 'handover-expected'))).not.toBe(21_500);
});

test('bank is reported per account, beside the drawer and never inside it (FR-047)', async ({
  page,
}) => {
  await closeWith(page, 7_000);

  expect(poundsFrom(await figure(page, 'handover-bank-bank-khartoum'))).toBe(12_000);
  expect(poundsFrom(await figure(page, 'handover-bank-bank-omdurman'))).toBe(4_500);

  // Two accounts, two figures — FR-088 wants each separately identifiable, so
  // a single 16,500 line would be wrong even though it sums correctly.
  const bankFigures = page.locator('[data-block="bank"] [data-figure]');
  await expect(bankFigures).toHaveCount(2);
});

test('no figure anywhere on the handover sums cash and bank (SC-012)', async ({
  page,
}) => {
  await closeWith(page, 7_000);

  /*
   * The strongest form of the assertion: read EVERY money figure on the screen
   * and check that none of them is a combined total.
   *
   * That is what "never summed into one revenue number" actually means — not
   * that a particular label is absent, but that the forbidden number does not
   * appear at all. A future edit that adds an innocent-looking "إجمالي
   * الوردية" line fails here.
   */
  const rendered = await page
    .locator('[data-screen="shift-close"] [data-figure]')
    .allInnerTexts();
  const amounts = rendered.map((text) => poundsFrom(text.replace(/\s+/g, ' ')));

  for (const forbidden of [23_500, 21_500, 16_500]) {
    expect(amounts).not.toContain(forbidden);
  }
  // …while the two legitimate components are both present.
  expect(amounts).toContain(7_000);
  expect(amounts).toContain(12_000);
});

test('the bank block carries its disclaimer in the heading (§B.1.4)', async ({
  page,
}) => {
  await closeWith(page, 7_000);

  // In the heading, not in a footnote: a footnote is not read under pressure,
  // and this is the misreading the whole layout exists to prevent.
  await expect(page.locator('[data-block="bank"] h2')).toContainText(
    'لا تدخل في حساب الدرج',
  );
});

test('the cash and bank blocks are separate regions (§B.1.4)', async ({ page }) => {
  await closeWith(page, 7_000);

  const cash = page.locator('[data-block="cash"]');
  const bank = page.locator('[data-block="bank"]');
  await expect(cash).toBeVisible();
  await expect(bank).toBeVisible();

  // Neither contains the other. Nesting them would let a total legitimately
  // span both, which is the thing FR-047 forbids.
  await expect(cash.locator('[data-block="bank"]')).toHaveCount(0);
  await expect(bank.locator('[data-block="cash"]')).toHaveCount(0);

  // Separated by bare counter, not by a rule (§B.3, Change 1 — the one
  // genericness failure Pass B found in itself).
  for (const block of [cash, bank]) {
    const widths = await block.evaluate((element) => {
      const style = getComputedStyle(element);
      return [
        style.borderBlockStartWidth,
        style.borderBlockEndWidth,
        style.borderInlineStartWidth,
        style.borderInlineEndWidth,
      ];
    });
    expect(widths.every((width) => width === '0px')).toBe(true);
  }
});
