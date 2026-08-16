import { expect, test } from '@playwright/test';

import { defaultSeed, installMockIpc } from './helpers/mockIpc';
import { figure, openTill, poundsFrom, seedOrder } from './helpers/seed';

/*
 * T172 — an over-threshold discount is applied in ZERO cases without an
 * administrator's PIN (SC-016, FR-051, FR-052).
 *
 * The seeded threshold is 500. Everything below 501 needs nobody; everything
 * above it needs an active administrator, chosen by name and then verified by
 * PIN (FR-030's order, which the shared prompt fixes for both its call sites).
 *
 * **This spec covers the interface half only.** The control is `commit_order`
 * re-checking in Rust and refusing regardless of what the frontend concluded —
 * a check on the side being authorized is not a control — and that half is
 * `domain/orders.rs`'s to prove. What is asserted here is that the interface
 * never *applies* one without going through the prompt, and that cancelling
 * leaves the order exactly as it was.
 */

const ITEM = 'shawaya-dani'; // 3,800

test.beforeEach(async ({ page }) => {
  await installMockIpc(page, {}, defaultSeed());
  await openTill(page, 'cashier');
  await seedOrder(page, [ITEM]);
  await page.locator('[data-action="open-discount"]').click();
  await expect(page.locator('[data-screen="discount"]')).toBeVisible();
});

async function keyValue(page: import('@playwright/test').Page, value: string) {
  for (const digit of value) await page.locator(`[data-key="${digit}"]`).click();
}

test('a discount at the threshold needs nobody (FR-051)', async ({ page }) => {
  await keyValue(page, '500');
  await page.locator('[data-action="apply-discount"]').click();

  // Applied directly — no prompt appeared at all.
  await expect(page.locator('[data-region="admin-auth"]')).toHaveCount(0);
  expect(poundsFrom(await figure(page, 'discount'))).toBe(500);
});

test('a discount above the threshold reaches the prompt, and applies nothing first (SC-016)', async ({
  page,
}) => {
  await keyValue(page, '600');
  await page.locator('[data-action="apply-discount"]').click();

  await expect(page.locator('[data-region="admin-auth"]')).toBeVisible();
  // §B.1.5 — it states WHAT it is authorizing, with the figure. An
  // administrator handed a bare PIN prompt will type it.
  await expect(page.locator('[data-figure="auth-reason"]')).toContainText('600');
  await expect(page.locator('[data-figure="auth-reason"]')).toContainText('500');
});

test('cancelling the prompt applies nothing and keeps the order (SC-016)', async ({
  page,
}) => {
  await keyValue(page, '600');
  await page.locator('[data-action="apply-discount"]').click();
  await page.locator('[data-action="cancel-auth"]').click();

  // Back on the discount slab, with the order untouched behind it.
  await expect(page.locator('[data-screen="discount"]')).toBeVisible();
  await page.locator('[data-action="cancel-discount"]').click();
  expect(poundsFrom(await figure(page, 'discount'))).toBe(0);
  await expect(page.locator('[data-line]')).toHaveCount(1);
});

test('a wrong administrator PIN applies nothing (SC-016)', async ({ page }) => {
  await keyValue(page, '600');
  await page.locator('[data-action="apply-discount"]').click();
  await page.locator('[data-admin="u-admin"]').click();
  for (const digit of '0000') await page.locator(`[data-key="${digit}"]`).click();
  await page.locator('[data-key="done"]').click();

  // Still in the prompt, and the refusal says the order is untouched.
  await expect(page.locator('[data-region="pin-notice"]')).toContainText('الطلب كما هو');
  await page.locator('[data-action="cancel-auth"]').click();
  await page.locator('[data-action="cancel-discount"]').click();
  expect(poundsFrom(await figure(page, 'discount'))).toBe(0);
});

test('a correct administrator PIN applies it (FR-051, FR-052)', async ({ page }) => {
  await keyValue(page, '600');
  await page.locator('[data-action="apply-discount"]').click();
  await page.locator('[data-admin="u-admin"]').click();
  for (const digit of '4271') await page.locator(`[data-key="${digit}"]`).click();
  await page.locator('[data-key="done"]').click();

  expect(poundsFrom(await figure(page, 'discount'))).toBe(600);
  // 3,800 − 600.
  expect(poundsFrom(await figure(page, 'total'))).toBe(3_200);
});

test('only active administrators are offered, and a cashier is not (FR-064, FR-030)', async ({
  page,
}) => {
  await keyValue(page, '600');
  await page.locator('[data-action="apply-discount"]').click();

  await expect(page.locator('[data-admin="u-admin"]')).toBeVisible();
  // A cashier cannot authorize their own discount by picking themselves.
  await expect(page.locator('[data-admin="u-cashier"]')).toHaveCount(0);
});

test('a percentage shows what it comes to before anyone is fetched (FR-050)', async ({
  page,
}) => {
  // The administrator will ask for the pounds, not the percentage — and 15% of
  // 3,800 is 570, which is over the 500 threshold. The cashier should be able
  // to see that before deciding to go and find someone.
  await page.locator('[data-discount-kind="percent"]').click();
  await keyValue(page, '15');
  expect(poundsFrom(await figure(page, 'discount-resolved'))).toBe(570);
});

test('a discount larger than the order is refused outright (FR-053)', async ({
  page,
}) => {
  await keyValue(page, '9999');
  const refusal = page.locator('[data-refusal="true"]');
  await expect(refusal).toBeVisible();
  // FR-098 — it names the figure to come down to.
  await expect(refusal).toContainText('3800');
  await expect(page.locator('[data-action="apply-discount"]')).toBeDisabled();
});

test('the discount value has no decimal key (FR-093b, SC-012a)', async ({ page }) => {
  await expect(page.locator('[data-region="keypad"] [data-key="."]')).toHaveCount(0);
  await expect(page.locator('[data-region="keypad"] [data-key=","]')).toHaveCount(0);
});
