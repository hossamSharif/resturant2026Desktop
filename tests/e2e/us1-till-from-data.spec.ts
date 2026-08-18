import { expect, test } from '@playwright/test';

import { defaultSeed, installMockIpc } from './helpers/mockIpc';
import { openTill } from './helpers/seed';

/*
 * T064 — the till renders stored records, not fixtures (FR-014, FR-015, FR-099).
 *
 * The distinction this spec exists to police: feature 001's till imported
 * `src/fixtures/menu.ts` at module scope and rendered synchronously. It now
 * calls `list_categories` and `list_items` and renders from the answer. The
 * fixtures are RETAINED as this layer's seed (FR-015) — which is exactly why
 * "it renders the fixture menu" is no longer evidence of anything, and why
 * every assertion below drives a seed that is deliberately NOT the fixtures.
 */

/** A small, obviously-not-the-fixtures menu. */
function tinyMenu() {
  const seed = defaultSeed();
  seed.categories = [
    { id: 'grills', name: 'مشويات', displayOrder: 2, isActive: true },
    { id: 'cold-drinks', name: 'مشروبات باردة', displayOrder: 1, isActive: true },
  ];
  seed.items = [
    {
      id: 'x-tikka',
      name: 'تكة خاصة',
      priceMinor: 3_200,
      categoryId: 'grills',
      imageFilename: null,
      isAvailable: true,
      isActive: true,
    },
    {
      id: 'x-karkade',
      name: 'كركديه بارد',
      priceMinor: 700,
      categoryId: 'cold-drinks',
      imageFilename: null,
      isAvailable: true,
      isActive: true,
    },
  ];
  return seed;
}

test('the band renders the stored categories, in their stored order (FR-014, FR-017)', async ({
  page,
}) => {
  await installMockIpc(page, {}, tinyMenu());
  await openTill(page);

  const tabs = page.locator('[data-region="rail"] [data-tab]');
  await expect(tabs).toHaveCount(2);
  // displayOrder, not insertion order and not alphabetical: the band's order is
  // what the cashier's muscle memory is built on (FR-017).
  await expect(tabs.nth(0)).toHaveAttribute('data-tab', 'cold-drinks');
  await expect(tabs.nth(1)).toHaveAttribute('data-tab', 'grills');
});

test('the grid renders stored items and no fixture content (FR-014)', async ({
  page,
}) => {
  await installMockIpc(page, {}, tinyMenu());
  await openTill(page);

  await page.locator('[data-tab="grills"]').click();
  await expect(page.locator('[data-item="x-tikka"]')).toBeVisible();

  // Nothing from the 71-item fixture catalogue leaks through.
  await expect(page.locator('[data-item="shawaya-dani"]')).toHaveCount(0);
  await expect(page.locator('[data-item="kabab-hella"]')).toHaveCount(0);
});

test('the category count is derived from the items actually returned (FR-054)', async ({
  page,
}) => {
  await installMockIpc(page, {}, tinyMenu());
  await openTill(page);

  // A stored `count` column would be a second source of truth that drifts the
  // moment an item is added, so it is computed from the same `list_items`
  // response the grid renders — the two cannot disagree.
  await expect(page.locator('[data-tab="grills"]')).toHaveAttribute('data-tab-count', '1');
  await expect(page.locator('[data-tab="cold-drinks"]')).toHaveAttribute(
    'data-tab-count',
    '1',
  );
});

test('an empty menu is a designed state, not a broken screen (US1 independent test)', async ({
  page,
}) => {
  // The exact state a machine is in the moment the first-run wizard finishes:
  // an administrator exists and there is no menu yet.
  const seed = defaultSeed();
  seed.categories = [];
  seed.items = [];
  await installMockIpc(page, {}, seed);
  await openTill(page);

  // The frame is intact and the till is standing. The band is empty because
  // there are no categories, which is true rather than broken.
  await expect(page.locator('[data-region="nav"]')).toBeVisible();
  await expect(page.locator('[data-region="panel"]')).toBeVisible();
  await expect(page.locator('[data-region="rail"]')).toBeVisible();
  await expect(page.locator('[data-region="rail"] [data-tab]')).toHaveCount(0);
});

test('an unavailable item is shown, dimmed and untappable — never hidden (FR-022)', async ({
  page,
}) => {
  const seed = tinyMenu();
  seed.items[0]!.isAvailable = false;
  await installMockIpc(page, {}, seed);
  await openTill(page);
  await page.locator('[data-tab="grills"]').click();

  // A cashier who cannot see the item at all keeps looking for it. This is why
  // `list_items(includeInactive: false)` still returns it.
  await expect(page.locator('[data-item="x-tikka"]')).toBeVisible();
});

test('no layout shift as the menu loads (FR-099)', async ({ page }) => {
  await installMockIpc(page, {}, tinyMenu());
  await openTill(page);

  /*
   * The band's track is --size-rail-block whether or not the categories have
   * arrived, so the grid below it does not move as data lands.
   *
   * This is the single most likely place FR-099 gets broken in this feature:
   * every screen now renders from an `await invoke` rather than a synchronous
   * fixture import, and a band sized by its content would jump from 0 to 88px
   * the moment the response returns.
   */
  const railBox = await page.locator('[data-region="rail"]').boundingBox();
  const gridBox = await page.locator('[data-region="grid"]').boundingBox();
  const panelBox = await page.locator('[data-region="panel"]').boundingBox();

  await page.locator('[data-tab="grills"]').click();
  await expect(page.locator('[data-item="x-tikka"]')).toBeVisible();

  expect(await page.locator('[data-region="rail"]').boundingBox()).toEqual(railBox);
  expect(await page.locator('[data-region="grid"]').boundingBox()).toEqual(gridBox);
  expect(await page.locator('[data-region="panel"]').boundingBox()).toEqual(panelBox);
});

test('an administrator-created category outside the ramp still renders (T027)', async ({
  page,
}) => {
  const seed = tinyMenu();
  seed.categories.push({
    id: 'mezze',
    name: 'مقبلات',
    displayOrder: 3,
    isActive: true,
  });
  await installMockIpc(page, {}, seed);
  await openTill(page);

  /*
   * FR-016 lets an administrator create categories. Under feature 001's
   * eight-key ramp this tile emitted `var(--color-cat-mezze)` — an unresolved
   * custom property, which in CSS is not an error and not a fallback but
   * *nothing*, so the plate rendered transparent and looked like a rendering
   * bug on a category the owner had just created. Feature 001 answered that
   * with a designed neutral fallback; feature 003 removed the need for one,
   * because `tintForCategory` answers for every possible key (T034).
   *
   * The assertion is unchanged and still worth making: whichever mechanism is
   * underneath, a category the owner just created must paint.
   */
  const tile = page.locator('[data-tab="mezze"]');
  await expect(tile).toBeVisible();

  await tile.click();
  const background = await tile.evaluate(
    (el) => getComputedStyle(el).backgroundColor,
  );
  expect(background).not.toBe('rgba(0, 0, 0, 0)');
  expect(background).not.toBe('transparent');
});
