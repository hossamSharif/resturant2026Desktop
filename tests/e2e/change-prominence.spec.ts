import { expect, test } from '@playwright/test';

import { catalogItems, categories } from '../../src/fixtures/catalog';
import { openKeypad, openTill } from './helpers/seed';

/*
 * T056 — the change due is strictly the largest text in the payment area
 * (FR-028, SC-004).
 *
 * The brief: "Change due is the loudest element on the payment screen." That
 * is asserted here by reading the COMPUTED font size of every text element
 * inside the payment area, in every state, rather than by trusting the token
 * scale's ordering. A CSS mistake — an inherited size, a specificity collision,
 * a clamp — would break this silently, and it is the one thing on the screen
 * that must never be misread.
 */

const grills = catalogItems.filter((i) => i.categoryId === categories[0]!.id);

/** Every element inside the payment area that actually renders text. */
async function fontSizes(page: import('@playwright/test').Page) {
  return page.evaluate(() => {
    const area = document.querySelector('[data-region="payment"]')!;
    const out: { text: string; size: number; isChange: boolean }[] = [];

    for (const el of Array.from(area.querySelectorAll('*'))) {
      // Only leaf-ish elements with their own text, so a wrapper does not
      // report a size it never paints.
      const own = Array.from(el.childNodes).some(
        (n) => n.nodeType === Node.TEXT_NODE && (n.textContent ?? '').trim() !== '',
      );
      if (!own) continue;

      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;

      out.push({
        text: (el.textContent ?? '').trim().slice(0, 24),
        size: parseFloat(getComputedStyle(el).fontSize),
        isChange: el.closest('[data-figure="change"]') !== null,
      });
    }
    return out;
  });
}

async function assertChangeIsLargest(page: import('@playwright/test').Page) {
  const all = await fontSizes(page);

  const change = all.filter((e) => e.isChange);
  const others = all.filter((e) => !e.isChange);

  expect(change.length, 'no change-due text found in the payment area').toBeGreaterThan(0);
  expect(others.length, 'no other text found to compare against').toBeGreaterThan(0);

  const changeSize = Math.max(...change.map((e) => e.size));
  const loudestOther = others.reduce((a, b) => (b.size > a.size ? b : a));

  expect(
    changeSize,
    `change due (${changeSize}px) is not larger than "${loudestOther.text}" (${loudestOther.size}px)`,
  ).toBeGreaterThan(loudestOther.size);
}

test.beforeEach(async ({ page }) => {
  await openTill(page);
  await page.waitForSelector('[data-region="rail"] [data-tab]');
});

test('change due is the largest text in the payment area — zero state', async ({
  page,
}) => {
  await assertChangeIsLargest(page);
});

test('change due is the largest text in the payment area — positive change', async ({
  page,
}) => {
  await page.locator(`[data-item="${grills[0]!.id}"]`).click();
  await openKeypad(page);
  for (const key of ['9', '9', '9', '9', '9']) {
    await page.locator(`[data-key="${key}"]`).click();
  }
  await expect(page.locator('[data-region="change-window"]')).toHaveAttribute(
    'data-underpaid',
    'false',
  );
  await assertChangeIsLargest(page);
});

test('change due is the largest text in the payment area — underpayment', async ({
  page,
}) => {
  const dear = [...grills].sort((a, b) => b.priceMinor - a.priceMinor)[0]!;
  await page.locator(`[data-item="${dear.id}"]`).click();
  await openKeypad(page);
  await page.locator('[data-key="1"]').click();
  await expect(page.locator('[data-region="change-window"]')).toHaveAttribute(
    'data-underpaid',
    'true',
  );
  await assertChangeIsLargest(page);
});

test('change due is the largest text in the payment area — overflowing order', async ({
  page,
}) => {
  for (const item of grills.slice(0, 12)) {
    await page.locator(`[data-item="${item.id}"]`).click();
  }
  await assertChangeIsLargest(page);
});

test('change due is larger than the order total, the loudest figure elsewhere', async ({
  page,
}) => {
  await page.locator(`[data-item="${grills[0]!.id}"]`).click();

  const sizeOf = (selector: string) =>
    page
      .locator(selector)
      .evaluate((el) => parseFloat(getComputedStyle(el).fontSize));

  expect(await sizeOf('[data-figure="change"]')).toBeGreaterThan(
    await sizeOf('[data-figure="total"]'),
  );
});

test('the change figure matches its token, so the scale is the single source', async ({
  page,
}) => {
  const token = await page.evaluate(() =>
    getComputedStyle(document.documentElement)
      .getPropertyValue('--text-change')
      .trim(),
  );
  const rendered = await page
    .locator('[data-figure="change"]')
    .evaluate((el) => getComputedStyle(el).fontSize);
  expect(rendered).toBe(token);
});
