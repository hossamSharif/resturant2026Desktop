import { expect, test } from '@playwright/test';

import { catalogItems, categories } from '../../src/fixtures/catalog';
import { openTill } from './helpers/seed';

/*
 * T075 — capture the till screen at both binding resolutions, for the FR-036 /
 * SC-012 written critique in design-plan.md §7.
 *
 * The screenshots land in the feature's spec directory and are committed, so
 * the critique can be checked against what was actually built rather than
 * against a description of it.
 */

const DIR = 'specs/001-design-system-till-shell';

test('capture the till screen, populated', async ({ page }, testInfo) => {
  await openTill(page);
  await page.waitForSelector('[data-region="rail"] [data-tab]');

  // A realistic order: a few grills, a drink, and enough on the keypad for a
  // positive change due — the state the screen spends its day in.
  const grills = catalogItems.filter((i) => i.categoryId === 'grills').slice(0, 3);
  for (const item of grills) await page.locator(`[data-item="${item.id}"]`).click();
  await page.locator(`[data-item="${grills[0]!.id}"]`).click();

  const drinks = categories.find((c) => c.id === 'hot-drinks')!;
  await page.locator(`[data-tab="${drinks.id}"]`).click();
  await page.locator('[data-region="grid"] [data-item]').first().click();

  await page.locator(`[data-tab="${categories[0]!.id}"]`).click();

  for (const key of ['2', '5', '0', '0', '0']) {
    const k = page.locator(`[data-key="${key}"]`);
    if (await k.count()) await k.click();
  }

  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: `${DIR}/till-${testInfo.project.name}.png`,
    animations: 'disabled',
  });
  expect(true).toBe(true);
});

test('capture the till screen, empty order', async ({ page }, testInfo) => {
  await openTill(page);
  await page.waitForSelector('[data-region="rail"] [data-tab]');
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: `${DIR}/till-empty-${testInfo.project.name}.png`,
    animations: 'disabled',
  });
  expect(true).toBe(true);
});
