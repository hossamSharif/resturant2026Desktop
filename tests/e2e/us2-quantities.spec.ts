import { expect, test } from '@playwright/test';

import { catalogItems, categories } from '../../src/fixtures/catalog';
import { openTill } from './helpers/seed';

/*
 * T047 — User Story 2. Quantity edits, the empty state, and the footer.
 *
 * The independent test for US2: add several lines, then increase, decrease,
 * and zero out quantities. Line totals and footer figures recalculate, and no
 * control moves position during any of it.
 */

const first = categories[0]!;
const grills = catalogItems.filter((i) => i.categoryId === first.id);
const [a, b, c] = [grills[0]!, grills[1]!, grills[2]!];

const pounds = (minor: number) =>
  minor.toLocaleString('en-US');

test.beforeEach(async ({ page }) => {
  await openTill(page);
  await page.waitForSelector('[data-region="rail"] [data-tab]');
});

test('increase takes quantity 1 to 2 and updates line, subtotal, and total (FR-022)', async ({
  page,
}) => {
  await page.locator(`[data-item="${a.id}"]`).click();

  const line = page.locator(`[data-line="${a.id}"]`);
  await expect(line.locator('[data-figure="qty"]')).toHaveText('1');

  await line.locator('[data-control="increment"]').click();

  await expect(line.locator('[data-figure="qty"]')).toHaveText('2');
  await expect(line.locator('[data-figure="line-total"]')).toContainText(
    pounds(a.priceMinor * 2),
  );
  await expect(page.locator('[data-figure="subtotal"]')).toContainText(
    pounds(a.priceMinor * 2),
  );

  const discount = await page
    .locator('[data-figure="discount"]')
    .evaluate((el) => el.textContent ?? '');
  expect(discount.length).toBeGreaterThan(0);
});

test('decrease from quantity 1 removes the line (FR-023)', async ({ page }) => {
  await page.locator(`[data-item="${a.id}"]`).click();
  await page.locator(`[data-item="${b.id}"]`).click();
  await expect(page.locator('[data-line]')).toHaveCount(2);

  await page
    .locator(`[data-line="${a.id}"] [data-control="decrement"]`)
    .click();

  await expect(page.locator(`[data-line="${a.id}"]`)).toHaveCount(0);
  await expect(page.locator('[data-line]')).toHaveCount(1);
});

test('decrease from 2 lowers to 1 without removing the line', async ({ page }) => {
  const card = page.locator(`[data-item="${a.id}"]`);
  await card.click();
  await card.click();

  const line = page.locator(`[data-line="${a.id}"]`);
  await expect(line.locator('[data-figure="qty"]')).toHaveText('2');

  await line.locator('[data-control="decrement"]').click();
  await expect(line.locator('[data-figure="qty"]')).toHaveText('1');
  await expect(line).toHaveCount(1);
});

test('the footer recalculates across a sequence of edits', async ({ page }) => {
  await page.locator(`[data-item="${a.id}"]`).click();
  await page.locator(`[data-item="${b.id}"]`).click();
  await page.locator(`[data-line="${b.id}"] [data-control="increment"]`).click();

  const expected = a.priceMinor + b.priceMinor * 2;
  await expect(page.locator('[data-figure="subtotal"]')).toContainText(
    pounds(expected),
  );
});

test('removing every line shows the empty state with zeroed figures (FR-025)', async ({
  page,
}) => {
  await page.locator(`[data-item="${a.id}"]`).click();
  await page.locator(`[data-item="${b.id}"]`).click();
  await expect(page.locator('[data-region="order-empty"]')).toHaveCount(0);

  for (const item of [a, b]) {
    await page
      .locator(`[data-line="${item.id}"] [data-control="decrement"]`)
      .click();
  }

  await expect(page.locator('[data-line]')).toHaveCount(0);
  // A designed state, not an error and not a spinner.
  await expect(page.locator('[data-region="order-empty"]')).toBeVisible();

  await expect(page.locator('[data-figure="subtotal"]')).toContainText('0');
  await expect(page.locator('[data-figure="total"]')).toContainText('0');
});

test('the empty state is present on load, before anything is tapped', async ({
  page,
}) => {
  await expect(page.locator('[data-region="order-empty"]')).toBeVisible();
});

test('scrolling an overflowing line list leaves the footer and payment area pinned (FR-024)', async ({
  page,
}) => {
  /*
   * More lines than the list track can show — and "more" is a bigger number
   * than it was.
   *
   * Eight was enough while the list was two rows tall. Ruling C gave the panel
   * the category band's row and brought the row height down with everything
   * else, so the list now shows about six rows at 1366 and eleven at 1920, and
   * eight lines fit inside it with nothing to scroll. The test failed on
   * `scrollTop > 0`, which is the premise expiring rather than the panel
   * breaking.
   */
  for (const item of grills.slice(0, 16)) {
    await page.locator(`[data-item="${item.id}"]`).click();
  }

  const list = page.locator('[data-region="line-list"]');
  const scrollable = await list.evaluate((el) => el.scrollHeight - el.clientHeight);
  expect(scrollable, 'the line list does not overflow, so this asserts nothing').toBeGreaterThan(
    0,
  );
  const before = {
    footer: await page.locator('[data-region="panel-footer"]').boundingBox(),
    payment: await page.locator('[data-region="payment"]').boundingBox(),
  };

  await list.evaluate((el) => el.scrollBy(0, 300));
  await expect.poll(async () => list.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);

  expect(await page.locator('[data-region="panel-footer"]').boundingBox()).toEqual(
    before.footer,
  );
  expect(await page.locator('[data-region="payment"]').boundingBox()).toEqual(
    before.payment,
  );

  // Both must still be fully inside the viewport — pinned, not pushed off.
  const viewport = page.viewportSize()!;
  for (const region of ['panel-footer', 'payment']) {
    const box = (await page.locator(`[data-region="${region}"]`).boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(viewport.height + 1);
  }
});

test('a quantity edit does not reorder the lines (FR-015)', async ({ page }) => {
  for (const item of [a, b, c]) {
    await page.locator(`[data-item="${item.id}"]`).click();
  }
  const ids = async () =>
    page.locator('[data-line]').evaluateAll((els) =>
      els.map((e) => e.getAttribute('data-line')),
    );

  const before = await ids();
  await page.locator(`[data-line="${a.id}"] [data-control="increment"]`).click();
  await page.locator(`[data-line="${c.id}"] [data-control="increment"]`).click();
  await page.locator(`[data-line="${c.id}"] [data-control="decrement"]`).click();
  expect(await ids()).toEqual(before);
});
