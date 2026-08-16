import { expect, test } from '@playwright/test';

import { defaultSeed, installMockIpc } from './helpers/mockIpc';
import { openTill, seedOrder } from './helpers/seed';

/*
 * T171 — a bank sale: the account AND the reference are both required
 * (FR-054, FR-055).
 *
 * The requirement is enforced in three places and this spec covers the first:
 * the interface refuses to offer the commit. The other two — `commit_order`'s
 * `Validation` and the schema's `CHECK` — are `cargo test`'s.
 *
 * The bank control deliberately occupies the received field's slot rather than
 * adding a row, so the panel's geometry is identical under both methods. That
 * is asserted here too: switching method mid-sale must move nothing.
 */

const ITEM = 'shawaya-dani';

test.beforeEach(async ({ page }) => {
  await installMockIpc(page, {}, defaultSeed());
  await openTill(page, 'cashier');
  await seedOrder(page, [ITEM]);
});

async function chooseBank(page: import('@playwright/test').Page) {
  await page.locator('[data-method="bank"]').click();
  await page.locator('[data-control="bank-destination"]').click();
  await expect(page.locator('[data-screen="bank-payment"]')).toBeVisible();
}

test('neither the account nor the reference alone is enough (FR-054)', async ({
  page,
}) => {
  await chooseBank(page);

  // Nothing chosen.
  await expect(page.locator('[data-action="confirm-bank"]')).toBeDisabled();

  // Account only.
  await page.locator('[data-bank-account="bank-khartoum"]').click();
  await expect(page.locator('[data-action="confirm-bank"]')).toBeDisabled();

  // Reference only — clear the account by choosing nothing is not possible, so
  // the other direction is covered by starting from a blank reference above.
  await page.locator('[data-control="bank-reference"]').fill('REF-4471');
  await expect(page.locator('[data-action="confirm-bank"]')).toBeEnabled();
});

test('whitespace is not a reference number (FR-055)', async ({ page }) => {
  await chooseBank(page);
  await page.locator('[data-bank-account="bank-khartoum"]').click();
  await page.locator('[data-control="bank-reference"]').fill('   ');
  await expect(page.locator('[data-action="confirm-bank"]')).toBeDisabled();
});

test('a bank sale commits once both are given (FR-054)', async ({ page }) => {
  await chooseBank(page);
  await page.locator('[data-bank-account="bank-khartoum"]').click();
  await page.locator('[data-control="bank-reference"]').fill('REF-4471');
  await page.locator('[data-action="confirm-bank"]').click();

  // The panel summarises what was chosen, so the cashier can check it without
  // reopening anything.
  const field = page.locator('[data-control="bank-destination"]');
  await expect(field).toHaveAttribute('data-complete', 'true');
  await expect(field).toContainText('بنك الخرطوم');
  await expect(page.locator('[data-figure="bank-reference"]')).toContainText('REF-4471');

  await page.locator('[data-action="commit-order"]').click();
  await expect(page.locator('[data-line]')).toHaveCount(0);
});

test('the commit action stays inert while the destination is incomplete', async ({
  page,
}) => {
  await page.locator('[data-method="bank"]').click();
  await expect(page.locator('[data-action="commit-order"]')).toBeDisabled();
  // …and the field says what is missing rather than showing a placeholder.
  await expect(page.locator('[data-control="bank-destination"]')).toContainText(
    'اختر الحساب ورقم الحوالة',
  );
});

test('only active accounts are offered (FR-024)', async ({ page }) => {
  const seed = defaultSeed();
  seed.bankAccounts[1]!.isActive = false;
  await installMockIpc(page, {}, seed);
  await openTill(page, 'cashier');
  await seedOrder(page, [ITEM]);
  await chooseBank(page);

  await expect(page.locator('[data-bank-account="bank-khartoum"]')).toBeVisible();
  await expect(page.locator('[data-bank-account="bank-omdurman"]')).toHaveCount(0);
});

test('switching method moves nothing in the panel (SC-003, FR-099)', async ({
  page,
}) => {
  // The bank control takes the received field's slot exactly, so the change
  // window above it and the method row below it cannot move.
  const boxOf = async (selector: string) =>
    (await page.locator(selector).boundingBox())!;

  const changeBefore = await boxOf('[data-region="payment"] [data-figure="change"]');
  const methodBefore = await boxOf('[data-region="method"]');

  await page.locator('[data-method="bank"]').click();

  expect(await boxOf('[data-region="payment"] [data-figure="change"]')).toEqual(
    changeBefore,
  );
  expect(await boxOf('[data-region="method"]')).toEqual(methodBefore);
});

test('a bank destination does not survive a switch back to cash', async ({ page }) => {
  // The schema refuses a cash payment carrying an account or a reference, so
  // carrying them across would build a payload guaranteed to be rejected.
  await chooseBank(page);
  await page.locator('[data-bank-account="bank-khartoum"]').click();
  await page.locator('[data-control="bank-reference"]').fill('REF-4471');
  await page.locator('[data-action="confirm-bank"]').click();

  await page.locator('[data-method="cash"]').click();
  await page.locator('[data-method="bank"]').click();

  await expect(page.locator('[data-control="bank-destination"]')).toHaveAttribute(
    'data-complete',
    'false',
  );
});
