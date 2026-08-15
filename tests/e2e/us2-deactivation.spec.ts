import { expect, test } from '@playwright/test';

import { defaultSeed, installMockIpc } from './helpers/mockIpc';
import { openTill } from './helpers/seed';

/*
 * T096 — deactivation, never deletion (FR-025, SC-006, SC-015).
 *
 * SC-006 claims zero deletions. Three things carry that claim, at three
 * different levels, and this spec covers the one an interface can show:
 *
 *   1. `scripts/check-no-delete.mjs` — no DELETE FROM anywhere in src-tauri.
 *   2. `cargo test` — deactivation leaves the row present and unmodified.
 *   3. HERE — the interface offers no way to delete, and a deactivated record
 *      keeps its identity everywhere it is still referenced.
 */

function menu() {
  const seed = defaultSeed();
  seed.categories = [
    { id: 'grills', name: 'مشويات', displayOrder: 1, isActive: true },
    { id: 'desserts', name: 'حلويات', displayOrder: 2, isActive: true },
  ];
  seed.items = [
    {
      id: 'tikka',
      name: 'تكة لحم',
      priceMinor: 3_200,
      categoryId: 'grills',
      imageFilename: null,
      isAvailable: true,
      isActive: true,
    },
    {
      id: 'basbusa',
      name: 'بسبوسة',
      priceMinor: 900,
      categoryId: 'desserts',
      imageFilename: null,
      isAvailable: true,
      isActive: true,
    },
  ];
  return seed;
}

test.beforeEach(async ({ page }) => {
  await installMockIpc(page, {}, menu());
});

test('no screen in the feature offers a delete control (SC-006)', async ({ page }) => {
  await openTill(page, 'admin');

  for (const [destination, tab] of [
    ['menu', 'categories'],
    ['menu', 'items'],
    ['menu', 'banks'],
    ['staff', null],
    ['settings', null],
  ] as const) {
    await page.locator(`[data-nav="${destination}"]`).click();
    if (tab) await page.locator(`[data-tab-admin="${tab}"]`).click();

    const body = await page.locator('[data-region="admin-frame"]').innerText();
    // The absence of the verb from the surface IS the enforcement — there is
    // no `delete_*` command in the contract either.
    expect(body, `a delete control appeared on ${destination}/${tab}`).not.toMatch(
      /احذف|حذف نهائي|امسح السجل/,
    );
  }
});

test('a deactivated item leaves the till but keeps its row (FR-025)', async ({ page }) => {
  await openTill(page, 'admin');
  await page.locator('[data-nav="menu"]').click();
  await page.locator('[data-tab-admin="items"]').click();

  await page.locator('[data-action="toggle-tikka"]').click();
  await expect(page.locator('[data-entry="tikka"]')).toHaveAttribute('data-active', 'false');

  // Off the till...
  await page.locator('[data-nav="order"]').click();
  await page.locator('[data-tab="grills"]').click();
  await expect(page.locator('[data-item="tikka"]')).toHaveCount(0);

  // ...and still in the administrative list, with its name and price intact.
  await page.locator('[data-nav="menu"]').click();
  await page.locator('[data-tab-admin="items"]').click();
  await expect(page.locator('[data-entry="tikka"]')).toContainText('تكة لحم');
});

test('deactivation is reversible (FR-025)', async ({ page }) => {
  await openTill(page, 'admin');
  await page.locator('[data-nav="menu"]').click();
  await page.locator('[data-tab-admin="items"]').click();

  await page.locator('[data-action="toggle-tikka"]').click();
  await expect(page.locator('[data-action="toggle-tikka"]')).toContainText('تفعيل');
  await page.locator('[data-action="toggle-tikka"]').click();
  await expect(page.locator('[data-entry="tikka"]')).toHaveAttribute('data-active', 'true');

  await page.locator('[data-nav="order"]').click();
  await page.locator('[data-tab="grills"]').click();
  await expect(page.locator('[data-item="tikka"]')).toBeVisible();
});

test('deactivating a category takes its items off the till too', async ({ page }) => {
  await openTill(page, 'admin');
  await page.locator('[data-nav="menu"]').click();
  await page.locator('[data-action="toggle-desserts"]').click();

  await page.locator('[data-nav="order"]').click();
  // Otherwise the grid would hold cards whose category tab no longer exists —
  // reachable by search, unreachable by the band.
  await expect(page.locator('[data-tab="desserts"]')).toHaveCount(0);
  await expect(page.locator('[data-item="basbusa"]')).toHaveCount(0);
});

test('the deactivated state is a word, not opacity alone (SC-029, FR-049)', async ({
  page,
}) => {
  await openTill(page, 'admin');
  await page.locator('[data-nav="menu"]').click();
  await page.locator('[data-tab-admin="items"]').click();
  await page.locator('[data-action="toggle-tikka"]').click();

  // A half-faded row is exactly what disappears at arm's length, at an angle,
  // under fluorescent light, on a cheap panel.
  await expect(page.locator('[data-figure="status-tikka"]')).toHaveText('موقوف');

  const opacity = await page
    .locator('[data-entry="tikka"]')
    .evaluate((el) => getComputedStyle(el).opacity);
  expect(Number(opacity)).toBe(1);
});

test('the status slot exists on active entries too, so nothing moves', async ({ page }) => {
  await openTill(page, 'admin');
  await page.locator('[data-nav="menu"]').click();
  await page.locator('[data-tab-admin="items"]').click();

  const detailBefore = await page.locator('[data-figure="detail-tikka"]').boundingBox();
  await page.locator('[data-action="toggle-tikka"]').click();
  await expect(page.locator('[data-figure="status-tikka"]')).toHaveText('موقوف');

  // Deactivating one entry must not shove the figures beside it.
  const detailAfter = await page.locator('[data-figure="detail-tikka"]').boundingBox();
  expect(detailAfter?.x).toBe(detailBefore?.x);
  expect(detailAfter?.width).toBe(detailBefore?.width);
});
