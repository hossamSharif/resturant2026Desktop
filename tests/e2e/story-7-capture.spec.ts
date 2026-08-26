import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

import { expect, test } from '@playwright/test';

import { catalogItems } from '../../src/fixtures/catalog';
import { SCREENS, openScreen } from './helpers/screens';

/*
 * The Story 7 capture (FR-034) — the order screen's enhancement.
 *
 * Taken **from the registry** rather than from a list of routes written here,
 * for the reason the Story 6 capture gives: a capture spec that quietly
 * captures nothing produces a comparison written against no evidence, and that
 * failure is invisible in the comparison itself.
 *
 * Compared against `design/reference/oreder.png`.
 *
 * ---------------------------------------------------------------------------
 * THREE VIEWPORTS, NOT TWO
 * ---------------------------------------------------------------------------
 * 1366 and 1920 remain the binding resolutions (FR-021, Constitution XI), and
 * the comparison against the reference is made at those. 1024 is captured
 * beside them because the responsive frame is the point of this story and a
 * width nobody photographed is a width nobody compared — but it is evidence
 * about DEGRADATION, not a third target the reference can be held to.
 *
 * ---------------------------------------------------------------------------
 * THE POPULATED ORDER IS THE ONE THAT MATTERS
 * ---------------------------------------------------------------------------
 * An empty till shows none of what changed: no order line, so no glyph
 * stepper, no delete control, no line total in its new position. So the till is
 * captured twice — at rest, and with a real order on it built by tapping real
 * cards, which is also the only state in which the panel's width budget can be
 * judged at all.
 */

const OUT = 'specs/003-visual-redesign/comparisons/story-7';

/** The registered screens this story changed, or that its frame changes move. */
const CASES = new Set([
  'till',
  'cash-payment',
  'items',
  'item-form',
  'order-history',
  /*
   * The two sign-in steps, captured because Ruling E rebuilt them and because
   * they are where the branded ground is actually visible — every other screen
   * is a frame packed edge to edge with opaque regions, and shows the drawing
   * only in its gutters.
   */
  'sign-in-names',
  'sign-in-pin',
]);

const SUBJECTS = SCREENS.filter((screen) => CASES.has(screen.id));

test('every screen in this set is actually registered', () => {
  expect(
    [...CASES].filter((id) => !SCREENS.some((s) => s.id === id)),
    'a screen id in this spec is not in the registry',
  ).toEqual([]);
});

for (const screen of SUBJECTS) {
  test(`captures ${screen.id}`, async ({ page }, testInfo) => {
    await openScreen(page, screen);
    await page.locator(screen.ready).first().waitFor();

    const file = `${OUT}/${screen.id}-${testInfo.project.name}.png`;
    mkdirSync(dirname(file), { recursive: true });
    await page.screenshot({ path: file });
  });
}

test('captures the till with an order on it', async ({ page }, testInfo) => {
  await openScreen(page, SCREENS.find((s) => s.id === 'till')!);
  await page.waitForSelector('[data-region="grid"] [data-item]');

  // Four lines, one of them multiple, so the capture shows a quantity above
  // one, the line total beside the unit price, and the panel's list scrolling.
  const grills = catalogItems.filter((i) => i.categoryId === 'grills').slice(0, 4);
  for (const item of grills) {
    await page.locator(`[data-item="${item.id}"]`).click();
  }
  const first = grills[0]!;
  for (let i = 0; i < 2; i++) {
    await page.locator(`[data-line="${first.id}"] [data-control="increment"]`).click();
  }
  await expect(page.locator('[data-line]')).toHaveCount(4);

  // The confirm flash is 140ms and would otherwise be caught mid-animation,
  // which is a difference from the reference that is not a difference.
  await page.waitForTimeout(300);

  const file = `${OUT}/till-order-${testInfo.project.name}.png`;
  mkdirSync(dirname(file), { recursive: true });
  await page.screenshot({ path: file });
});

test('captures the category band scrolled off its start', async ({ page }, testInfo) => {
  await openScreen(page, SCREENS.find((s) => s.id === 'till')!);
  await page.waitForSelector('[data-region="grid"] [data-item]');

  // Only meaningful where the band actually overflows — at 1366 and 1920 the
  // eight fixture categories fit and there is no scrolled state to photograph.
  const track = page.locator('[data-region="category-track"]');
  const overflows = await track.evaluate((el) => el.scrollWidth - el.clientWidth > 1);
  test.skip(!overflows, 'the band does not overflow at this viewport');

  await page.locator('[data-control="scroll-categories-end"]').click();
  await page.waitForTimeout(400);

  const file = `${OUT}/band-scrolled-${testInfo.project.name}.png`;
  mkdirSync(dirname(file), { recursive: true });
  await page.screenshot({ path: file });
});
