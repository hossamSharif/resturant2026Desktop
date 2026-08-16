import { expect, test } from '@playwright/test';

import { defaultSeed, installMockIpc } from './helpers/mockIpc';
import { openKeypad, openTill, seedOrder } from './helpers/seed';

/*
 * T174 — changing a menu price changes ZERO figures on a committed order
 * (FR-062, SC-015, Constitution Principle IV).
 *
 * This is the property the whole shape of `order_items` exists to guarantee.
 * The three snapshot columns — `name_at_sale`, `unit_price_at_sale_minor`,
 * `category_name_at_sale` — are copied onto the line when the item is tapped,
 * and **no financial reader ever joins back to `items`**. The commit takes
 * them from the caller for the same reason: the price cannot shift between
 * building the order and settling it.
 *
 * The spec drives it the way it actually happens in the restaurant: sell
 * something, then have the administrator put the price up, then look at what
 * was sold.
 */

const ITEM = 'shawaya-dani'; // 3,800 in the fixture catalogue

test.beforeEach(async ({ page }) => {
  await installMockIpc(page, {}, defaultSeed());
  await openTill(page, 'admin');
});

async function sell(page: import('@playwright/test').Page) {
  await seedOrder(page, [ITEM]);
  await openKeypad(page);
  for (const digit of '9999') await page.locator(`[data-key="${digit}"]`).click();
  await page.locator('[data-action="commit-order"]').click();
  await expect(page.locator('[data-line]')).toHaveCount(0);
}

/** Raise the item's price through the real administrative screen. */
async function raisePrice(page: import('@playwright/test').Page, to: string) {
  await page.locator('[data-nav="menu"]').click();
  await page.locator('[data-tab-admin="items"]').click();
  await page.locator(`[data-control="open-${ITEM}"]`).click();
  await page.locator('[data-control="item-price"]').click();
  // Clear whatever is there, then key the new price on the money pad.
  for (let i = 0; i < 8; i += 1) await page.locator('[data-key="back"]').click();
  for (const digit of to) await page.locator(`[data-key="${digit}"]`).click();
  await page.locator('[data-action="save-item"]').click();
}

test('a committed order keeps its price after the menu changes (FR-062, SC-015)', async ({
  page,
}) => {
  await sell(page);
  await raisePrice(page, '9500');

  await page.locator('[data-nav="order"]').click();
  await page.locator('[data-nav="shift"]').click();
  await page.locator('[data-action="open-history"]').click();

  // The order still reads what it was sold for, not what the item costs now.
  await expect(page.locator('[data-figure="order-total-1"]')).toContainText('3,800');
  await expect(page.locator('[data-figure="order-total-1"]')).not.toContainText('9,500');
});

test('the till shows the NEW price for the next sale', async ({ page }) => {
  // The other half of the same property, and the reason it is not simply
  // "prices never change": the menu is live, the record is frozen.
  await sell(page);
  await raisePrice(page, '9500');

  await page.locator('[data-nav="order"]').click();
  await seedOrder(page, [ITEM]);
  await expect(page.locator('[data-figure="subtotal"]')).toContainText('9,500');
});

test('an order built before a price change settles at the price on screen (FR-060)', async ({
  page,
}) => {
  /*
   * The narrow window Principle IV closes: the line is snapshotted at ADD
   * time, so even a price change between building and settling cannot move
   * what the customer was quoted.
   *
   * The order is built first, the price is raised in another screen, and the
   * order — still in the panel — commits at the original figure.
   */
  await seedOrder(page, [ITEM]);
  await expect(page.locator('[data-figure="subtotal"]')).toContainText('3,800');

  await raisePrice(page, '9500');
  await page.locator('[data-nav="order"]').click();

  // Still 3,800: the panel holds a snapshot, not a reference.
  await expect(page.locator('[data-figure="subtotal"]')).toContainText('3,800');

  await openKeypad(page);
  for (const digit of '9999') await page.locator(`[data-key="${digit}"]`).click();
  await page.locator('[data-action="commit-order"]').click();

  await page.locator('[data-nav="shift"]').click();
  await page.locator('[data-action="open-history"]').click();
  await expect(page.locator('[data-figure="order-total-1"]')).toContainText('3,800');
});
