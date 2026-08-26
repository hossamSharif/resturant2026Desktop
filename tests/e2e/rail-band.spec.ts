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

  /*
   * Read from the register's own token rather than written as 60 here.
   *
   * Ruling C brought the till register down to the reference's density, so a
   * chip is now 56 tall where it was 88 — and a test carrying the old figure
   * as a literal fails on a band that is behaving exactly as intended, while a
   * test reading the token tightens automatically if the floor is ever raised
   * again. That is the difference between asserting the requirement and
   * asserting last month's value.
   */
  const floor = await page.evaluate(() =>
    parseFloat(
      getComputedStyle(document.querySelector('[data-register]')!).getPropertyValue(
        '--register-button-block',
      ),
    ),
  );

  for (const box of boxes) {
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(floor);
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

  // The figure is Ruling C's, not feature 001's. What FR-016a actually asks —
  // that the band is the same height on both terminals — is unchanged, and is
  // still what the two projects agreeing proves.
  expect(token).toBe('68px');
  expect(Math.round(railHeight)).toBe(68);
});

test('the rail spans the content columns, not the panel (Ruling C)', async ({
  page,
}) => {
  /*
   * WHAT THIS ASSERTS CHANGED, AND WHY (FR-032, SC-010: updated, never deleted).
   *
   * It used to require the band to span the full viewport width, on
   * research.md R2's measurement that eight tiles inside the content column
   * come out too narrow and force abbreviated labels. That measurement was
   * taken at Constitution XI-a's density. Ruling C applies the reference's
   * density instead, at which the tiles fit — and the band scrolls when they
   * do not, which R2 had no answer for.
   *
   * The reference does not span its menu tabs across its order panel, and the
   * full-width band was costing the panel the top of its own column: the panel
   * started below the band, so the line list — the one track in it that flexes
   * — was barely two rows tall.
   *
   * So what is asserted now is the arrangement that replaced it: the band ends
   * where the order panel begins, and the panel occupies the rest.
   */
  const { railStart, railEnd, panelStart, panelEnd, viewportWidth } = await page.evaluate(
    () => {
      const rail = document.querySelector('[data-region="rail"]')!.getBoundingClientRect();
      const panel = document
        .querySelector('[data-region="panel"]')!
        .getBoundingClientRect();
      return {
        railStart: rail.left,
        railEnd: rail.right,
        panelStart: panel.left,
        panelEnd: panel.right,
        viewportWidth: document.documentElement.clientWidth,
      };
    },
  );

  // RTL: the panel is pinned to the inline-end edge, which is the LEFT of the
  // screen, and the band fills everything from the panel's edge to the right.
  expect(Math.round(panelStart)).toBe(0);
  expect(Math.round(railStart)).toBe(Math.round(panelEnd));
  expect(Math.round(railEnd)).toBe(Math.round(viewportWidth));

  // Together they still account for the whole width — the band did not shrink,
  // it handed its inline-end portion to the panel.
  expect(Math.round(railEnd - railStart) + Math.round(panelEnd - panelStart)).toBe(
    Math.round(viewportWidth),
  );
});

test('the order panel runs from the header to the bottom (Ruling C)', async ({ page }) => {
  /*
   * The structural half of the same change, and the half the cashier actually
   * feels: the panel gains the band's row, so the line list gains its height.
   * Without this the rescale alone would still have shown an order of four
   * items one and a half rows at a time.
   */
  const { panelTop, panelBottom, headerBottom, viewportHeight } = await page.evaluate(
    () => {
      const panel = document
        .querySelector('[data-region="panel"]')!
        .getBoundingClientRect();
      const header = document
        .querySelector('[data-region="header"], header')!
        .getBoundingClientRect();
      return {
        panelTop: panel.top,
        panelBottom: panel.bottom,
        headerBottom: header.bottom,
        viewportHeight: document.documentElement.clientHeight,
      };
    },
  );

  expect(Math.round(panelTop)).toBe(Math.round(headerBottom));
  expect(Math.round(panelBottom)).toBe(Math.round(viewportHeight));
});
