import { expect, test } from '@playwright/test';

import { installMockIpc } from './helpers/mockIpc';
import { figure, openTill, poundsFrom } from './helpers/seed';
import {
  FIXTURE_FIGURES,
  FIXTURE_SHIFT,
  closeFixtureShift,
  seedDay,
} from '../fixtures/seedDay';

/*
 * T222 — the shift report against the seeded fixture day (SC-012, SC-023).
 *
 * Every figure asserted below is quoted from `FIXTURE_FIGURES`, which is
 * hand-calculated in `tests/fixtures/seedDay.ts` and written out there as a
 * table. Nothing in this file recomputes one: a spec that derives its
 * expectation from the same arithmetic the application uses passes whatever
 * the application does, which is the failure SC-023 exists to prevent.
 *
 * The day, in one line: 2,000 float, 25,400 cash sales, 1,500 payout, 9,000 of
 * bank takings across two accounts, one voided order worth 5,000 that
 * contributes to nothing.
 */

async function openShiftReport(page: import('@playwright/test').Page) {
  await page.locator('[data-nav="reports"]').click();
  await page.locator('[data-tab-admin="shifts"]').click();
  await page.locator(`[data-shift="${FIXTURE_SHIFT}"]`).click();
  await expect(page.locator('[data-screen="shift-report"]')).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await installMockIpc(page, {}, closeFixtureShift(seedDay()));
  await openTill(page, 'admin');
});

test('the drawer figures match the hand-calculated fixture day (SC-023)', async ({
  page,
}) => {
  await openShiftReport(page);

  expect(poundsFrom(await figure(page, 'opening-float'))).toBe(
    FIXTURE_FIGURES.openingFloatMinor,
  );
  expect(poundsFrom(await figure(page, 'cash-sales'))).toBe(
    FIXTURE_FIGURES.cashSalesMinor,
  );
  expect(poundsFrom(await figure(page, 'payouts'))).toBe(
    -FIXTURE_FIGURES.payoutsMinor,
  );
  expect(poundsFrom(await figure(page, 'expected'))).toBe(
    FIXTURE_FIGURES.expectedCashMinor,
  );
  // Closed at exactly the expected figure, so the answer is a zero variance —
  // and a zero variance is NOT the alert colour (§B.1.4).
  expect(poundsFrom(await figure(page, 'answer-variance'))).toBe(0);
});

test('gross, discounts, and net are three distinct lines (FR-087)', async ({ page }) => {
  await openShiftReport(page);

  expect(poundsFrom(await figure(page, 'gross'))).toBe(FIXTURE_FIGURES.grossMinor);
  expect(poundsFrom(await figure(page, 'discounts'))).toBe(
    -FIXTURE_FIGURES.discountTotalMinor,
  );
  expect(poundsFrom(await figure(page, 'net'))).toBe(FIXTURE_FIGURES.netMinor);

  // All three, on screen, at once. FR-087 forbids two of three, and a report
  // that collapsed gross into net would still pass an assertion on net alone.
  for (const name of ['gross', 'discounts', 'net']) {
    await expect(page.locator(`[data-figure="${name}"]`)).toBeVisible();
  }
});

test('cash and bank are never merged into one figure (SC-012, FR-088)', async ({
  page,
}) => {
  await openShiftReport(page);

  expect(poundsFrom(await figure(page, 'bank-bank-khartoum'))).toBe(
    FIXTURE_FIGURES.bankKhartoumMinor,
  );
  expect(poundsFrom(await figure(page, 'bank-bank-omdurman'))).toBe(
    FIXTURE_FIGURES.bankOmdurmanMinor,
  );

  /*
   * The strongest form of the assertion: read EVERY figure on the report and
   * check that no forbidden combination appears anywhere.
   *
   *   34,900 = expected cash + all bank
   *    9,000 = the two accounts summed into one bank line
   *
   * That is what "never summed into one revenue number" means — not that a
   * particular label is absent, but that the number does not appear at all. A
   * future edit adding an innocent "إجمالي الوردية" line fails here.
   */
  const rendered = await page
    .locator('[data-screen="shift-report"] [data-figure]')
    .allInnerTexts();
  const amounts = rendered.map((text) => poundsFrom(text.replace(/\s+/g, ' ')));

  for (const forbidden of [
    FIXTURE_FIGURES.expectedCashMinor +
      FIXTURE_FIGURES.bankKhartoumMinor +
      FIXTURE_FIGURES.bankOmdurmanMinor,
    FIXTURE_FIGURES.bankKhartoumMinor + FIXTURE_FIGURES.bankOmdurmanMinor,
  ]) {
    expect(amounts).not.toContain(forbidden);
  }
  // …while both components are present.
  expect(amounts).toContain(FIXTURE_FIGURES.bankKhartoumMinor);
  expect(amounts).toContain(FIXTURE_FIGURES.expectedCashMinor);
});

test('the bank group carries its disclaimer in the heading (§B.1.4)', async ({
  page,
}) => {
  await openShiftReport(page);

  await expect(page.locator('[data-group="bank"] h2')).toContainText(
    'لا تدخل في حساب الدرج',
  );
});

test('the voided order contributes nothing and is still counted (FR-086)', async ({
  page,
}) => {
  await openShiftReport(page);

  expect(poundsFrom(await figure(page, 'void-count'))).toBe(
    FIXTURE_FIGURES.voidCount,
  );

  // Order 6 was a 5,000 cash sale. It must appear in NO money figure.
  const rendered = await page
    .locator('[data-screen="shift-report"] [data-figure]')
    .allInnerTexts();
  const amounts = rendered.map((text) => poundsFrom(text.replace(/\s+/g, ' ')));
  expect(amounts).not.toContain(FIXTURE_FIGURES.cashSalesMinor + 5_000);
  expect(amounts).not.toContain(FIXTURE_FIGURES.grossMinor + 5_000);
});

test('a discount names its authorizer only when one was needed (FR-052)', async ({
  page,
}) => {
  await openShiftReport(page);

  // Order 3's 600 was at or below the threshold and needed nobody; order 5's
  // 2,000 was over it and carries حسن. Naming somebody beside the first would
  // attribute an approval that never happened.
  await expect(page.locator('[data-line="discount-3"]')).not.toContainText('بموافقة');
  await expect(page.locator('[data-line="discount-5"]')).toContainText('بموافقة حسن');
});

test('the report column does not widen with the screen (§C.1.2 rule 7)', async ({
  page,
}) => {
  await openShiftReport(page);
  const column = page.locator('[data-region="report-column"]');

  /*
   * BOTH viewports are set explicitly, rather than taking the first reading at
   * whatever the project happens to be.
   *
   * This used to measure once at the project's own size and call it `at1366`,
   * which was true while every project was 1366 or 1920. The narrow project
   * added in Story 7 made it false: at 1024 the column is bounded by the SCREEN
   * rather than by its own cap, so the first reading was 920 and the comparison
   * failed on a screen that was behaving correctly.
   *
   * The claim being tested is about the two binding resolutions, so the test
   * now names them instead of inheriting one. A column that is narrower on a
   * narrower screen has not widened; the defect this guards against is a column
   * that GROWS when the screen does.
   */
  await page.setViewportSize({ width: 1366, height: 768 });
  const at1366 = (await column.boundingBox())!.width;

  await page.setViewportSize({ width: 1920, height: 1080 });
  const at1920 = (await column.boundingBox())!.width;

  // A figure column stretched across a 1920 panel puts a label at one edge and
  // its number at the other, which is how a report becomes unreadable.
  expect(at1920).toBe(at1366);
});
