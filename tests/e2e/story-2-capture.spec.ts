import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

import { expect, test } from '@playwright/test';

import { defaultSeed, installMockIpc } from './helpers/mockIpc';
import { openTill } from './helpers/seed';

/*
 * T046 — the Story 2 capture (FR-034, SC-008).
 *
 * Captures the item grid at BOTH viewport projects so the written comparison at
 * `specs/003-visual-redesign/comparisons/story-2-comparison.md` is made against
 * an artefact rather than against a memory of one.
 *
 * The grid is captured in the state Story 2 is actually judged in: **two thirds
 * of the items carrying no photograph** (SC-008). That ratio is not incidental.
 * The image-less card is trivially easy to make look acceptable one at a time,
 * beside eleven photographed neighbours; the question SC-008 asks is whether a
 * grid that is MOSTLY image-less still reads as a designed grid rather than as
 * a grid with its pictures missing. So the capture forces the ratio rather than
 * hoping the fixture happens to supply it.
 *
 * These are captures, not assertions. No pixel comparison is run against them,
 * here or anywhere: the redesign changes every pixel by design (FR-031c), and
 * FR-034's mechanism is an itemised WRITTEN comparison classified against
 * `exclusions.md` by a person. What this spec guarantees is only that the
 * person doing that has the right image in front of them.
 */

const OUT = 'specs/003-visual-redesign/comparisons/story-2';

test.describe('Story 2 — the image-less item card', () => {
  test('captures the item grid with two thirds of items image-less', async ({
    page,
  }, testInfo) => {
    const seed = defaultSeed();

    /*
     * Strip the photograph from two of every three items, in the catalogue's
     * own order, so the image-less cards are SCATTERED through the grid rather
     * than collected at the end of it. A block of image-less cards below a
     * block of photographed ones is a much easier picture than the real one —
     * the eye reads it as two sections. Interleaving is the honest case, and it
     * is also what a real menu produces.
     */
    let kept = 0;
    for (const item of seed.items) {
      if (item.imageFilename === null) continue;
      kept += 1;
      if (kept % 3 !== 0) item.imageFilename = null;
    }

    await installMockIpc(page, {}, seed);
    await openTill(page, 'cashier');
    await page.locator('[data-region="grid"] [data-item]').first().waitFor();

    // The grid alone, and then the whole screen it sits in. The card is judged
    // on both: on its own terms, and as a texture at arm's length.
    const file = `${OUT}/grid-${testInfo.project.name}.png`;
    mkdirSync(dirname(file), { recursive: true });
    await page.locator('[data-region="grid"]').screenshot({ path: file });
    await page.screenshot({ path: `${OUT}/screen-${testInfo.project.name}.png` });

    // A capture of an empty grid would be a silently useless artefact, so the
    // one thing this spec does assert is that it captured something.
    expect(await page.locator('[data-item]').count()).toBeGreaterThan(0);
  });

  test('captures a card whose name is far longer than the card', async ({
    page,
  }, testInfo) => {
    /*
     * T042's evidence. The longest name in the catalogue, with no photograph,
     * beside ordinary cards — so the comparison can show that the card's
     * geometry holds rather than assert that it does.
     */
    const seed = defaultSeed();
    for (const item of seed.items) item.imageFilename = null;
    const longest = seed.items.reduce((a, b) => (a.name.length >= b.name.length ? a : b));

    await installMockIpc(page, {}, seed);
    await openTill(page, 'cashier');
    await page.locator(`[data-item="${longest.id}"]`).waitFor();

    const file = `${OUT}/long-name-${testInfo.project.name}.png`;
    mkdirSync(dirname(file), { recursive: true });
    await page.locator('[data-region="grid"]').screenshot({ path: file });
  });
});
