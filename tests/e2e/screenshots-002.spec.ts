import { test } from '@playwright/test';

import { defaultSeed, installMockIpc, refuses } from './helpers/mockIpc';
import { openTill } from './helpers/seed';

/*
 * T068, T069 — capture Story 1's screens at both binding resolutions, for the
 * written critiques in design-plan-002.md §A.4 and §B.4 (Principle XIV).
 *
 * The screenshots land in the feature's spec directory and are committed, so
 * the critique can be checked against what was actually built rather than
 * against a description of it.
 */

const DIR = 'specs/002-pos-core-operations';

function incomplete() {
  const seed = defaultSeed();
  seed.settings.first_run_complete = '0';
  seed.settings.restaurant_name = null;
  return seed;
}

test('capture the settings screen — Pass A §A.4', async ({ page }, testInfo) => {
  await installMockIpc(page, {}, defaultSeed());
  await openTill(page);
  await page.locator('[data-nav="settings"]').click();
  await page.waitForSelector('[data-control="restaurant-name"]');

  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: `${DIR}/settings-${testInfo.project.name}.png`,
    animations: 'disabled',
  });
});

test('capture the settings screen with the keypad up — Pass A §A.4', async ({
  page,
}, testInfo) => {
  await installMockIpc(page, {}, defaultSeed());
  await openTill(page);
  await page.locator('[data-nav="settings"]').click();
  await page.locator('[data-control="discount-threshold"]').click();
  await page.waitForSelector('[data-region="keypad-float"]');

  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: `${DIR}/settings-keypad-${testInfo.project.name}.png`,
    animations: 'disabled',
  });
});

test('capture the first-run wizard, step 1 — Pass B §B.4', async ({
  page,
}, testInfo) => {
  await installMockIpc(page, {}, incomplete());
  await page.goto('/');
  await page.waitForSelector('[data-control="restaurant-name"]');

  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: `${DIR}/first-run-1-${testInfo.project.name}.png`,
    animations: 'disabled',
  });
});

test('capture the first-run wizard, step 2 with a part-entered PIN — Pass B §B.4', async ({
  page,
}, testInfo) => {
  await installMockIpc(page, {}, incomplete());
  await page.goto('/');
  await page.locator('[data-control="restaurant-name"]').fill('مطعم النيل');
  await page.locator('[data-action="next"]').click();
  await page.locator('[data-control="admin-name"]').fill('حسن');
  // Three of six, so the critique can see both slot states at once.
  for (const digit of '427') await page.locator(`[data-key="${digit}"]`).click();

  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: `${DIR}/first-run-2-${testInfo.project.name}.png`,
    animations: 'disabled',
  });
});

test('capture the backup warning banner — Pass B §B.4', async ({ page }, testInfo) => {
  await installMockIpc(
    page,
    {
      run_backup: {
        outcome: 'Unavailable',
        reason:
          'تعذّر حفظ النسخة الاحتياطية (المسار غير موجود). راجع مسار النسخ الاحتياطي في الإعدادات. العمل مستمر بشكل طبيعي.',
      },
    },
    defaultSeed(),
  );
  await openTill(page);
  await page.waitForSelector('[data-region="backup-banner"]');

  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: `${DIR}/backup-banner-${testInfo.project.name}.png`,
    animations: 'disabled',
  });
});

test('capture the empty menu — the state after first run', async ({
  page,
}, testInfo) => {
  const seed = defaultSeed();
  seed.categories = [];
  seed.items = [];
  await installMockIpc(page, {}, seed);
  await openTill(page);
  await page.waitForSelector('[data-region="panel"]');

  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: `${DIR}/empty-menu-${testInfo.project.name}.png`,
    animations: 'disabled',
  });
});

/* ===========================================================================
 * Story 2 and Story 3 — T097 (§A.4) and T122 (§A.4 / §B.4)
 * ======================================================================== */

const openAdmin = async (
  page: import('@playwright/test').Page,
  destination: string,
  tab?: string,
) => {
  await openTill(page, 'admin');
  await page.locator(`[data-nav="${destination}"]`).click();
  if (tab) await page.locator(`[data-tab-admin="${tab}"]`).click();
  await page.evaluate(() => document.fonts.ready);
};

test('capture the categories list — Pass A §A.4', async ({ page }, testInfo) => {
  await installMockIpc(page, {}, defaultSeed());
  await openAdmin(page, 'menu', 'categories');
  // One deactivated entry, because FR-025 means every list permanently
  // contains them and the critique has to see that state.
  await page.locator('[data-action="toggle-desserts"]').click();
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: `${DIR}/categories-${testInfo.project.name}.png`,
    animations: 'disabled',
  });
});

test('capture the items list — Pass A §A.4, the table risk', async ({
  page,
}, testInfo) => {
  // The 71-item fixture menu: §A.2.3 named this the screen at real risk of
  // reading as a data table, and this is the density that shows it.
  await installMockIpc(page, {}, defaultSeed());
  await openAdmin(page, 'menu', 'items');
  await page.screenshot({
    path: `${DIR}/items-${testInfo.project.name}.png`,
    animations: 'disabled',
  });
});

test('capture the item form with the plate row — Pass A §A.4', async ({
  page,
}, testInfo) => {
  await installMockIpc(page, {}, defaultSeed());
  await openAdmin(page, 'menu', 'items');
  await page.locator('[data-control="open-shai-naanaa"]').click();
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: `${DIR}/item-form-${testInfo.project.name}.png`,
    animations: 'disabled',
  });
});

test('capture the bank accounts list — Pass A §A.4', async ({ page }, testInfo) => {
  await installMockIpc(page, {}, defaultSeed());
  await openAdmin(page, 'menu', 'banks');
  await page.screenshot({
    path: `${DIR}/bank-accounts-${testInfo.project.name}.png`,
    animations: 'disabled',
  });
});

test('capture the users list — Pass A §A.4', async ({ page }, testInfo) => {
  await installMockIpc(page, {}, defaultSeed());
  await openAdmin(page, 'staff');
  await page.screenshot({
    path: `${DIR}/users-${testInfo.project.name}.png`,
    animations: 'disabled',
  });
});

test('capture sign-in, name step — Pass B §B.4', async ({ page }, testInfo) => {
  await installMockIpc(page, {}, defaultSeed());
  await page.goto('/');
  await page.waitForSelector('[data-region="user-tiles"]');
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: `${DIR}/sign-in-1-${testInfo.project.name}.png`,
    animations: 'disabled',
  });
});

test('capture sign-in, PIN step with a lockout — Pass B §B.4', async ({
  page,
}, testInfo) => {
  await installMockIpc(
    page,
    {
      sign_in: refuses({
        kind: 'LockedOut',
        message: 'تم إيقاف الإدخال مؤقتًا.',
        seconds_remaining: 43,
      }),
    },
    defaultSeed(),
  );
  await page.goto('/');
  await page.locator('[data-user="u-admin"]').click();
  for (const digit of '0000') await page.locator(`[data-key="${digit}"]`).click();
  await page.locator('[data-key="done"]').click();
  await page.waitForSelector('[data-region="pin-notice"]');
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: `${DIR}/sign-in-lockout-${testInfo.project.name}.png`,
    animations: 'disabled',
  });
});

test('capture the till as a cashier — Pass B §B.4, role visibility', async ({
  page,
}, testInfo) => {
  await installMockIpc(page, {}, defaultSeed());
  await openTill(page, 'cashier');
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: `${DIR}/till-cashier-${testInfo.project.name}.png`,
    animations: 'disabled',
  });
});
