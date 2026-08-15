import { expect, test } from '@playwright/test';

import { catalogItems, categories } from '../../src/fixtures/catalog';
import { closeKeypad, openKeypad, openTill } from './helpers/seed';

/*
 * T048 — position stability, MEASURED (FR-015, FR-025, SC-003).
 *
 * The brief's binding constraint: "Controls never move, reflow, or reorder
 * between states. Muscle memory is the primary interaction model."
 *
 * This is asserted by comparing bounding boxes across three states — empty
 * order, one line, and more lines than fit — not by comparing screenshots. A
 * screenshot diff would also catch a colour change; this catches only what the
 * requirement is about, and it says which region moved when it fails.
 *
 * It passes by construction: every one of these regions is a fixed CSS Grid
 * track in TillScreen, so content cannot reach it. If this test ever fails,
 * a track has started being derived from content.
 */

const first = categories[0]!;
const grills = catalogItems.filter((i) => i.categoryId === first.id);

type Box = { x: number; y: number; width: number; height: number };

async function boxesFor(
  page: import('@playwright/test').Page,
  regions: string[],
): Promise<Record<string, Box>> {
  const out: Record<string, Box> = {};
  for (const region of regions) {
    const box = await page.locator(`[data-region="${region}"]`).boundingBox();
    expect(box, `region "${region}" is not on the page`).not.toBeNull();
    out[region] = box!;
  }
  return out;
}

/** Empty, then one line, then many more lines than the list track can show. */
async function acrossThreeStates(
  page: import('@playwright/test').Page,
  regions: string[],
): Promise<Record<string, Box>[]> {
  await openTill(page);
  await page.waitForSelector('[data-region="rail"] [data-tab]');

  const empty = await boxesFor(page, regions);

  await page.locator(`[data-item="${grills[0]!.id}"]`).click();
  await expect(page.locator('[data-line]')).toHaveCount(1);
  const one = await boxesFor(page, regions);

  for (const item of grills.slice(1, 10)) {
    await page.locator(`[data-item="${item.id}"]`).click();
  }
  await expect(page.locator('[data-line]')).toHaveCount(10);
  const many = await boxesFor(page, regions);

  return [empty, one, many];
}

test('the panel footer and payment area do not move between states (SC-003)', async ({
  page,
}) => {
  const regions = ['rail', 'panel', 'panel-footer', 'payment'];
  const [empty, one, many] = await acrossThreeStates(page, regions);

  for (const region of regions) {
    expect(one![region], `"${region}" moved between empty and one line`).toEqual(
      empty![region],
    );
    expect(
      many![region],
      `"${region}" moved between one line and an overflowing list`,
    ).toEqual(empty![region]);
  }
});

test('the amount-received field does not move between states (SC-003)', async ({
  page,
}) => {
  // The field replaced the keypad as the fixed thing in the payment area when
  // FR-031 was amended on 2026-08-15. It holds --size-received-block whether
  // the pad is open or shut, which is the amended requirement's own wording.
  const [empty, one, many] = await acrossThreeStates(page, ['received-slot']);

  expect(
    one!['received-slot'],
    'the received field moved between empty and one line',
  ).toEqual(empty!['received-slot']);
  expect(
    many!['received-slot'],
    'the received field moved between one line and an overflowing list',
  ).toEqual(empty!['received-slot']);
});

test('opening the keypad moves nothing at all (FR-031b, SC-017)', async ({ page }) => {
  await openTill(page);
  await page.waitForSelector('[data-region="rail"] [data-tab]');

  const REGIONS = [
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
    'received-slot',
    'method',
  ];

  await page.locator(`[data-item="${grills[0]!.id}"]`).click();
  const closed = await boxesFor(page, REGIONS);

  await openKeypad(page);
  const open = await boxesFor(page, REGIONS);
  expect(open, 'a region moved when the keypad opened').toEqual(closed);

  await closeKeypad(page);
  const reclosed = await boxesFor(page, REGIONS);
  expect(reclosed, 'a region moved when the keypad closed').toEqual(closed);
});

test('the keypad opens at the same place in every state (design-plan §4a)', async ({
  page,
}) => {
  await openTill(page);
  await page.waitForSelector('[data-region="rail"] [data-tab]');

  const padBox = async () => {
    await openKeypad(page);
    const box = (await page.locator('[data-region="keypad-float"]').boundingBox())!;
    await closeKeypad(page);
    return box;
  };

  // Fixed position is the rule that keeps the pad a mechanism rather than a
  // second signature element: a pad that appears somewhere slightly different
  // each time is worse than no pad, because muscle memory is the primary
  // interaction model.
  const empty = await padBox();

  await page.locator(`[data-item="${grills[0]!.id}"]`).click();
  expect(await padBox(), 'the pad moved once an order existed').toEqual(empty);

  for (const item of grills.slice(1, 10)) {
    await page.locator(`[data-item="${item.id}"]`).click();
  }
  expect(await padBox(), 'the pad moved with an overflowing list').toEqual(empty);
});

test('every individual keypad key holds its position (SC-003)', async ({ page }) => {
  await openTill(page);
  await page.waitForSelector('[data-region="rail"] [data-tab]');
  await openKeypad(page);

  const keyBoxes = async () =>
    page
      .locator('[data-key]')
      .evaluateAll((els) =>
        els.map((e) => {
          const r = e.getBoundingClientRect();
          return `${e.getAttribute('data-key')}:${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.width)},${Math.round(r.height)}`;
        }),
      );

  const before = await keyBoxes();
  expect(before.length).toBe(12);

  for (const item of grills.slice(0, 10)) {
    await page.locator(`[data-item="${item.id}"]`).click();
  }
  await openKeypad(page);
  expect(await keyBoxes()).toEqual(before);
});

test('the order panel width never changes with content (FR-014)', async ({ page }) => {
  const [empty, one, many] = await acrossThreeStates(page, ['panel']);
  expect(one!.panel!.width).toBe(empty!.panel!.width);
  expect(many!.panel!.width).toBe(empty!.panel!.width);
});
