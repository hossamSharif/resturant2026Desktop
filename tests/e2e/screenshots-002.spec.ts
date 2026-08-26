import { test } from '@playwright/test';

import { defaultSeed, installMockIpc, refuses } from './helpers/mockIpc';
import { openTill, seedOrder } from './helpers/seed';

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
  await page.locator('[data-action="confirm-user"]').click();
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

/* ===========================================================================
 * Story 4 — T142 (§B.4)
 *
 * The three shift screens. Two things the critique specifically has to see,
 * and the captures are staged to show them:
 *
 *   - §B.2.3's first residual: the grid region is 826×616 at 1366 and
 *     1380×928 at 1920, so a slab composed at one may look adrift at the
 *     other. Both resolutions, every screen.
 *   - §B.1.0's whole claim: the frame stays and the order panel is readable
 *     and UNDIMMED behind an interruption. So the payout capture is taken
 *     mid-order, not on an empty till.
 * ======================================================================== */

function tradedShift() {
  const seed = defaultSeed();
  const shiftId = seed.shifts[0]!.id;
  const line = (
    orderNumber: number,
    totalMinor: number,
    method: 'cash' | 'bank',
    bankAccountId: string | null,
  ) => ({
    id: `o${orderNumber}`,
    orderNumber,
    businessDate: '2026-08-16',
    shiftId,
    createdAt: '2026-08-16T12:00:00',
    lines: [],
    subtotalMinor: totalMinor,
    discountType: null,
    discountValue: null,
    discountAmountMinor: 0,
    totalMinor,
    method,
    bankAccountId,
    referenceNo: bankAccountId ? `REF-${orderNumber}` : null,
    receivedMinor: method === 'cash' ? totalMinor : null,
    isVoided: false,
    voidReason: null,
    voidedByUserId: null,
  });
  seed.orders = [
    line(1, 30_000, 'cash', null),
    line(2, 8_400, 'cash', null),
    line(3, 12_000, 'bank', 'bank-khartoum'),
    line(4, 4_500, 'bank', 'bank-omdurman'),
  ];
  return seed;
}

test('capture the shift-open screen — Pass B §B.4', async ({ page }, testInfo) => {
  await installMockIpc(page, {}, { ...defaultSeed(), shifts: [] });
  await openTill(page, 'cashier');
  await page.waitForSelector('[data-screen="shift-open"]');
  // A part-keyed float, so the critique sees the figure well occupied rather
  // than at its zero state.
  for (const digit of '2000') await page.locator(`[data-key="${digit}"]`).click();

  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: `${DIR}/shift-open-${testInfo.project.name}.png`,
    animations: 'disabled',
  });
});

test('capture the payout screen mid-order — Pass B §B.4', async ({
  page,
}, testInfo) => {
  await installMockIpc(page, {}, defaultSeed());
  await openTill(page, 'cashier');
  // §B.1.0's claim is that the order stays readable behind an interruption.
  // Capturing this on an empty till would photograph the claim untested.
  await seedOrder(page, ['shawaya-dani', 'shai-naanaa']);

  await page.locator('[data-nav="shift"]').click();
  await page.locator('[data-action="open-payout"]').click();
  for (const digit of '1500') await page.locator(`[data-key="${digit}"]`).click();
  await page.locator('[data-control="payout-reason"]').fill('أسطوانة غاز');

  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: `${DIR}/payout-${testInfo.project.name}.png`,
    animations: 'disabled',
  });
});

test('capture the shift-close count step — Pass B §B.4', async ({
  page,
}, testInfo) => {
  await installMockIpc(page, {}, tradedShift());
  await openTill(page, 'cashier');
  await page.locator('[data-nav="shift"]').click();
  await page.locator('[data-action="open-close-shift"]').click();
  for (const digit of '38600') await page.locator(`[data-key="${digit}"]`).click();

  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: `${DIR}/shift-close-count-${testInfo.project.name}.png`,
    animations: 'disabled',
  });
});

/* ===========================================================================
 * Story 5 — T176 (§C.4) and the outstanding Pass B prompt (§B.4)
 * ======================================================================== */

const ITEM = 'shawaya-dani';

async function sellOne(page: import('@playwright/test').Page) {
  await seedOrder(page, [ITEM]);
  await page.locator('[data-control="received"]').click();
  for (const digit of '9999') await page.locator(`[data-key="${digit}"]`).click();
  await page.locator('[data-action="commit-order"]').click();
  await page.locator('[data-line]').first().waitFor({ state: 'detached' });
}

test('capture the order history with a voided order — Pass C §C.4', async ({
  page,
}, testInfo) => {
  // §C.1.5's whole claim is that a voided order is SHOWN as voided, in Pass
  // A's deactivated treatment. A capture with no void in it would photograph
  // the claim untested.
  await installMockIpc(page, {}, defaultSeed());
  await openTill(page, 'cashier');
  await sellOne(page);
  await sellOne(page);
  await sellOne(page);

  await page.locator('[data-nav="shift"]').click();
  await page.locator('[data-action="open-history"]').click();
  await page.locator('[data-action="void-2"]').click();
  await page.locator('[data-control="void-reason"]').fill('طلب خاطئ');
  await page.locator('[data-action="confirm-void"]').click();
  await page.locator('[data-admin="u-admin"]').click();
  for (const digit of '4271') await page.locator(`[data-key="${digit}"]`).click();
  await page.locator('[data-key="done"]').click();
  await page.locator('[data-order="2"][data-voided="true"]').waitFor();

  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: `${DIR}/order-history-${testInfo.project.name}.png`,
    animations: 'disabled',
  });
});

test('capture the authorization prompt mid-sale — Pass B §B.4, outstanding', async ({
  page,
}, testInfo) => {
  /*
   * §B.4 recorded this as the one Pass B screen with no screenshot: it had no
   * call site until Story 5 wired it to the over-threshold discount, and
   * capturing it through a synthetic harness would have photographed a
   * component in a state the application never puts it in.
   *
   * It is captured here in the state §B.1.0 makes its central claim about —
   * mid-sale, with the order still readable and undimmed in the panel behind.
   */
  await installMockIpc(page, {}, defaultSeed());
  await openTill(page, 'cashier');
  await seedOrder(page, [ITEM, 'shai-naanaa']);

  await page.locator('[data-action="open-discount"]').click();
  for (const digit of '600') await page.locator(`[data-key="${digit}"]`).click();
  await page.locator('[data-action="apply-discount"]').click();
  await page.locator('[data-region="admin-auth"]').waitFor();

  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: `${DIR}/admin-auth-${testInfo.project.name}.png`,
    animations: 'disabled',
  });
});

test('capture the discount slab — Pass B §B.4', async ({ page }, testInfo) => {
  await installMockIpc(page, {}, defaultSeed());
  await openTill(page, 'cashier');
  await seedOrder(page, [ITEM]);
  await page.locator('[data-action="open-discount"]').click();
  await page.locator('[data-discount-kind="percent"]').click();
  for (const digit of '15') await page.locator(`[data-key="${digit}"]`).click();

  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: `${DIR}/discount-${testInfo.project.name}.png`,
    animations: 'disabled',
  });
});

test('capture the till mid-sale with change due — Pass B §B.4', async ({
  page,
}, testInfo) => {
  // The panel with the commit action in place, so the §B.4 critique can check
  // that the method row's third cell did not crowd the two beside it.
  await installMockIpc(page, {}, defaultSeed());
  await openTill(page, 'cashier');
  await seedOrder(page, [ITEM, 'shai-naanaa']);
  await page.locator('[data-control="received"]').click();
  for (const digit of '5000') await page.locator(`[data-key="${digit}"]`).click();

  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: `${DIR}/till-mid-sale-${testInfo.project.name}.png`,
    animations: 'disabled',
  });
});

test('capture the shift-close handover with a shortfall — Pass B §B.4', async ({
  page,
}, testInfo) => {
  // A SHORT drawer and two bank accounts: the densest state of the densest
  // screen in the pass, which is where §B.2.1's hairline reflex bites.
  await installMockIpc(page, {}, tradedShift());
  await openTill(page, 'cashier');
  await page.locator('[data-nav="shift"]').click();
  await page.locator('[data-action="open-close-shift"]').click();
  for (const digit of '38600') await page.locator(`[data-key="${digit}"]`).click();
  await page.locator('[data-action="close-shift"]').click();
  await page.waitForSelector('[data-step="handover"]');

  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: `${DIR}/shift-close-handover-${testInfo.project.name}.png`,
    animations: 'disabled',
  });
});

/* ===========================================================================
 * T227 — the three report screens, Pass C §C.4
 * ---------------------------------------------------------------------------
 * All three on the SEEDED FIXTURE DAY (T212), so the critique is written
 * against a screen carrying real figures rather than a placeholder. §C.1.2's
 * rules are about density — one answer, groups as headings and space, a column
 * that refuses to widen — and none of them can be judged on an empty report.
 *
 * The shift report is captured CLOSED and SHORT: a variance in `--color-alert`
 * beside two bank accounts is the densest state the pattern reaches, which is
 * where §C.2's dashboard reflex would show if it were still there.
 * ======================================================================== */

test('capture the shift report — Pass C §C.4', async ({ page }, testInfo) => {
  const { closeFixtureShift, seedDay, FIXTURE_SHIFT, FIXTURE_FIGURES } = await import(
    '../fixtures/seedDay'
  );
  // 300 short, so the alert tone and its sentence are both on the capture.
  await installMockIpc(
    page,
    {},
    closeFixtureShift(seedDay(), FIXTURE_FIGURES.expectedCashMinor - 300),
  );
  await openTill(page, 'admin');
  await page.locator('[data-nav="reports"]').click();
  await page.locator('[data-tab-admin="shifts"]').click();
  await page.locator(`[data-shift="${FIXTURE_SHIFT}"]`).click();
  await page.waitForSelector('[data-group="voids"]');

  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: `${DIR}/shift-report-${testInfo.project.name}.png`,
    animations: 'disabled',
  });
});

test('capture the daily sales report — Pass C §C.4', async ({ page }, testInfo) => {
  const { seedDay } = await import('../fixtures/seedDay');
  await installMockIpc(page, {}, seedDay());
  await openTill(page, 'admin');
  await page.locator('[data-nav="reports"]').click();
  await page.waitForSelector('[data-group="orders"]');

  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: `${DIR}/daily-sales-report-${testInfo.project.name}.png`,
    animations: 'disabled',
  });
});

test('capture the product report and its tally — Pass C §C.4', async ({
  page,
}, testInfo) => {
  const { seedDay } = await import('../fixtures/seedDay');
  await installMockIpc(page, {}, seedDay());
  await openTill(page, 'admin');
  await page.locator('[data-nav="reports"]').click();
  await page.locator('[data-tab-admin="products"]').click();
  await page.waitForSelector('[data-group="hourly"]');

  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: `${DIR}/product-report-${testInfo.project.name}.png`,
    animations: 'disabled',
  });
});
