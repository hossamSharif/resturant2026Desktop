import { expect, test } from '@playwright/test';

import { defaultSeed, installMockIpc } from './helpers/mockIpc';
import { openTill } from './helpers/seed';

/*
 * T063 — the settings screen (FR-007, FR-008, FR-011, FR-012, FR-096).
 *
 * Pass A, §A.1.6 — APPROVED 2026-08-15.
 */

const openSettings = async (page: import('@playwright/test').Page) => {
  await openTill(page);
  await page.locator('[data-nav="settings"]').click();
  await expect(page.locator('[data-screen="settings"]')).toBeVisible();
};

test.beforeEach(async ({ page }) => {
  await installMockIpc(page, {}, defaultSeed());
});

test('settings is reachable from the nav rail (FR-008)', async ({ page }) => {
  await openTill(page);
  // Feature 001 hard-disabled every destination but the till. Settings exists
  // now, so the rail must actually take you there rather than showing a
  // destination that does nothing.
  await expect(page.locator('[data-nav="settings"]')).toBeEnabled();
  await page.locator('[data-nav="settings"]').click();
  await expect(page.locator('[data-screen="settings"]')).toBeVisible();
});

test('the shell persists across destinations (design-plan-002 §0)', async ({ page }) => {
  await openTill(page);
  const headerBefore = await page.locator('[data-region="header"]').boundingBox();
  const navBefore = await page.locator('[data-region="nav"]').boundingBox();

  await page.locator('[data-nav="settings"]').click();
  await expect(page.locator('[data-screen="settings"]')).toBeVisible();

  // "New screens sit inside the existing shell: AppHeader and NavRail persist."
  // Identical boxes, not merely present ones — a header that changed height
  // between destinations would move everything under it (FR-099).
  expect(await page.locator('[data-region="header"]').boundingBox()).toEqual(headerBefore);
  expect(await page.locator('[data-region="nav"]').boundingBox()).toEqual(navBefore);
});

test('every setting is viewable and changeable (FR-008)', async ({ page }) => {
  await openSettings(page);

  for (const control of [
    'restaurant-name',
    'logo-filename',
    'discount-threshold',
    'printer-address',
    'paper-dot-width',
    'backup-path',
    'backup-time',
  ]) {
    await expect(page.locator(`[data-control="${control}"]`)).toBeVisible();
  }

  await page.locator('[data-control="restaurant-name"]').fill('مطعم أم درمان');
  await expect(page.locator('[data-control="restaurant-name"]')).toHaveValue('مطعم أم درمان');
});

test('every numeric field is entered on the keypad, never by typing (FR-096, SC-028)', async ({
  page,
}) => {
  await openSettings(page);

  for (const control of ['discount-threshold', 'paper-dot-width']) {
    const field = page.locator(`[data-control="${control}"]`);
    // It is a button, not a text input: the pad is the only entry path, so a
    // hardware keyboard cannot become an undocumented second one with
    // different rules.
    await expect(field).toHaveJSProperty('tagName', 'BUTTON');

    await field.click();
    await expect(page.locator('[data-region="keypad-float"]')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-region="keypad-float"]')).toHaveCount(0);
  }
});

test('no money input anywhere offers a decimal separator (FR-093b, SC-012a)', async ({
  page,
}) => {
  await openSettings(page);
  await page.locator('[data-control="discount-threshold"]').click();

  const pad = page.locator('[data-region="keypad-float"]');
  await expect(pad).toBeVisible();
  // One minor unit is one whole pound, so there is nothing below a pound to
  // separate. A decimal key would be meaningless, not merely unused.
  await expect(pad.locator('[data-key="."]')).toHaveCount(0);
  await expect(pad.locator('[data-key=","]')).toHaveCount(0);
  await expect(pad).not.toContainText('.');
});

test('a keypad entry updates the field it was summoned from', async ({ page }) => {
  await openSettings(page);
  await page.locator('[data-control="paper-dot-width"]').click();
  await page.locator('[data-key="back"]').click();
  await page.locator('[data-key="back"]').click();
  await page.locator('[data-key="back"]').click();
  await page.locator('[data-key="3"]').click();
  await page.locator('[data-key="8"]').click();
  await page.locator('[data-key="4"]').click();

  await expect(page.locator('[data-control="paper-dot-width"]')).toContainText('384');
});

test('the printer connection is a text pair, not a switch or a select (FR-098, SC-029)', async ({
  page,
}) => {
  await openSettings(page);

  // A toggle switch is an icon-only control wearing a different hat, and a
  // native <select> opens an OS-drawn list this design system cannot style —
  // it would arrive with rounded corners and a shadow, breaking two absolutes.
  await expect(page.locator('[data-screen="settings"] select')).toHaveCount(0);
  await expect(page.locator('[data-action="printer-network"]')).toContainText('شبكة');
  await expect(page.locator('[data-action="printer-usb"]')).toContainText('USB');

  await page.locator('[data-action="printer-usb"]').click();
  // The address label follows the connection type: a queue name and an IP are
  // different things and asking for the wrong one is a support call.
  await expect(page.locator('[data-field]').filter({ hasText: 'اسم الطابعة' })).toBeVisible();
});

test('the data directory is shown for the restore procedure (FR-012)', async ({ page }) => {
  await openSettings(page);
  // Step 2 of quickstart.md's restore procedure asks the operator to locate it.
  const dir = page.locator('[data-figure="data-directory"]');
  await expect(dir).toBeVisible();
  expect((await dir.innerText()).trim().length).toBeGreaterThan(0);
});

test('an administrator can take a backup on demand (FR-011)', async ({ page }) => {
  await installMockIpc(
    page,
    { run_backup: { outcome: 'Taken', path: 'C:\\backups\\pos-2026-08-15.db' } },
    defaultSeed(),
  );
  await openSettings(page);

  await page.locator('[data-action="backup-now"]').click();
  await expect(page.locator('[data-region="settings-notice"]')).toContainText('pos-2026-08-15.db');
});

test('an unwritable backup destination warns without blocking (FR-013)', async ({
  page,
}) => {
  const reason = 'تعذّر حفظ النسخة الاحتياطية. راجع مسار النسخ الاحتياطي في الإعدادات.';
  await installMockIpc(
    page,
    { run_backup: { outcome: 'Unavailable', reason } },
    defaultSeed(),
  );
  await openTill(page);

  // The banner appears AND the till is fully usable behind it. A missing USB
  // stick cannot stop the restaurant trading.
  await expect(page.locator('[data-region="backup-banner"]')).toContainText(reason);
  await expect(page.locator('[data-region="grid"]')).toBeVisible();

  await page.locator('[data-action="dismiss-backup"]').click();
  await expect(page.locator('[data-region="backup-banner"]')).toHaveCount(0);
  await expect(page.locator('[data-region="grid"]')).toBeVisible();
});
