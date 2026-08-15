import { expect, test } from '@playwright/test';

import { catalogItems } from '../../src/fixtures/catalog';
import { figure, openTill, poundsFrom, seedOrder } from './helpers/seed';

/*
 * The three footer figures must reconcile in every state (FR-026).
 *
 * Added after end-to-end testing found the empty order reading
 * `المجموع 0 · الخصم 200 · الإجمالي 0` — three figures that contradict each
 * other on the screen a cashier looks at most often. The total was floored at
 * zero while the footer showed the whole fixture discount, so the arithmetic
 * the cashier can do in their head did not come out.
 *
 * The fix is `appliedDiscountMinor`: the order only ever absorbs as much
 * discount as it has subtotal. This spec pins the property rather than the
 * fixture value, so it survives the discount becoming real in a later feature.
 */

const cheapest = [...catalogItems].sort((a, b) => a.priceMinor - b.priceMinor)[0]!;

test.beforeEach(async ({ page }) => {
  await openTill(page);
  await page.waitForSelector('[data-region="rail"] [data-tab]');
});

async function footer(page: import('@playwright/test').Page) {
  return {
    subtotal: poundsFrom(await figure(page, 'subtotal')),
    discount: poundsFrom(await figure(page, 'discount')),
    total: poundsFrom(await figure(page, 'total')),
  };
}

test('the empty order shows three figures that agree (FR-025, FR-026)', async ({
  page,
}) => {
  const { subtotal, discount, total } = await footer(page);
  expect(subtotal).toBe(0);
  expect(discount).toBe(0);
  expect(total).toBe(0);
});

test('subtotal minus discount equals total, on a populated order', async ({
  page,
}) => {
  await seedOrder(page, [cheapest.id]);
  const { subtotal, discount, total } = await footer(page);
  // T016 — no `/ 100`: one minor unit is one whole pound (FR-093a).
  expect(subtotal).toBe(cheapest.priceMinor);
  expect(subtotal - discount).toBe(total);
});

test('the figures keep reconciling across a sequence of edits', async ({ page }) => {
  const grills = catalogItems.filter((i) => i.categoryId === 'grills').slice(0, 4);

  for (const item of grills) {
    await seedOrder(page, [item.id]);
    const { subtotal, discount, total } = await footer(page);
    expect(subtotal - discount, `after adding ${item.id}`).toBe(total);
    expect(discount, 'discount exceeded the subtotal').toBeLessThanOrEqual(subtotal);
    expect(total, 'total went negative').toBeGreaterThanOrEqual(0);
  }

  // And back down to empty, where they must still agree.
  const less = page.locator('[data-line]').first().getByRole('button', { name: 'أقل' });
  for (let i = 0; i < grills.length; i++) {
    if (await less.isVisible()) await less.click();
  }
  const end = await footer(page);
  expect(end.subtotal - end.discount).toBe(end.total);
});

test('the discount row keeps its place when the order empties (FR-015, FR-026)', async ({
  page,
}) => {
  const footer = async () =>
    (await page.locator('[data-region="panel-footer"]').boundingBox())!;
  const figureBox = async () =>
    (await page.locator('[data-figure="discount"]').boundingBox())!;

  const emptyFooter = await footer();
  const emptyFigure = await figureBox();

  await seedOrder(page, [cheapest.id]);

  // The footer track is token-sized, so it is stable to the pixel.
  expect(await footer()).toEqual(emptyFooter);

  // The figure itself sits in a baseline-aligned row, where swapping `0 ج.س`
  // for `300 ج.س` shifts the baseline by a fraction of a pixel. FR-015 is about
  // controls moving, not about text metrics, so this is a sub-pixel bound
  // rather than an equality — an actual reflow moves the row by whole pixels.
  const populatedFigure = await figureBox();
  expect(Math.abs(populatedFigure.y - emptyFigure.y)).toBeLessThan(1);
  expect(Math.abs(populatedFigure.height - emptyFigure.height)).toBeLessThan(1);
  await expect(page.locator('[data-figure="discount"]')).toBeVisible();
});
