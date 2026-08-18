import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

import { expect, test } from '@playwright/test';

import { SCREENS, openScreen } from './helpers/screens';

/*
 * T067 — the Story 4 capture (FR-034).
 *
 * Every service interruption, at BOTH viewport projects.
 *
 * The screens are taken from the registry rather than listed here. That is the
 * same rule the six cross-cutting specs follow and it exists for the same
 * reason: `helpers/screens.ts` is the one enumeration of every screen (FR-033),
 * and a list written into this file would be a second one that the next screen
 * is not added to. Story 4's claim is that EVERY service surface shares one
 * treatment, so a capture set that quietly missed one would be evidence for a
 * claim it had not actually checked.
 *
 * These have no reference region of their own — `oreder.png` shows no
 * interruption — so per the spec's assumptions they are compared against the
 * golden screen plus the nearest reference region, which is what the written
 * comparison does.
 */

const OUT = 'specs/003-visual-redesign/comparisons/story-4';

/*
 * The interruptions and service surfaces Story 4 restyled. Filtered FROM the
 * registry by id, so a screen that leaves the registry leaves this set with it
 * rather than becoming a stale selector.
 */
const SERVICE = new Set([
  'cash-payment',
  'bank-payment',
  'commit-refused',
  'void-order',
  'discount',
  'admin-auth',
  'shift-open',
  'shift-close-count',
  'shift-close-handover',
  'shift-actions',
  'payout',
  'sign-in-pin',
  'settings-keypad',
]);

const CASES = SCREENS.filter((screen) => SERVICE.has(screen.id));

test('every service screen in this set is actually registered', () => {
  // A typo in the set above would silently capture nothing and prove nothing.
  expect(
    [...SERVICE].filter((id) => !SCREENS.some((s) => s.id === id)),
    'a service screen id in this spec is not in the registry',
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
