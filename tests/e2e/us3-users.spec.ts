import { expect, test } from '@playwright/test';

import { defaultSeed, installMockIpc } from './helpers/mockIpc';
import { openTill } from './helpers/seed';

/*
 * T120 — staff (FR-027, FR-028, FR-029, FR-036).
 */

const openUsers = async (page: import('@playwright/test').Page) => {
  await openTill(page, 'admin');
  await page.locator('[data-nav="staff"]').click();
  await expect(page.locator('[data-screen="users"]')).toBeVisible();
};

test.beforeEach(async ({ page }) => {
  await installMockIpc(page, {}, defaultSeed());
});

test('a cashier is created with a PIN entered by touch (FR-027, FR-029)', async ({
  page,
}) => {
  await openUsers(page);

  await page.locator('[data-action="new-user"]').click();
  await page.locator('[data-control="user-name"]').fill('عثمان');
  await page.locator('[data-action="role-cashier"]').click();
  for (const digit of '3344') await page.locator(`[data-key="${digit}"]`).click();
  await page.locator('[data-action="save-user"]').click();

  await expect(page.locator('[data-entry]').filter({ hasText: 'عثمان' })).toHaveCount(1);
});

test('a PIN shorter than four digits is refused (FR-029)', async ({ page }) => {
  await openUsers(page);
  await page.locator('[data-action="new-user"]').click();
  await page.locator('[data-control="user-name"]').fill('عثمان');
  for (const digit of '334') await page.locator(`[data-key="${digit}"]`).click();
  await page.locator('[data-action="save-user"]').click();

  await expect(page.locator('[data-refusal="true"]')).toContainText('4 إلى 6');
});

test('no PIN is ever displayed, only set (SC-008)', async ({ page }) => {
  await openUsers(page);
  // Opening an existing user offers no PIN field at all — there is nothing to
  // show, because only the Argon2id hash is stored. Changing one is a separate,
  // deliberate act.
  await page.locator('[data-control="open-u-admin"]').click();
  await expect(page.locator('[data-region="pin"]')).toHaveCount(0);

  const body = await page.locator('[data-screen="user-form"]').innerText();
  expect(body).not.toContain('4271');
});

test('an administrator resets another user’s PIN (FR-027)', async ({ page }) => {
  await openUsers(page);
  await page.locator('[data-action="reset-u-cashier"]').click();
  await expect(page.locator('[data-screen="reset-pin"]')).toBeVisible();

  for (const digit of '9988') await page.locator(`[data-key="${digit}"]`).click();
  await page.locator('[data-key="done"]').click();

  await expect(page.locator('[data-region="users-notice"]')).toContainText('تم تغيير');
});

test('the last active administrator cannot be deactivated (FR-036)', async ({ page }) => {
  // The seed has exactly one administrator, so this one IS the last.
  await openUsers(page);
  await page.locator('[data-action="toggle-u-admin"]').click();

  // The refusal comes from the command and names WHY (FR-098) — the screen
  // shows it rather than pre-empting it with a disabled button, because a
  // disabled button here would be a second implementation of the rule computed
  // from a list that may be one navigation stale.
  await expect(page.locator('[data-region="users-notice"]')).toContainText('آخر مدير');
  await expect(page.locator('[data-entry="u-admin"]')).toHaveAttribute('data-active', 'true');
});

test('the last active administrator cannot be demoted (FR-036, other direction)', async ({
  page,
}) => {
  await openUsers(page);
  await page.locator('[data-control="open-u-admin"]').click();
  await page.locator('[data-action="role-cashier"]').click();
  await page.locator('[data-action="save-user"]').click();

  await expect(page.locator('[data-refusal="true"]')).toContainText('آخر مدير');
});

test('an administrator can be deactivated once another exists', async ({ page }) => {
  // The rule is "the LAST one", not "an administrator".
  const seed = defaultSeed();
  seed.users.push({
    id: 'u-admin-2',
    name: 'عثمان',
    role: 'admin',
    isActive: true,
    pin: '5566',
  });
  await installMockIpc(page, {}, seed);
  await openUsers(page);

  await page.locator('[data-action="toggle-u-admin-2"]').click();
  await expect(page.locator('[data-entry="u-admin-2"]')).toHaveAttribute(
    'data-active',
    'false',
  );
});

test('a deactivated user stays in the list forever (FR-025)', async ({ page }) => {
  await openUsers(page);
  await page.locator('[data-action="toggle-u-cashier"]').click();

  await expect(page.locator('[data-entry="u-cashier"]')).toHaveCount(1);
  await expect(page.locator('[data-figure="status-u-cashier"]')).toHaveText('موقوف');
});

test('a deactivated user disappears from the sign-in tiles (FR-030)', async ({ page }) => {
  await openUsers(page);
  await page.locator('[data-action="toggle-u-cashier"]').click();
  await expect(page.locator('[data-figure="status-u-cashier"]')).toHaveText('موقوف');

  await page.locator('[data-nav="logout"]').click();
  await expect(page.locator('[data-screen="sign-in"]')).toBeVisible();
  await expect(page.locator('[data-user="u-cashier"]')).toHaveCount(0);
  await expect(page.locator('[data-user="u-admin"]')).toBeVisible();
});

test('the role control is a text pair, not a select (FR-098, SC-029)', async ({ page }) => {
  await openUsers(page);
  await page.locator('[data-action="new-user"]').click();

  await expect(page.locator('[data-screen="user-form"] select')).toHaveCount(0);
  await expect(page.locator('[data-action="role-admin"]')).toContainText('مدير');
  await expect(page.locator('[data-action="role-cashier"]')).toContainText('كاشير');
});
