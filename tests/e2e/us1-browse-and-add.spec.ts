import { expect, test } from '@playwright/test';

// The catalogue, not ./menu — these specs run outside Vite, and menu.ts
// resolves its images through import.meta.glob.
import { catalogItems as items, categories } from '../../src/fixtures/catalog';
import { openTill } from './helpers/seed';

/*
 * T039 — User Story 1. Written before CategoryRail, ItemGrid, ItemCard, and
 * OrderPanel exist.
 *
 * The independent test for US1: load the till, tap through all eight category
 * tabs, tap a selection of items, and confirm the grid filters, the selected
 * tab is visibly distinct, and the panel accumulates the tapped lines.
 */

const first = categories[0]!;

test.beforeEach(async ({ page }) => {
  await openTill(page);
  await page.waitForSelector('[data-region="rail"] [data-tab]');
});

test('the rail shows every category, in fixture order (FR-016)', async ({ page }) => {
  const tabs = page.locator('[data-region="rail"] [data-tab]');
  await expect(tabs).toHaveCount(categories.length);

  const ordered = [...categories].sort((a, b) => a.order - b.order);
  for (const [i, category] of ordered.entries()) {
    await expect(tabs.nth(i)).toHaveAttribute('data-tab', category.id);
    // Full Arabic name, no abbreviated label field (FR-050, research.md R2).
    // The label only — the tile also carries an item count (FR-054).
    await expect(tabs.nth(i).locator('[data-tab-label]')).toHaveText(category.name);
  }
});

test('the first category is selected on load, with no cashier action', async ({ page }) => {
  await expect(page.locator(`[data-tab="${first.id}"]`)).toHaveAttribute(
    'aria-selected',
    'true',
  );
});

test('tapping a tab filters the grid to that category (FR-017)', async ({ page }) => {
  for (const category of categories) {
    await page.locator(`[data-tab="${category.id}"]`).click();

    const expected = items.filter((i) => i.categoryId === category.id);
    const cards = page.locator('[data-region="grid"] [data-item]');
    await expect(cards).toHaveCount(expected.length);

    // Every card on screen belongs to the tapped category — a count alone
    // would pass if the grid showed the right number of the wrong items.
    const shown = await cards.evaluateAll((els) =>
      els.map((e) => e.getAttribute('data-category')),
    );
    expect(new Set(shown)).toEqual(new Set([category.id]));
  }
});

test('the selected tab is visibly distinct, and only one is selected', async ({ page }) => {
  const target = categories[3]!;
  await page.locator(`[data-tab="${target.id}"]`).click();

  await expect(page.locator('[data-tab][aria-selected="true"]')).toHaveCount(1);
  await expect(page.locator(`[data-tab="${target.id}"]`)).toHaveAttribute(
    'aria-selected',
    'true',
  );

  // "Visibly distinct" measured, not assumed: the selected tab is its own
  // category plate, fully lit, so its background differs from an unselected
  // tab's (design-plan.md §1, §6.6).
  const other = categories[4]!;
  const selectedBg = await page
    .locator(`[data-tab="${target.id}"]`)
    .evaluate((e) => getComputedStyle(e).backgroundColor);
  const unselectedBg = await page
    .locator(`[data-tab="${other.id}"]`)
    .evaluate((e) => getComputedStyle(e).backgroundColor);
  expect(selectedBg).not.toBe(unselectedBg);
});

test('tapping an item card adds a line at quantity 1 with the right total (FR-021)', async ({
  page,
}) => {
  const item = items.find((i) => i.categoryId === first.id)!;
  await page.locator(`[data-item="${item.id}"]`).click();

  const line = page.locator(`[data-line="${item.id}"]`);
  await expect(line).toHaveCount(1);
  await expect(line.locator('[data-figure="qty"]')).toHaveText('1');

  const pounds = item.priceMinor.toLocaleString('en-US');
  await expect(line.locator('[data-figure="line-total"]')).toContainText(pounds);
});

test('tapping the same card again increments rather than adding a second line (FR-021)', async ({
  page,
}) => {
  const item = items.find((i) => i.categoryId === first.id)!;
  const card = page.locator(`[data-item="${item.id}"]`);

  await card.click();
  await card.click();
  await card.click();

  await expect(page.locator(`[data-line="${item.id}"]`)).toHaveCount(1);
  await expect(
    page.locator(`[data-line="${item.id}"] [data-figure="qty"]`),
  ).toHaveText('3');

  const pounds = (item.priceMinor * 3).toLocaleString('en-US');
  await expect(
    page.locator(`[data-line="${item.id}"] [data-figure="line-total"]`),
  ).toContainText(pounds);
});

test('distinct items accumulate as separate lines, in tap order', async ({ page }) => {
  const three = items.filter((i) => i.categoryId === first.id).slice(0, 3);
  for (const item of three) {
    await page.locator(`[data-item="${item.id}"]`).click();
  }

  const lines = page.locator('[data-line]');
  await expect(lines).toHaveCount(3);
  const ids = await lines.evaluateAll((els) =>
    els.map((e) => e.getAttribute('data-line')),
  );
  expect(ids).toEqual(three.map((i) => i.id));
});

test('scrolling the grid leaves the rail, panel, and payment area fixed (FR-020)', async ({
  page,
}) => {
  /*
   * The grid is filled by SEARCH rather than by picking the biggest category,
   * and the change is Ruling C's doing.
   *
   * This used to select the 28-item category, on the note that it "actually
   * overflows at 1920". At the reference's density it does not: the cards came
   * down from 264 to 176 and the column count went from six to seven, so
   * twenty-eight of them now fit on screen with room to spare and the test was
   * scrolling a grid that had nowhere to go. It failed asserting
   * `scrollTop > 0` — correctly, because the premise had quietly expired.
   *
   * Search filters across ALL categories rather than within one (FR-052), so a
   * single common letter puts most of the menu in the grid at once. `ا` matches
   * 66 of the 79 fixture items, which is ten rows at the widest viewport and
   * more at every other — an overflow that cannot evaporate the next time the
   * cards get smaller.
   */
  await page.locator('[data-control="search"]').fill('ا');
  await expect
    .poll(() => page.locator('[data-region="grid"] [data-item]').count())
    .toBeGreaterThan(40);

  const scrollable = await page
    .locator('[data-region="grid"]')
    .evaluate((el) => el.scrollHeight - el.clientHeight);
  expect(scrollable, 'the grid does not overflow, so this asserts nothing').toBeGreaterThan(
    0,
  );

  const fixedRegions = ['rail', 'panel', 'panel-footer', 'payment'];
  type Box = { x: number; y: number; width: number; height: number };
  const before: Record<string, Box> = {};
  for (const region of fixedRegions) {
    before[region] = (await page.locator(`[data-region="${region}"]`).boundingBox())!;
  }

  const grid = page.locator('[data-region="grid"]');
  await grid.evaluate((el) => el.scrollBy(0, 400));
  await expect
    .poll(async () => grid.evaluate((el) => el.scrollTop))
    .toBeGreaterThan(0);

  for (const region of fixedRegions) {
    const after = await page.locator(`[data-region="${region}"]`).boundingBox();
    expect(after).toEqual(before[region]);
  }
});
