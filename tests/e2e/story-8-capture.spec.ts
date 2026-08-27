import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

import { test } from '@playwright/test';

import { SCREENS, openScreen } from './helpers/screens';

/*
 * The Story 8 capture (004) — the commercial gate.
 *
 * Taken **from the registry** rather than from a list written here, for the
 * reason the Story 6 and 7 captures give: a capture spec that quietly captures
 * nothing produces a comparison written against no evidence, and that failure
 * is invisible in the comparison itself. If a screen is missing from
 * `helpers/screens.ts`, this fails rather than silently skipping it.
 *
 * Compared against `design/reference/oreder.png` (till) and
 * `design/reference/manage.png` (settings) in
 * `specs/004-trial-licensing/comparisons/`.
 *
 * Both binding resolutions, and only those: 1366×768 and 1920×1080
 * (Constitution XI, FR-042). This feature changes no frame, so there is no
 * degradation story to photograph at 1024 the way Story 7 had.
 */

const OUT = 'specs/004-trial-licensing/comparisons/story-8';

/** Every screen this feature adds. Must match the registry entries exactly. */
const CASES = new Set([
  'licence-blocked',
  'licence-activate',
  'licence-warning',
  'settings-licence',
]);

test.describe('story 8 capture', () => {
  for (const screen of SCREENS.filter((s) => CASES.has(s.id))) {
    test(`captures ${screen.id}`, async ({ page }, testInfo) => {
      await openScreen(page, screen);
      /*
       * Scroll the section into view before photographing it.
       *
       * The settings screen is a scrolling two-column form and the licence
       * group lands below the fold on it, so a viewport screenshot showed an
       * empty stretch of the form and nothing of what this feature added. A
       * comparison written against that image would have been a comparison
       * against no evidence — the exact failure this spec's registry sourcing
       * exists to prevent, arriving by a different route.
       *
       * A no-op for the three till screens, which occupy the grid track and are
       * already in view.
       */
      await page.locator(screen.ready).first().scrollIntoViewIfNeeded();
      const path = `${OUT}/${screen.id}-${testInfo.project.name}.png`;
      mkdirSync(dirname(path), { recursive: true });
      await page.screenshot({ path, fullPage: false });
    });
  }

  test('every screen this feature adds is in the registry', () => {
    // The guard that makes the loop above trustworthy. A screen dropped from
    // the registry stops being captured AND stops being covered by the six
    // cross-cutting specs, and both failures are silent without this.
    const registered = new Set(SCREENS.map((s) => s.id));
    const missing = [...CASES].filter((id) => !registered.has(id));
    if (missing.length > 0) {
      throw new Error(`not in tests/e2e/helpers/screens.ts: ${missing.join(', ')}`);
    }
  });
});
