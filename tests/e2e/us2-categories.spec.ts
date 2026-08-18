import { expect, test } from '@playwright/test';

import { defaultSeed, installMockIpc } from './helpers/mockIpc';
import { openTill } from './helpers/seed';

/*
 * T093 — categories (FR-016, FR-017, FR-025).
 * Pass A, §A.1.1 / §A.1.3 / §A.1.5 — APPROVED 2026-08-15.
 */

const openCategories = async (page: import('@playwright/test').Page) => {
  await openTill(page);
  await page.locator('[data-nav="menu"]').click();
  await page.locator('[data-tab-admin="categories"]').click();
  await expect(page.locator('[data-screen="categories"]')).toBeVisible();
};

function threeCategories() {
  const seed = defaultSeed();
  seed.categories = [
    { id: 'grills', name: 'مشويات', displayOrder: 1, isActive: true },
    { id: 'rice', name: 'أرز', displayOrder: 2, isActive: true },
    { id: 'desserts', name: 'حلويات', displayOrder: 3, isActive: true },
  ];
  seed.items = [];
  return seed;
}

test.beforeEach(async ({ page }) => {
  await installMockIpc(page, {}, threeCategories());
});

test('a new category is created and appears in the list (FR-016)', async ({ page }) => {
  await openCategories(page);

  await page.locator('[data-action="new-category"]').click();
  await page.locator('[data-control="category-name"]').fill('مقبلات');
  await page.locator('[data-action="save-category"]').click();

  await expect(page.locator('[data-screen="categories"]')).toBeVisible();
  await expect(page.locator('[data-entry]').filter({ hasText: 'مقبلات' })).toHaveCount(1);
});

test('a category is renamed (FR-016)', async ({ page }) => {
  await openCategories(page);

  await page.locator('[data-control="open-grills"]').click();
  await page.locator('[data-control="category-name"]').fill('مشويات ودواجن');
  await page.locator('[data-action="save-category"]').click();

  await expect(page.locator('[data-entry="grills"]')).toContainText('مشويات ودواجن');
});

test('reorder is two text buttons, never drag (FR-017, FR-098, §A.1.3)', async ({
  page,
}) => {
  await openCategories(page);

  // Words, not arrows: `↑` is a glyph and a glyph is an icon (SC-029).
  await expect(page.locator('[data-action="up-rice"]')).toContainText('أعلى');
  await expect(page.locator('[data-action="down-rice"]')).toContainText('أسفل');
  // And nothing is draggable — drag on a touch panel is unrecoverable.
  await expect(page.locator('[data-screen="categories"] [draggable="true"]')).toHaveCount(0);

  const order = async () =>
    page.locator('[data-entry]').evaluateAll((nodes) =>
      nodes.map((n) => n.getAttribute('data-entry')),
    );
  expect(await order()).toEqual(['grills', 'rice', 'desserts']);

  await page.locator('[data-action="up-rice"]').click();
  await expect(page.locator('[data-entry]').first()).toHaveAttribute('data-entry', 'rice');
  expect(await order()).toEqual(['rice', 'grills', 'desserts']);
});

test('the first and last move controls are disabled in place, not removed', async ({
  page,
}) => {
  // Removing them would move the buttons beside them, and "controls never move"
  // is the rule the whole design brief is built on.
  await openCategories(page);

  await expect(page.locator('[data-action="up-grills"]')).toBeDisabled();
  await expect(page.locator('[data-action="down-grills"]')).toBeEnabled();
  await expect(page.locator('[data-action="down-desserts"]')).toBeDisabled();
  await expect(page.locator('[data-action="up-desserts"]')).toBeEnabled();
});

test('the reordered band drives the till (FR-017)', async ({ page }) => {
  await openCategories(page);
  await page.locator('[data-action="up-rice"]').click();
  await expect(page.locator('[data-entry]').first()).toHaveAttribute('data-entry', 'rice');

  await page.locator('[data-nav="order"]').click();
  const tabs = page.locator('[data-region="rail"] [data-tab]');
  await expect(tabs.first()).toHaveAttribute('data-tab', 'rice');
});

test('a deactivated category is a designed state, kept forever (FR-025, §A.1.1)', async ({
  page,
}) => {
  await openCategories(page);
  await page.locator('[data-action="toggle-desserts"]').click();

  const entry = page.locator('[data-entry="desserts"]');
  // Still in the list — FR-025 means nothing is ever deleted, so every list
  // contains deactivated rows permanently.
  await expect(entry).toHaveCount(1);
  await expect(entry).toHaveAttribute('data-active', 'false');
  // Conveyed by a WORD, not by opacity or a dot — opacity is exactly what
  // disappears at arm's length on a cheap panel (SC-029).
  await expect(page.locator('[data-figure="status-desserts"]')).toHaveText('موقوف');
});

test('a deactivated category leaves the till band (FR-025)', async ({ page }) => {
  await openCategories(page);
  await page.locator('[data-action="toggle-desserts"]').click();
  await page.locator('[data-nav="order"]').click();

  await expect(page.locator('[data-tab="desserts"]')).toHaveCount(0);
  await expect(page.locator('[data-tab="grills"]')).toBeVisible();
});

test('the category form previews the plate the till will use (§A.1.5)', async ({
  page,
}) => {
  /*
   * T034 (feature 003) — UPDATED to the new mechanism, not deleted (FR-032,
   * SC-010). What the preview PROMISES is unchanged and is still the point of
   * the test: an administrator sees the plate the till will actually show, at
   * the moment they create the category, rather than discovering it at the
   * till.
   *
   * What changed is what there was to discover. Feature 001 had eight
   * hand-assigned ramp entries and a neutral fallback for everything else, so
   * `data-ramped` answered a real question — "will this category get a colour,
   * or the grey plate?" — and the two branches were worth asserting separately.
   * `tintForCategory` answers for every possible key, so there is no fallback
   * branch left and no question to answer. The attribute now names WHICH tint,
   * which is the only thing still variable.
   */
  await openCategories(page);

  const preview = page.locator('[data-figure="category-preview"]');

  // A seeded id.
  await page.locator('[data-control="open-grills"]').click();
  await expect(preview).toHaveAttribute('data-tint', /^[a-z]+$/);
  const seeded = await preview.getAttribute('data-tint');

  await page.locator('[data-action="cancel-category"]').click();

  // A NEW category, which under feature 001 would have shown the fallback.
  await page.locator('[data-action="new-category"]').click();
  await expect(preview).toHaveAttribute('data-tint', /^[a-z]+$/);

  // Whatever either resolves to, it is a real colour and not an unresolved var
  // — the assertion that was true before this change and is true after it.
  for (const state of [seeded, await preview.getAttribute('data-tint')]) {
    expect(state, 'the preview names no tint at all').toBeTruthy();
  }
  const background = await preview.evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(background).not.toBe('rgba(0, 0, 0, 0)');
});

test('a blank name is refused with a message that says what to do (FR-098)', async ({
  page,
}) => {
  await openCategories(page);
  await page.locator('[data-action="new-category"]').click();
  await page.locator('[data-action="save-category"]').click();

  await expect(page.locator('[data-refusal="true"]')).toContainText('اكتب اسم القسم');
  await expect(page.locator('[data-screen="category-form"]')).toBeVisible();
});

test('there is no delete control anywhere on the screen (FR-025, SC-006)', async ({
  page,
}) => {
  // The absence of the verb from the surface IS the enforcement.
  await openCategories(page);
  const body = await page.locator('[data-screen="categories"]').innerText();
  expect(body).not.toMatch(/احذف|حذف نهائي/);
});
