import { expect, test } from '@playwright/test';

import { SCREENS, openScreen } from './helpers/screens';

/*
 * T045 — every till-register item card clears the XI-a card floor (FR-013,
 * SC-005).
 *
 * Constitution XI-a sets a minimum of 90 CSS pixels on an item card's SHORTER
 * side, and the reference's own card is well below that: it is 98px on its
 * shorter side in a design meant for a mouse on a desk, and the till is touched
 * standing up, one-handed, at speed. The reference's density is explicitly not
 * applied here, which means this floor is the thing most likely to be lost the
 * moment someone makes the grid "look more like the reference".
 *
 * ---------------------------------------------------------------------------
 * WHY IT MEASURES THE RENDERED BOX AND NOT THE TOKEN
 * ---------------------------------------------------------------------------
 * Asserting `--register-card-min` is 90px asserts that a string appears in a
 * stylesheet. It would still pass with the grid overriding the track, with the
 * card clipped by an ancestor, with the column count raised past what the
 * width allows, or with the token never referenced at all. Every one of those
 * is a card a thumb cannot hit, and every one of them survives a token check.
 *
 * So this measures the bounding box the browser actually painted, on the real
 * screen, at both viewport projects — because 1366 is the one that constrains
 * the layout and 1920 is where a column count that "fits" was chosen.
 *
 * It walks EVERY card rather than sampling the first: the failure this guards
 * against is a long name or an absent photograph collapsing one card, not the
 * grid being wrong everywhere at once.
 */

const FLOOR = 90;

/*
 * The till-register screens carrying an item grid. Read from the registry
 * rather than listed here — `helpers/screens.ts` is the one enumeration of
 * every screen (FR-033), and a list written here would be a second one that
 * nobody updates.
 */
const GRID_SCREENS = SCREENS.filter((screen) => screen.id === 'till');

test.describe('till item cards clear the XI-a floor', () => {
  for (const screen of GRID_SCREENS) {
    test(`${screen.id} — every card is at least ${FLOOR}px on its shorter side`, async ({
      page,
    }) => {
      await openScreen(page, screen);
      await page.locator(screen.ready).first().waitFor();

      const cards = page.locator('[data-region="grid"] [data-item]');
      const count = await cards.count();
      // A grid with no cards would pass every assertion below by vacuity, which
      // is the one way this spec could go green while measuring nothing.
      expect(count).toBeGreaterThan(0);

      const undersized: string[] = [];
      for (let i = 0; i < count; i++) {
        const card = cards.nth(i);
        const box = await card.boundingBox();
        const id = await card.getAttribute('data-item');
        if (box === null) {
          undersized.push(`${id}: not rendered`);
          continue;
        }
        const shorter = Math.min(box.width, box.height);
        if (shorter < FLOOR) {
          undersized.push(`${id}: ${Math.round(shorter)}px`);
        }
      }

      // Reported as a list, not one at a time: a grid whose cards are all
      // slightly short is one design mistake, and finding it one failing card
      // per run turns a single fix into twenty-nine runs.
      expect(undersized, `cards below the ${FLOOR}px floor`).toEqual([]);
    });
  }
});
