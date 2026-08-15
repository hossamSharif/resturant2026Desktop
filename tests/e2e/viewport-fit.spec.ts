import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

import { catalogItems, categories } from '../../src/fixtures/catalog';
import { closeKeypad, openKeypad, openTill } from './helpers/seed';

/*
 * T069 — the screen fits, exactly, at both binding resolutions (FR-013, SC-005).
 *
 * 1366×768 and 1920×1080 are the two machines this runs on. There is no third,
 * there is no responsive middle ground to fall back to, and a terminal is not a
 * document: a horizontal scrollbar on a till is not a minor layout bug, it is a
 * control the cashier cannot reach.
 *
 * "No clipped element" is asserted against the FIXED regions — the rail, the
 * panel, the footer, the payment area, the keypad, the change window. Content
 * inside the two scroll containers is legitimately below the fold; the frame
 * around it is not allowed to be.
 */

/** The regions the frame reserves. None of these may be cut off, ever. */
const FIXED_REGIONS = [
  'header',
  'rail',
  'nav',
  'grid',
  'panel',
  'panel-title',
  'line-list',
  'panel-footer',
  'payment',
  'change-window',
  // The received field replaced the keypad here when FR-031 was amended on
  // 2026-08-15: the pad is no longer a reserved region, the field that summons
  // it is. The pad's own fit is asserted separately, once it is open.
  'received-slot',
  'method',
];

async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => {
    const doc = document.documentElement;
    return {
      docScroll: doc.scrollWidth - doc.clientWidth,
      bodyScroll: document.body.scrollWidth - document.body.clientWidth,
    };
  });
  expect(overflow.docScroll, 'the document scrolls horizontally').toBeLessThanOrEqual(0);
  expect(overflow.bodyScroll, 'the body scrolls horizontally').toBeLessThanOrEqual(0);
}

async function expectRegionsWhollyVisible(page: Page, state: string) {
  const viewport = page.viewportSize()!;

  for (const region of FIXED_REGIONS) {
    const locator = page.locator(`[data-region="${region}"]`);
    await expect(locator, `[data-region="${region}"] is missing`).toHaveCount(1);

    const box = (await locator.boundingBox())!;
    expect(box, `[data-region="${region}"] has no box in the ${state} state`).not.toBeNull();

    // Half-pixel tolerance: a fractional layout position is not a clipped
    // element, and asserting integer equality would fail on rounding alone.
    const T = 0.5;
    expect(box.x, `${region} is cut off at the inline-start edge (${state})`).toBeGreaterThanOrEqual(-T);
    expect(box.y, `${region} is cut off at the top (${state})`).toBeGreaterThanOrEqual(-T);
    expect(
      box.x + box.width,
      `${region} extends past the viewport width (${state})`,
    ).toBeLessThanOrEqual(viewport.width + T);
    expect(
      box.y + box.height,
      `${region} extends past the viewport height (${state})`,
    ).toBeLessThanOrEqual(viewport.height + T);

    expect(box.width, `${region} collapsed to zero width (${state})`).toBeGreaterThan(0);
    expect(box.height, `${region} collapsed to zero height (${state})`).toBeGreaterThan(0);
  }
}

test.beforeEach(async ({ page }) => {
  await openTill(page);
  await page.waitForSelector('[data-region="rail"] [data-tab]');
});

test('the empty screen fits the viewport', async ({ page }) => {
  await expectNoHorizontalScroll(page);
  await expectRegionsWhollyVisible(page, 'empty');
});

test('every category fits the viewport, including the largest', async ({ page }) => {
  for (const category of categories) {
    await page.locator(`[data-tab="${category.id}"]`).click();
    await expectNoHorizontalScroll(page);
  }
  await expectRegionsWhollyVisible(page, 'largest category');
});

test('an overflowing order does not push anything off the screen', async ({ page }) => {
  // More lines than the list can hold, plus a five-digit total and a five-digit
  // entry: the state where a content-sized track would show itself.
  const grills = catalogItems.filter((i) => i.categoryId === 'grills');
  for (const item of grills) await page.locator(`[data-item="${item.id}"]`).click();

  // The pad is summoned by tapping the received field, per the 2026-08-15
  // FR-031 amendment — it is no longer always mounted. Without this the keys
  // are simply not in the DOM and the test waits out its timeout on `9`.
  await openKeypad(page);
  for (const key of ['9', '9', '9', '9', '9']) {
    await page.locator(`[data-key="${key}"]`).click();
  }

  await expectNoHorizontalScroll(page);
  await expectRegionsWhollyVisible(page, 'overflowing order');
});

test('the longest item name does not widen the panel', async ({ page }) => {
  const longest = [...catalogItems].sort((a, b) => b.name.length - a.name.length)[0]!;
  await page.locator(`[data-tab="${longest.categoryId}"]`).click();
  await page.locator(`[data-item="${longest.id}"]`).click();

  const panel = (await page.locator('[data-region="panel"]').boundingBox())!;
  const token = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--size-panel-inline').trim(),
  );
  // The panel's width comes from the frame token, not from its longest line
  // (FR-014). Asserting against the token rather than a literal is what keeps
  // this test true after a design change to the value.
  expect(`${Math.round(panel.width)}px`).toBe(token);
  await expectNoHorizontalScroll(page);
});

test('the keypad is reachable without scrolling, at the smaller viewport too', async ({
  page,
}) => {
  // FR-031a is specifically about 1366×768, where the vertical budget is tight.
  // The pad is summoned rather than always mounted since the 2026-08-15
  // amendment, so "reachable" now means it fits the viewport once it is open.
  const viewport = page.viewportSize()!;
  await openKeypad(page);
  const keypad = (await page.locator('[data-region="keypad-float"]').boundingBox())!;
  expect(keypad.y + keypad.height).toBeLessThanOrEqual(viewport.height);
  expect(keypad.x).toBeGreaterThanOrEqual(0);
  expect(keypad.x + keypad.width).toBeLessThanOrEqual(viewport.width);
  await closeKeypad(page);

  // And it is where it is because the frame put it there, not because the
  // content above it happened to be short: prove it with the panel scrolled.
  const grills = catalogItems.filter((i) => i.categoryId === 'grills');
  for (const item of grills) await page.locator(`[data-item="${item.id}"]`).click();
  await page.locator('[data-region="line-list"]').evaluate((el) => {
    el.scrollTop = el.scrollHeight;
  });

  await openKeypad(page);
  const after = (await page.locator('[data-region="keypad-float"]').boundingBox())!;
  expect(after.y).toBeCloseTo(keypad.y, 0);
  expect(after.y + after.height).toBeLessThanOrEqual(viewport.height);
});
