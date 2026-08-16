import { expect, test } from '@playwright/test';

import { installMockIpc } from './helpers/mockIpc';
import { figure, openTill, poundsFrom } from './helpers/seed';
import { FIXTURE_FIGURES, seedDay } from '../fixtures/seedDay';

/*
 * T223 — the daily sales and product reports (FR-083, FR-084, FR-085, FR-087,
 * FR-088).
 *
 * Same seeded fixture day, same hand-calculated figures. What this spec adds
 * over T222 is the two administrator-only reports and the date selection that
 * recalculates them.
 */

async function openReports(page: import('@playwright/test').Page, tab: string) {
  await page.locator('[data-nav="reports"]').click();
  await page.locator(`[data-tab-admin="${tab}"]`).click();
}

test.beforeEach(async ({ page }) => {
  await installMockIpc(page, {}, seedDay());
  await openTill(page, 'admin');
});

test('the daily sales report answers with the net, and shows the working (§C.3 Change 1)', async ({
  page,
}) => {
  await openReports(page, 'sales');
  await expect(page.locator('[data-screen="daily-sales-report"]')).toBeVisible();

  // ONE answer at the block-start — not three figures across the top, which is
  // a KPI strip however it is styled.
  expect(poundsFrom(await figure(page, 'answer-net'))).toBe(FIXTURE_FIGURES.netMinor);

  // …and gross and discounts are two of the three lines below it (FR-087).
  expect(poundsFrom(await figure(page, 'gross'))).toBe(FIXTURE_FIGURES.grossMinor);
  expect(poundsFrom(await figure(page, 'discounts'))).toBe(
    -FIXTURE_FIGURES.discountTotalMinor,
  );
  expect(poundsFrom(await figure(page, 'net'))).toBe(FIXTURE_FIGURES.netMinor);
});

test('income is split per account with no line summing it (FR-088, §C.1.2 rule 6)', async ({
  page,
}) => {
  await openReports(page, 'sales');

  expect(poundsFrom(await figure(page, 'cash'))).toBe(FIXTURE_FIGURES.cashSalesMinor);
  expect(poundsFrom(await figure(page, 'bank-bank-khartoum'))).toBe(
    FIXTURE_FIGURES.bankKhartoumMinor,
  );
  expect(poundsFrom(await figure(page, 'bank-bank-omdurman'))).toBe(
    FIXTURE_FIGURES.bankOmdurmanMinor,
  );

  // Three lines under `من أين جاء`, and no fourth that adds them up. The net
  // is already on the screen one group above for anyone who wants the answer
  // rather than the split.
  const sources = page.locator('[data-group="sources"] [data-figure]');
  await expect(sources).toHaveCount(3);
});

test('the order count and average ticket are the fixture day’s (FR-083)', async ({
  page,
}) => {
  await openReports(page, 'sales');

  expect(poundsFrom(await figure(page, 'order-count'))).toBe(
    FIXTURE_FIGURES.orderCount,
  );
  // 34,400 ÷ 5 = 6,880 exactly, hand-calculated. The voided order is in
  // neither the divisor nor the dividend.
  expect(poundsFrom(await figure(page, 'average-ticket'))).toBe(
    FIXTURE_FIGURES.averageTicketMinor,
  );
});

test('the product report answers with a name and a count, not money (§C.1.0)', async ({
  page,
}) => {
  await openReports(page, 'products');
  await expect(page.locator('[data-screen="product-report"]')).toBeVisible();

  // دجاج: 2 + 4 = 6, the most of anything on the day. شواية sold 3 — the
  // voided order's fourth is absent, which is what makes 3 rather than 4 the
  // assertion worth making.
  const answer = await figure(page, 'answer-best-seller');
  expect(answer).toContain('دجاج');
  expect(answer).toContain('6');

  expect(poundsFrom(await figure(page, 'product-i-chicken'))).toBe(6);
  expect(poundsFrom(await figure(page, 'product-i-grill'))).toBe(3);
  expect(poundsFrom(await figure(page, 'product-i-juice'))).toBe(4);
});

test('the hourly breakdown is a tally with its numerals, and no axis (§C.1.3)', async ({
  page,
}) => {
  await openReports(page, 'products');

  // 12:00 → 2 orders, 18,000 · 13:00 → 2 orders, 6,400 · 14:00 → 1, 10,000.
  // The voided 14:45 order is in none of them.
  expect(poundsFrom(await figure(page, 'tally-amount-12'))).toBe(18_000);
  expect(poundsFrom(await figure(page, 'tally-orders-12'))).toBe(2);
  expect(poundsFrom(await figure(page, 'tally-amount-13'))).toBe(6_400);
  expect(poundsFrom(await figure(page, 'tally-amount-14'))).toBe(10_000);

  // The busiest hour is the scale, and the bar is an annotation beside the
  // number rather than a replacement for it — a bar without its number is a
  // sparkline, and the brief bans the vocabulary.
  await expect(page.locator('[data-figure="tally-bar-12"]')).toHaveAttribute(
    'data-fraction',
    '1.000',
  );
});

test('date selection recalculates both reports (FR-085)', async ({ page }) => {
  await openReports(page, 'sales');
  expect(poundsFrom(await figure(page, 'answer-net'))).toBe(FIXTURE_FIGURES.netMinor);

  // Yesterday has no trading on this seed, so the report reads zero — and it
  // reads zero as a DESIGNED state rather than as a blank (§C.1.4).
  await page.locator('[data-action="range-yesterday"]').click();
  expect(poundsFrom(await figure(page, 'answer-net'))).toBe(0);
  expect(poundsFrom(await figure(page, 'order-count'))).toBe(0);

  // …and back.
  await page.locator('[data-action="range-today"]').click();
  expect(poundsFrom(await figure(page, 'answer-net'))).toBe(FIXTURE_FIGURES.netMinor);
});

test('the custom range is a list of days, not a calendar (§C.3 Change 3)', async ({
  page,
}) => {
  await openReports(page, 'sales');
  await page.locator('[data-action="range-pick"]').click();

  const picker = page.locator('[data-screen="day-picker"]');
  await expect(picker).toBeVisible();
  // Thirty entries, each a tappable day — no OS-drawn surface, no icon-only
  // affordance, and nothing this design system cannot style.
  await expect(picker.locator('[data-day]')).toHaveCount(30);
  await expect(page.locator('input[type="date"]')).toHaveCount(0);

  // Picking one returns to the report over that day.
  await picker.locator('[data-day]').first().click();
  await expect(page.locator('[data-screen="daily-sales-report"]')).toBeVisible();
});
