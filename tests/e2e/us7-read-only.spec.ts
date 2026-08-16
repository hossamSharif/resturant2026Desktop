import { expect, test } from '@playwright/test';

import { installMockIpc } from './helpers/mockIpc';
import { openTill } from './helpers/seed';
import { FIXTURE_SHIFT, closeFixtureShift, seedDay } from '../fixtures/seedDay';

/*
 * T226 — no report action modifies any stored record (FR-089).
 *
 * ---------------------------------------------------------------------------
 * ASSERTED AGAINST THE SEED, NOT AGAINST THE FIGURES
 * ---------------------------------------------------------------------------
 * A report that quietly wrote something would be invisible in the numbers it
 * returned — the figures would simply be consistent with the row it had just
 * added. So this spec snapshots the whole seed before, drives every report
 * surface the administrator has, and compares the seed after.
 *
 * The Rust half of the same claim is `every_report_writes_zero_rows` in
 * `src-tauri/src/domain/reports.rs`, which counts rows in every table. Both
 * exist because the two layers can fail differently: Rust proves the commands
 * write nothing, and this proves no SCREEN calls something that does.
 *
 * `print_jobs` is deliberately excluded from the comparison, and that is not a
 * loophole: FR-082 prints the shift report, printing enqueues a job, and a
 * print job is not a financial record. Nothing else may move.
 */

type Seed = Record<string, unknown>;

const snapshot = (page: import('@playwright/test').Page) =>
  page.evaluate(() => {
    const seed = (window as unknown as { __POS_SEED__: Record<string, unknown> })
      .__POS_SEED__;
    const financial: Seed = { ...seed };
    delete financial.printJobs;
    return JSON.stringify(financial);
  });

test.beforeEach(async ({ page }) => {
  await installMockIpc(page, {}, closeFixtureShift(seedDay()));
  await openTill(page, 'admin');
});

test('reading all three reports changes no stored record (FR-089)', async ({ page }) => {
  const before = await snapshot(page);

  await page.locator('[data-nav="reports"]').click();
  await expect(page.locator('[data-screen="daily-sales-report"]')).toBeVisible();

  await page.locator('[data-tab-admin="products"]').click();
  await expect(page.locator('[data-screen="product-report"]')).toBeVisible();

  await page.locator('[data-tab-admin="shifts"]').click();
  await page.locator(`[data-shift="${FIXTURE_SHIFT}"]`).click();
  await expect(page.locator('[data-screen="shift-report"]')).toBeVisible();

  expect(await snapshot(page)).toBe(before);
});

test('changing the period changes no stored record either (FR-089)', async ({
  page,
}) => {
  await page.locator('[data-nav="reports"]').click();
  const before = await snapshot(page);

  await page.locator('[data-action="range-yesterday"]').click();
  await page.locator('[data-action="range-pick"]').click();
  await page.locator('[data-screen="day-picker"] [data-day]').nth(3).click();
  await page.locator('[data-action="range-today"]').click();

  expect(await snapshot(page)).toBe(before);
});

test('printing the shift report writes a print job and nothing else (FR-082, FR-089)', async ({
  page,
}) => {
  await page.locator('[data-nav="reports"]').click();
  await page.locator('[data-tab-admin="shifts"]').click();
  await page.locator(`[data-shift="${FIXTURE_SHIFT}"]`).click();

  const before = await snapshot(page);
  await page.locator('[data-action="print-shift-report"]').click();
  await expect(page.locator('[data-figure="print-notice"]')).toContainText(
    'أُرسل إلى الطابعة',
  );

  // Not one financial row moved — no order, no payment, no void, no payout,
  // and the shift's own counted figure is untouched.
  expect(await snapshot(page)).toBe(before);

  // …and the queue holds exactly the one job, naming the shift rather than an
  // order (the `print_jobs` CHECK, expressed as behaviour).
  const jobs = await page.evaluate(() =>
    (
      window as unknown as {
        __POS_SEED__: { printJobs: { kind: string; shiftId: string | null }[] };
      }
    ).__POS_SEED__.printJobs.map((job) => [job.kind, job.shiftId]),
  );
  expect(jobs).toEqual([['shift_report', FIXTURE_SHIFT]]);
});

test('the report surfaces offer no control that could write (FR-092, FR-089)', async ({
  page,
}) => {
  await page.locator('[data-nav="reports"]').click();

  /*
   * The only actions on a report screen are: pick a period, pick a tab, pick a
   * shift, print, and leave. There is no export (FR-092, satisfied by
   * absence), no edit, no adjust, and no delete — and this asserts it by
   * enumerating what IS there rather than by naming things that are not, so a
   * future addition has to be added here deliberately.
   */
  const actions = await page
    .locator('main [data-action]')
    .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-action')));

  expect(actions).toEqual([]);
});
