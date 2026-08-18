import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

import { expect, test } from '@playwright/test';

import { SCREENS, openScreen } from './helpers/screens';

/*
 * T077 — the Story 5 capture (FR-034, Story 5 scenario 1).
 *
 * Every administrative screen, at BOTH viewport projects, taken from the
 * registry rather than from a list written here — `helpers/screens.ts` is the
 * one enumeration of every screen (FR-033), and a second list is a list that
 * goes stale.
 *
 * Compared against `manage.png`, whose density these screens adopt DIRECTLY
 * (FR-016, Constitution XI-b) — unlike the till, which explicitly does not.
 */

const OUT = 'specs/003-visual-redesign/comparisons/story-5';

const ADMIN = new Set([
  'settings',
  'categories',
  'category-form',
  'items',
  'item-form',
  'users',
  'user-form',
  'reset-pin',
  'bank-accounts',
  'bank-account-form',
  'first-run-name',
  'first-run-admin',
  'sign-in-names',
]);

const CASES = SCREENS.filter((screen) => ADMIN.has(screen.id));

test('every admin screen in this set is actually registered', () => {
  expect(
    [...ADMIN].filter((id) => !SCREENS.some((s) => s.id === id)),
    'an admin screen id in this spec is not in the registry',
  ).toEqual([]);
});

for (const screen of CASES) {
  test(`captures ${screen.id}`, async ({ page }, testInfo) => {
    await openScreen(page, screen);
    await page.locator(screen.ready).first().waitFor();

    const file = `${OUT}/${screen.id}-${testInfo.project.name}.png`;
    mkdirSync(dirname(file), { recursive: true });
    await page.screenshot({ path: file });
  });
}
