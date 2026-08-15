import { expect, test } from '@playwright/test';

import { categories } from '../../src/fixtures/catalog';
import { openTill } from './helpers/seed';

/*
 * T040 — the category tab band (FR-016, FR-016a, SC-005a).
 *
 * research.md R2 exists because of this test. Eight Arabic tabs must sit in a
 * single fixed-height band at 1366×768 with no wrapping, no horizontal scroll,
 * and no abbreviated label — and the band must be the SAME height at 1920×1080.
 * The full-width rail is what buys the 158px per tab that makes it possible, so
 * if this ever fails, the frame decision is what failed.
 */

test.beforeEach(async ({ page }) => {
  await openTill(page);
  await page.waitForSelector('[data-region="rail"] [data-tab]');
});

test('all eight tabs are present and visible (SC-005a)', async ({ page }) => {
  const tabs = page.locator('[data-region="rail"] [data-tab]');
  await expect(tabs).toHaveCount(8);
  for (let i = 0; i < 8; i += 1) {
    await expect(tabs.nth(i)).toBeVisible();
  }
});

test('every tab is tappable and clears the touch floor (FR-006, FR-016a)', async ({
  page,
}) => {
  const boxes = await page
    .locator('[data-region="rail"] [data-tab]')
    .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()));

  for (const box of boxes) {
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(60);
  }
});

test('the band is a single row — no wrapping (FR-016)', async ({ page }) => {
  const tops = await page
    .locator('[data-region="rail"] [data-tab]')
    .evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));

  // Every tab shares one top edge. A wrapped band would produce two.
  expect(new Set(tops).size).toBe(1);
});

test('the band does not scroll horizontally (FR-016)', async ({ page }) => {
  const rail = page.locator('[data-region="rail"]');
  const overflows = await rail.evaluate(
    (el) => el.scrollWidth > el.clientWidth + 1,
  );
  expect(overflows).toBe(false);
});

test('no tab label is clipped or abbreviated (FR-050, SC-005a)', async ({ page }) => {
  for (const category of categories) {
    const tab = page.locator(`[data-tab="${category.id}"]`);
    // The full name, not a shortened label field — there is no such field.
    await expect(tab.locator('[data-tab-label]')).toHaveText(category.name);

    // Clipping is a property of the TAB, which is the element carrying
    // `overflow: hidden`. Measuring the label's own scroll box instead would
    // fail on a tall Arabic mark — the hamza in `أرز` overflows its line box
    // by a pixel or two — which is not clipping when the band has room for it.
    const fit = await tab.evaluate((el) => {
      const label = el.querySelector('[data-tab-label]')!;
      const t = el.getBoundingClientRect();
      const l = label.getBoundingClientRect();
      return {
        overflowsHorizontally: el.scrollWidth > el.clientWidth + 1,
        labelInside:
          l.left >= t.left - 1 &&
          l.right <= t.right + 1 &&
          l.top >= t.top - 1 &&
          l.bottom <= t.bottom + 1,
      };
    });

    expect(fit.overflowsHorizontally, `"${category.name}" overflows its tab`).toBe(
      false,
    );
    expect(fit.labelInside, `"${category.name}" is clipped in its tab`).toBe(true);
  }
});

test('the rail height is identical at 1366 and 1920 (FR-016a)', async ({ page }) => {
  // Each project reports its own height; the assertion pins the token value, so
  // the two projects agreeing is what proves FR-016a rather than a comparison
  // this single-viewport run could not make.
  const railHeight = await page
    .locator('[data-region="rail"]')
    .evaluate((el) => el.getBoundingClientRect().height);

  const token = await page.evaluate(() =>
    getComputedStyle(document.documentElement)
      .getPropertyValue('--size-rail-block')
      .trim(),
  );

  expect(token).toBe('88px');
  expect(Math.round(railHeight)).toBe(88);
});

test('the rail spans the full viewport width (research.md R2)', async ({ page }) => {
  const { railWidth, viewportWidth } = await page.evaluate(() => ({
    railWidth: document
      .querySelector('[data-region="rail"]')!
      .getBoundingClientRect().width,
    viewportWidth: document.documentElement.clientWidth,
  }));
  expect(Math.round(railWidth)).toBe(Math.round(viewportWidth));
});
