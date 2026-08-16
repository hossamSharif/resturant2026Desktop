import { expect, test } from '@playwright/test';

import { defaultSeed, installMockIpc } from './helpers/mockIpc';
import { openKeypad, openTill, seedOrder } from './helpers/seed';

/*
 * T202 — preview is never a required step, and a reprint creates zero
 * financial records (FR-078, FR-079, SC-019, SC-022).
 *
 * Two claims that pull in opposite directions and are both structural:
 *
 *   FR-079  the preview is reachable from order history and NOWHERE in the
 *           payment flow. A confirmation between "take the money" and "print"
 *           is friction SC-013's thirty seconds cannot afford.
 *   SC-022  a reprint reproduces the document and writes no financial row —
 *           which is only possible because `order_items` snapshots every line
 *           and `print_jobs` stores a reference rather than a bitmap.
 */

const ITEM = 'shawaya-dani'; // 3,800

async function sell(page: import('@playwright/test').Page) {
  await seedOrder(page, [ITEM]);
  await openKeypad(page);
  for (const digit of '9999') await page.locator(`[data-key="${digit}"]`).click();
  await page.locator('[data-action="commit-order"]').click();
  await expect(page.locator('[data-line]')).toHaveCount(0);
}

async function openHistory(page: import('@playwright/test').Page) {
  await page.locator('[data-nav="shift"]').click();
  await page.locator('[data-action="open-history"]').click();
  await expect(page.locator('[data-screen="order-history"]')).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await installMockIpc(page, {}, defaultSeed());
  await openTill(page, 'cashier');
});

test('the payment flow shows no preview at any point (FR-079)', async ({ page }) => {
  await seedOrder(page, [ITEM]);
  await expect(page.locator('[data-region="receipt-preview"]')).toHaveCount(0);

  await openKeypad(page);
  for (const digit of '9999') await page.locator(`[data-key="${digit}"]`).click();
  await expect(page.locator('[data-region="receipt-preview"]')).toHaveCount(0);

  await page.locator('[data-action="commit-order"]').click();
  // Committed, and the till went straight back to selling. Nothing appeared
  // between the payment and the next customer.
  await expect(page.locator('[data-line]')).toHaveCount(0);
  await expect(page.locator('[data-region="receipt-preview"]')).toHaveCount(0);
  await expect(page.locator('[data-region="grid"] [data-item]').first()).toBeVisible();
});

test('the preview is reachable from order history (FR-078)', async ({ page }) => {
  await sell(page);
  await openHistory(page);

  await page.locator('[data-action="preview-1"]').click();
  await expect(page.locator('[data-screen="reprint"]')).toBeVisible();
  await expect(page.locator('[data-region="receipt-preview"]')).toBeVisible();
});

test('the preview renders a real canvas at the configured dot width (SC-019, FR-068)', async ({
  page,
}) => {
  await sell(page);
  await openHistory(page);
  await page.locator('[data-action="preview-1"]').click();

  const canvas = page.locator('[data-region="receipt-preview"] canvas');
  await expect(canvas).toBeVisible();

  /*
   * The canvas's own `width` attribute is the DOT width — 576 from the seeded
   * `paper_dot_width` — and the CSS width is whatever fits the slab. That
   * separation is what SC-019 rests on: the preview is the same canvas
   * *scaled*, not a second rendering at a different size.
   */
  const dots = await canvas.evaluate((el) => (el as HTMLCanvasElement).width);
  expect(dots).toBe(576);

  const rendered = (await canvas.boundingBox())!;
  expect(rendered.width).toBeLessThan(dots);
  expect(rendered.height).toBeGreaterThan(0);
});

test('the receipt is drawn — the canvas is not blank (SC-019)', async ({ page }) => {
  await sell(page);
  await openHistory(page);
  await page.locator('[data-action="preview-1"]').click();

  /*
   * The failure this catches is the one §A.4 and §B.4 hit twice: something
   * that is present, positioned and correct in every structural sense, and
   * invisible. A canvas with no ink on it passes every other assertion here.
   */
  const inkFraction = await page
    .locator('[data-region="receipt-preview"] canvas')
    .evaluate((el) => {
      const canvas = el as HTMLCanvasElement;
      const context = canvas.getContext('2d')!;
      const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
      let dark = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i]! < 128) dark += 1;
      }
      return dark / (data.length / 4);
    });

  // Some ink, and nothing like a solid black page — which is what a
  // transparent-is-black threshold bug would produce.
  expect(inkFraction).toBeGreaterThan(0.001);
  expect(inkFraction).toBeLessThan(0.5);
});

test('a reprint creates no new order and no new payment (SC-022)', async ({ page }) => {
  await sell(page);
  await openHistory(page);

  const before = await page.locator('[data-order]').count();

  await page.locator('[data-action="preview-1"]').click();
  await page.locator('[data-action="reprint-receipt"]').click();
  await expect(page.locator('[data-figure="reprint-notice"]')).toContainText('الطابعة');
  await page.locator('[data-action="reprint-kitchen"]').click();
  await page.locator('[data-action="close-reprint"]').click();

  // Same orders, same total. The only row a reprint writes is a print job.
  await expect(page.locator('[data-order]')).toHaveCount(before);
  await expect(page.locator('[data-figure="order-total-1"]')).toContainText('3,800');

  // …and the seed agrees, which is the assertion that would catch a mock
  // quietly appending an order the screen happens not to re-fetch.
  const counts = await page.evaluate(() => {
    const seed = (window as unknown as { __POS_SEED__: { orders: unknown[] } })
      .__POS_SEED__;
    return seed.orders.length;
  });
  expect(counts).toBe(1);
});

test('a voided order can still be previewed and reprinted (FR-063, FR-078)', async ({
  page,
}) => {
  // It is exactly the order somebody asks about, and its receipt says `ملغي`
  // at the top — so reprinting is informative rather than misleading.
  await sell(page);
  await openHistory(page);

  await page.locator('[data-action="void-1"]').click();
  await page.locator('[data-control="void-reason"]').fill('طلب خاطئ');
  await page.locator('[data-action="confirm-void"]').click();
  await page.locator('[data-admin="u-admin"]').click();
  for (const digit of '4271') await page.locator(`[data-key="${digit}"]`).click();
  await page.locator('[data-key="done"]').click();

  await expect(page.locator('[data-order="1"]')).toHaveAttribute('data-voided', 'true');
  await page.locator('[data-action="preview-1"]').click();
  await expect(page.locator('[data-region="receipt-preview"] canvas')).toBeVisible();
});

test('the reprint slab is dismissible and returns to the list', async ({ page }) => {
  await sell(page);
  await openHistory(page);
  await page.locator('[data-action="preview-1"]').click();
  await page.locator('[data-action="close-reprint"]').click();
  await expect(page.locator('[data-order="1"]')).toBeVisible();
});
