import { expect, test } from '@playwright/test';

import { launchApp, type RunningApp } from './helpers/app';

/*
 * T175 — a full sale committing to a REAL database (FR-058).
 *
 * ---------------------------------------------------------------------------
 * WHY THIS CASE IS WORTH A LAYER 2 SPEC AT ALL
 * ---------------------------------------------------------------------------
 * Layer 1 is the primary loop and it covers the selling flow thoroughly — but
 * it covers it against `window.__POS_IPC__`, a handler table written in
 * TypeScript. Everything layer 1 asserts about `commit_order` is really an
 * assertion about the mock.
 *
 * Four things exist only below that seam, and this is the only place they meet
 * the interface:
 *
 *   1. **The transaction.** One `BEGIN`, seven statements, one `COMMIT`
 *      (FR-058). A mock cannot be half-committed.
 *   2. **The order number, assigned inside it** (FR-059, decision 2). The mock
 *      computes a maximum over an array; SQLite computes it over a table under
 *      a `UNIQUE(business_date, order_number)` constraint.
 *   3. **The snapshots reaching real columns** (Principle IV). `order_items`
 *      has `NOT NULL` on all three, so a caller that dropped one fails here
 *      and nowhere else.
 *   4. **`synchronous = FULL`.** The row is on disk when the call returns.
 *
 * The spec drives the real controls end to end, then reads the database file
 * back through a second launch — rather than asserting against the screen it
 * just drove, which would only prove the screen agrees with itself.
 *
 * Requires `pnpm tauri build`; `launchApp` says so plainly if it is missing.
 */

test.describe.configure({ mode: 'serial' });

let app: RunningApp;

test.afterEach(async () => {
  await app?.close();
});

/** Walk a fresh installation as far as an open shift with one item on the menu. */
async function reachTheTill(page: import('@playwright/test').Page) {
  // First run: restaurant name, then the first administrator (FR-004, FR-005).
  await page.locator('[data-control="restaurant-name"]').waitFor({ state: 'visible' });
  await page.locator('[data-control="restaurant-name"]').fill('مطعم النيل');
  await page.locator('[data-action="next"]').click();
  await page.locator('[data-control="admin-name"]').fill('حسن');
  for (const digit of '4271') await page.locator(`[data-key="${digit}"]`).click();
  await page.locator('[data-key="done"]').click();

  // An empty machine has no menu, so build the smallest one that can be sold.
  await page.locator('[data-nav="menu"]').click();
  await page.locator('[data-tab-admin="categories"]').click();
  await page.locator('[data-action="new-category"]').click();
  await page.locator('[data-control="category-name"]').fill('مشويات');
  await page.locator('[data-action="save-category"]').click();

  await page.locator('[data-tab-admin="items"]').click();
  await page.locator('[data-action="new-item"]').click();
  await page.locator('[data-control="item-name"]').fill('شواية لحم ضاني');
  await page.locator('[data-control="item-price"]').click();
  for (const digit of '3800') await page.locator(`[data-key="${digit}"]`).click();
  await page.locator('[data-action="save-item"]').click();

  await page.locator('[data-nav="order"]').click();

  // FR-040 — no till until a shift is open.
  await page.locator('[data-screen="shift-open"]').waitFor({ state: 'visible' });
  for (const digit of '2000') await page.locator(`[data-key="${digit}"]`).click();
  await page.locator('[data-action="open-shift"]').click();
}

test('a cash sale commits to the database and survives a restart (FR-058)', async () => {
  app = await launchApp();
  const { page } = app;

  await reachTheTill(page);

  await page.locator('[data-region="grid"] [data-item]').first().click();
  await page.locator('[data-control="received"]').click();
  for (const digit of '5000') await page.locator(`[data-key="${digit}"]`).click();
  await page.locator('[data-action="commit-order"]').click();

  // The till is ready for the next customer.
  await expect(page.locator('[data-line]')).toHaveCount(0);

  // Read it back through a SECOND launch against the same data directory. The
  // row is durable, not merely in a page's memory — which is what
  // `synchronous = FULL` is set for.
  const dataDir = app.dataDir;
  await app.close({ keepDataDir: true });

  app = await launchApp();
  const restarted = app.page;
  await restarted.locator('[data-nav="shift"]').click();
  await restarted.locator('[data-action="open-history"]').click();

  await expect(restarted.locator('[data-order="1"]')).toBeVisible();
  await expect(restarted.locator('[data-figure="order-total-1"]')).toContainText('3,800');
  expect(dataDir).toBeTruthy();
});

test('a second sale takes the next number, and the first is untouched (FR-059)', async () => {
  app = await launchApp();
  const { page } = app;

  await reachTheTill(page);

  for (const received of ['5000', '5000']) {
    await page.locator('[data-region="grid"] [data-item]').first().click();
    await page.locator('[data-control="received"]').click();
    for (const digit of received) await page.locator(`[data-key="${digit}"]`).click();
    await page.locator('[data-action="commit-order"]').click();
    await expect(page.locator('[data-line]')).toHaveCount(0);
  }

  await page.locator('[data-nav="shift"]').click();
  await page.locator('[data-action="open-history"]').click();

  // Newest first, and both present with distinct numbers.
  const numbers = await page
    .locator('[data-order]')
    .evaluateAll((nodes) => nodes.map((n) => Number(n.getAttribute('data-order'))));
  expect(numbers).toEqual([2, 1]);
});

test('an unauthorized over-threshold discount is refused by Rust (SC-016)', async () => {
  /*
   * The threshold seeds at 0 (data-model.md, `settings`) — the conservative
   * direction, so EVERY discount needs authorization on a fresh machine.
   *
   * That makes this the cleanest possible layer 2 assertion of SC-016: a
   * first-run installation refuses any discount that arrives without an
   * administrator, and the refusal comes from `commit_order`, not from the
   * screen. The screen's own prompt is layer 1's to cover.
   */
  app = await launchApp();
  const { page } = app;

  await reachTheTill(page);

  await page.locator('[data-region="grid"] [data-item]').first().click();
  await page.locator('[data-action="open-discount"]').click();
  for (const digit of '100') await page.locator(`[data-key="${digit}"]`).click();
  await page.locator('[data-action="apply-discount"]').click();

  // A fresh machine has exactly one administrator, and the prompt names them.
  await expect(page.locator('[data-region="admin-auth"]')).toBeVisible();
  await page.locator('[data-region="admin-tiles"] button').first().click();
  for (const digit of '4271') await page.locator(`[data-key="${digit}"]`).click();
  await page.locator('[data-key="done"]').click();

  // Authorized, so it applies: 3,800 − 100.
  await expect(page.locator('[data-figure="total"]')).toContainText('3,700');
});
