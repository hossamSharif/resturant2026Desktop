import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

import { expect, test } from '@playwright/test';

import { defaultSeed, installMockIpc } from './helpers/mockIpc';
import { openTill, seedOrder } from './helpers/seed';

/*
 * T054 — the Story 3 capture (FR-034, SC-001).
 *
 * The golden screen, at BOTH viewport projects, in the two states it is judged
 * in: empty, and carrying an order. `oreder.png` shows a populated order panel,
 * so a capture of an empty till would leave the panel — a third of the screen —
 * with nothing to compare against.
 *
 * Captures, not assertions. FR-034's mechanism is a written itemised comparison
 * classified against `exclusions.md` by a person; this only guarantees that the
 * person has the right image in front of them (FR-031c).
 */

const OUT = 'specs/003-visual-redesign/comparisons/story-3';

async function shoot(page: import('@playwright/test').Page, name: string) {
  const file = `${OUT}/${name}.png`;
  mkdirSync(dirname(file), { recursive: true });
  await page.screenshot({ path: file });
}

test.describe('Story 3 — the till screen', () => {
  test('captures the golden screen, empty', async ({ page }, testInfo) => {
    await installMockIpc(page, {}, defaultSeed());
    await openTill(page, 'cashier');
    await page.locator('[data-region="grid"] [data-item]').first().waitFor();
    await shoot(page, `empty-${testInfo.project.name}`);
  });

  test('captures the golden screen carrying an order', async ({ page }, testInfo) => {
    await installMockIpc(page, {}, defaultSeed());
    await openTill(page, 'cashier');
    /*
     * Several lines across several categories, because the order panel's line
     * rows carry the category colour and a single-category order would not show
     * whether that still reads once the panel is full.
     */
    await seedOrder(page, [
      'shawaya-dani',
      'shai-naanaa',
      'sand-falafel',
      'shish-tawook',
    ]);
    await page.locator('[data-region="panel"] [data-line]').first().waitFor();
    await shoot(page, `order-${testInfo.project.name}`);

    // A capture of an empty panel would be a silently useless artefact.
    expect(await page.locator('[data-region="panel"] [data-line]').count()).toBeGreaterThan(0);
  });
});
