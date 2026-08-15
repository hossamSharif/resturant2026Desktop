import { expect, test } from '@playwright/test';

import { defaultSeed, installMockIpc } from './helpers/mockIpc';
import { openTill } from './helpers/seed';

/*
 * T095 — bank accounts (FR-023, FR-024, FR-025).
 */

const openBanks = async (page: import('@playwright/test').Page) => {
  await openTill(page);
  await page.locator('[data-nav="menu"]').click();
  await page.locator('[data-tab-admin="banks"]').click();
  await expect(page.locator('[data-screen="bank-accounts"]')).toBeVisible();
};

test.beforeEach(async ({ page }) => {
  await installMockIpc(page, {}, defaultSeed());
});

test('an account is created (FR-023)', async ({ page }) => {
  await openBanks(page);

  await page.locator('[data-action="new-account"]').click();
  await page.locator('[data-control="account-name"]').fill('بنك فيصل');
  await page.locator('[data-control="account-identifier"]').fill('7788');
  await page.locator('[data-action="save-account"]').click();

  await expect(page.locator('[data-entry]').filter({ hasText: 'بنك فيصل' })).toHaveCount(1);
});

test('the account identifier renders LTR in Western digits (FR-095)', async ({ page }) => {
  await openBanks(page);
  const detail = page.locator('[data-figure="detail-bank-khartoum"] bdi');
  await expect(detail).toHaveAttribute('dir', 'ltr');
  await expect(detail).toHaveText('4471');
  expect(await detail.innerText()).not.toMatch(/[٠-٩]/);
});

test('a deactivated account stops being selectable but stays resolvable (FR-024)', async ({
  page,
}) => {
  await openBanks(page);
  await page.locator('[data-action="toggle-bank-khartoum"]').click();

  const entry = page.locator('[data-entry="bank-khartoum"]');
  // It never leaves this list — a payment made last month names it, and the
  // report covering last month has to print its display name.
  await expect(entry).toHaveCount(1);
  await expect(entry).toHaveAttribute('data-active', 'false');
  await expect(entry).toContainText('بنك الخرطوم');
  await expect(page.locator('[data-figure="status-bank-khartoum"]')).toHaveText('موقوف');
});

test('a blank name or identifier is refused (FR-023)', async ({ page }) => {
  await openBanks(page);
  await page.locator('[data-action="new-account"]').click();
  await page.locator('[data-action="save-account"]').click();

  await expect(page.locator('[data-refusal="true"]')).toBeVisible();
  await expect(page.locator('[data-screen="bank-account-form"]')).toBeVisible();
});

test('the zero state says what to do next', async ({ page }) => {
  const seed = defaultSeed();
  seed.bankAccounts = [];
  await installMockIpc(page, {}, seed);
  await openBanks(page);

  await expect(page.locator('[data-region="entries-empty"]')).toContainText('أضف حسابًا');
});

test('there is no delete control (FR-025, SC-006)', async ({ page }) => {
  await openBanks(page);
  const body = await page.locator('[data-screen="bank-accounts"]').innerText();
  expect(body).not.toMatch(/احذف/);
});
