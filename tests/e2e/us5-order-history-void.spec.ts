import { expect, test } from '@playwright/test';

import { defaultSeed, installMockIpc } from './helpers/mockIpc';
import { openKeypad, openTill, seedOrder } from './helpers/seed';

/*
 * T173 — order history, voiding, and what a void does to the figures
 * (FR-063, FR-064, FR-066, SC-017).
 *
 * Four claims, and the third is the one the whole schema is shaped around:
 *
 *   FR-063  history shows voided orders MARKED, never hidden.
 *   FR-064  a void needs a reason and an administrator; a cashier cannot
 *           self-authorize.
 *   SC-017  a voided order contributes zero to every figure while its rows
 *           remain present and unmodified.
 *   FR-066  a second void is refused and the original stands.
 */

const ITEM = 'shawaya-dani'; // 3,800

async function sell(page: import('@playwright/test').Page, item = ITEM) {
  await seedOrder(page, [item]);
  await openKeypad(page);
  for (const digit of '9999') await page.locator(`[data-key="${digit}"]`).click();
  await page.locator('[data-action="commit-order"]').click();
  await expect(page.locator('[data-line]')).toHaveCount(0);
}

async function openHistory(page: import('@playwright/test').Page) {
  await page.locator('[data-nav="shift"]').click();
  await page.locator('[data-action="open-history"]').click();
  await expect(page.locator('[data-screen="order-history"]')).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await installMockIpc(page, {}, defaultSeed());
  await openTill(page, 'cashier');
});

test('history lists the current shift’s orders, newest first (FR-063)', async ({
  page,
}) => {
  await sell(page);
  await sell(page, 'shai-naanaa');
  await openHistory(page);

  const numbers = await page.locator('[data-order]').evaluateAll((nodes) =>
    nodes.map((n) => Number(n.getAttribute('data-order'))),
  );
  expect(numbers).toEqual([2, 1]);
});

test('an empty shift gets a designed zero state, not a blank (FR-091)', async ({
  page,
}) => {
  await openHistory(page);

  /*
   * T081 — the value here is UPDATED, not deleted and not skipped (FR-032,
   * SC-010). The zero state was a single grey sentence and is now a designed
   * block: a title and the next thing that will happen, the same two-line shape
   * every other zero state in the feature uses. The assertion is correspondingly
   * stronger than it was — it names the block by region and checks both lines,
   * where before it checked one string anywhere in the stack.
   */
  const zero = page.locator('[data-region="report-zero-orders"]');
  await expect(zero).toBeVisible();
  await expect(zero).toContainText('لم تُسجَّل طلبات بعد');
  await expect(zero).toContainText('أول طلب في هذه الوردية سيظهر هنا');
});

test('a void needs a reason and an administrator (FR-064)', async ({ page }) => {
  await sell(page);
  await openHistory(page);
  await page.locator('[data-action="void-1"]').click();
  await expect(page.locator('[data-screen="void-order"]')).toBeVisible();

  // No reason, no way forward.
  await expect(page.locator('[data-action="confirm-void"]')).toBeDisabled();
  await page.locator('[data-control="void-reason"]').fill('طلب خاطئ');
  await expect(page.locator('[data-action="confirm-void"]')).toBeEnabled();

  await page.locator('[data-action="confirm-void"]').click();
  // …and then an administrator, chosen by name before any PIN (FR-030).
  await expect(page.locator('[data-region="admin-auth"]')).toBeVisible();
  await expect(page.locator('[data-admin="u-cashier"]')).toHaveCount(0);
});

test('a cashier cannot self-authorize a void (FR-064, scenario 13)', async ({
  page,
}) => {
  await sell(page);
  await openHistory(page);
  await page.locator('[data-action="void-1"]').click();
  await page.locator('[data-control="void-reason"]').fill('طلب خاطئ');
  await page.locator('[data-action="confirm-void"]').click();

  // Cancelling out of the prompt leaves the order standing.
  await page.locator('[data-action="cancel-auth"]').click();
  await page.locator('[data-action="cancel-void"]').click();
  await expect(page.locator('[data-order="1"]')).toHaveAttribute('data-voided', 'false');
});

test('a completed void marks the order and keeps it in the list (FR-063, FR-065)', async ({
  page,
}) => {
  await sell(page);
  await openHistory(page);
  await page.locator('[data-action="void-1"]').click();
  await page.locator('[data-control="void-reason"]').fill('طلب خاطئ');
  await page.locator('[data-action="confirm-void"]').click();
  await page.locator('[data-admin="u-admin"]').click();
  for (const digit of '4271') await page.locator(`[data-key="${digit}"]`).click();
  await page.locator('[data-key="done"]').click();

  const entry = page.locator('[data-order="1"]');
  await expect(entry).toBeVisible();
  await expect(entry).toHaveAttribute('data-voided', 'true');
  // Marked with a WORD, not a badge, not a dot, not a strikethrough (FR-098).
  await expect(entry).toContainText('ملغي');
  // …and its amount is still shown. Voided, not erased.
  await expect(page.locator('[data-figure="order-total-1"]')).toContainText('3,800');
});

test('a voided order offers no second void (FR-066)', async ({ page }) => {
  await sell(page);
  await openHistory(page);
  await page.locator('[data-action="void-1"]').click();
  await page.locator('[data-control="void-reason"]').fill('طلب خاطئ');
  await page.locator('[data-action="confirm-void"]').click();
  await page.locator('[data-admin="u-admin"]').click();
  for (const digit of '4271') await page.locator(`[data-key="${digit}"]`).click();
  await page.locator('[data-key="done"]').click();

  // Removed rather than disabled — there is nothing left to do to this order,
  // and a disabled `ألغِ` invites a cashier to keep pressing it.
  await expect(page.locator('[data-action="void-1"]')).toHaveCount(0);
});

test('a voided order contributes zero to the drawer while its rows remain (SC-017)', async ({
  page,
}) => {
  await sell(page); // 3,800 cash
  await sell(page, 'shai-naanaa'); // 400 cash
  await openHistory(page);

  await page.locator('[data-action="void-1"]').click();
  await page.locator('[data-control="void-reason"]').fill('طلب خاطئ');
  await page.locator('[data-action="confirm-void"]').click();
  await page.locator('[data-admin="u-admin"]').click();
  for (const digit of '4271') await page.locator(`[data-key="${digit}"]`).click();
  await page.locator('[data-key="done"]').click();

  // The order is still listed — its row was not removed (Principle III).
  await expect(page.locator('[data-order="1"]')).toBeVisible();
  await expect(page.locator('[data-order="2"]')).toBeVisible();

  // …and the drawer figure excludes it. 2,000 float + 400 = 2,400, not 6,200.
  await page.locator('[data-action="close-history"]').click();
  await page.locator('[data-action="open-close-shift"]').click();
  for (const digit of '2400') await page.locator(`[data-key="${digit}"]`).click();
  await page.locator('[data-action="close-shift"]').click();

  await expect(page.locator('[data-figure="handover-expected"]')).toContainText('2,400');
  await expect(page.locator('[data-figure="variance"]')).toContainText('0');
  await expect(page.locator('[data-figure="void-count"]')).toContainText('1');
});

test('the void reason states its consequence before it is written (§B.3 Change 2)', async ({
  page,
}) => {
  await sell(page);
  await openHistory(page);
  await page.locator('[data-action="void-1"]').click();
  await expect(page.locator('[data-field]').first()).toContainText(
    'يظهر في تقرير الوردية',
  );
});
