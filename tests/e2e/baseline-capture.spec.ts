import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import { installMockIpc } from './helpers/mockIpc';
import { openTill } from './helpers/seed';
import { SCREENS, openScreen } from './helpers/screens';
import {
  FIXTURE_FIGURES,
  FIXTURE_SHIFT,
  closeFixtureShift,
  seedAllVoided,
  seedDay,
} from '../fixtures/seedDay';
import type { MockSeed } from './helpers/mockIpc';

/*
 * T002, T003 — the pre-redesign baseline (FR-031a, FR-031b, FR-031c).
 *
 * This spec runs ONCE, on the pre-redesign build, and its output is committed.
 * After the first token of feature 003 lands it is unrecoverable: the thing it
 * records is what the application looked like and what the reports answered
 * BEFORE the redesign, and a redesigned build cannot produce it.
 *
 * Two outputs, and they are read in two completely different ways:
 *
 *   1. `baseline/report-figures.json` — every figure the three reports produce,
 *      over three periods. This is asserted for EXACT equality after the
 *      redesign (SC-009). The redesign is visual; a figure that moves is a
 *      defect, not a design decision. It is never regenerated from a
 *      redesigned build.
 *
 *   2. `baseline/screenshots/` — every registered screen at both viewport
 *      projects. These are HUMAN REFERENCE ONLY. No automated pixel comparison
 *      is ever run against them, now or later (FR-031c). The redesign changes
 *      every pixel by design, so a pixel diff against these would fail on
 *      success and tell nobody anything. They exist so a person can answer
 *      "what did this screen used to be?" while writing an FR-034 comparison.
 *
 * Feature 002's existing seeded fixture day is used as-is. No new seed data is
 * introduced (FR-031b): a baseline captured against a fixture invented for the
 * baseline would prove the fixture, not the application.
 */

const BASELINE = 'specs/003-visual-redesign/baseline';

/*
 * ---------------------------------------------------------------------------
 * THIS SPEC DOES NOT RUN AS PART OF THE SUITE, AND THAT IS THE POINT.
 *
 * It writes files. Every other spec in this directory reads. On the day the
 * baseline was captured that was exactly right, and from the day after it is a
 * loaded gun: `pnpm test:e2e` runs every spec in `tests/e2e/`, so any routine
 * full-suite run would re-capture `report-figures.json` and every screenshot
 * from whatever the build happens to be NOW — quietly replacing the record of
 * what the application looked like before the redesign with a record of what it
 * looks like after.
 *
 * That is not a hypothetical. It happened once during this feature's own
 * implementation, on the first full-suite run after the token surface landed,
 * and it was caught by `git status` rather than by a failing test — which is
 * precisely the kind of catch nobody should be relying on.
 *
 * The quickstart already says the JSON is "never regenerated from the
 * redesigned build". This is that sentence made mechanical: without
 * `CAPTURE_BASELINE=1` the file skips entirely, so re-capturing is something
 * somebody has to decide to do.
 *
 * The tests are SKIPPED, not deleted and not removed from the suite (FR-032,
 * SC-010) — they still compile, still typecheck, and still run on demand:
 *
 *   CAPTURE_BASELINE=1 pnpm test:e2e tests/e2e/baseline-capture.spec.ts
 *
 * If the baseline ever needs re-taking, it is re-taken from a checkout of the
 * pre-redesign commit. Re-running it on today's build produces a file that
 * looks exactly like a baseline and is not one.
 * ---------------------------------------------------------------------------
 */
const CAPTURING = process.env.CAPTURE_BASELINE === '1';

test.skip(
  !CAPTURING,
  'the baseline is captured once, on the pre-redesign build, and committed. ' +
    'Set CAPTURE_BASELINE=1 to re-capture deliberately (FR-031a–c).',
);

/* ===========================================================================
 * 1. The report figures (FR-031a, FR-031b)
 * ======================================================================== */

/** Every `[data-figure]` on the current screen, by name, text normalised. */
async function figuresOnScreen(page: Page): Promise<Record<string, string>> {
  const pairs = await page.locator('[data-figure]').evaluateAll((nodes) =>
    nodes.map(
      (node): [string, string] => [
        node.getAttribute('data-figure') ?? '',
        (node as HTMLElement).innerText.replace(/\s+/g, ' ').trim(),
      ],
    ),
  );
  // Sorted, so the JSON is stable against DOM ordering that the redesign is
  // allowed to change. Equality after the redesign is about the figures, not
  // about the order they were painted in.
  return Object.fromEntries([...pairs].sort(([a], [b]) => a.localeCompare(b)));
}

/** An administrator on the reports destination, on the given tab. */
async function openReports(page: Page, seed: MockSeed, tab: string): Promise<void> {
  await installMockIpc(page, {}, seed);
  await openTill(page, 'admin');
  await page.locator('[data-nav="reports"]').click();
  await page.locator(`[data-tab-admin="${tab}"]`).click();
}

/** The fixture day with its trading removed — the empty shift, not a new one. */
function emptyShiftSeed(): MockSeed {
  const seed = seedDay();
  seed.orders = [];
  seed.payouts = [];
  return seed;
}

/** Open a closed fixture shift's report from the picker. */
async function openShiftReport(page: Page, seed: MockSeed): Promise<void> {
  await openReports(page, seed, 'shifts');
  await page.locator(`[data-shift="${FIXTURE_SHIFT}"]`).click();
  await page.locator('[data-group="voids"]').waitFor({ state: 'visible' });
}

test('capture the pre-redesign report figures — FR-031a, FR-031b', async ({
  page,
}, testInfo) => {
  // A figure is a figure at any viewport. Capturing at both projects would
  // write the same file twice from two workers racing on one path.
  test.skip(testInfo.project.name !== '1366', 'figures do not vary by viewport');

  const captured: Record<string, Record<string, Record<string, string>>> = {
    'with-sales': {},
    empty: {},
    'all-voided': {},
  };

  /* --- Daily sales and product reports ------------------------------------
   * The empty period is the fixture day's YESTERDAY, reached through the real
   * range control. It has no trading on this seed, which is exactly the empty
   * period FR-031b asks for and needs no seed of its own.
   */
  for (const [period, seed] of [
    ['with-sales', seedDay()],
    ['all-voided', seedAllVoided()],
  ] as const) {
    await openReports(page, seed, 'sales');
    await page.locator('[data-screen="daily-sales-report"]').waitFor();
    captured[period]!['daily-sales'] = await figuresOnScreen(page);

    await page.locator('[data-tab-admin="products"]').click();
    await page.locator('[data-screen="product-report"]').waitFor();
    captured[period]!['product'] = await figuresOnScreen(page);
  }

  await openReports(page, seedDay(), 'sales');
  await page.locator('[data-action="range-yesterday"]').click();
  await page.locator('[data-screen="daily-sales-report"]').waitFor();
  captured['empty']!['daily-sales'] = await figuresOnScreen(page);
  await page.locator('[data-tab-admin="products"]').click();
  await page.locator('[data-screen="product-report"]').waitFor();
  captured['empty']!['product'] = await figuresOnScreen(page);

  /* --- The shift report ---------------------------------------------------
   * Closed in all three cases, because the variance line only exists on a
   * closed shift and it is one of the figures worth holding still. The
   * with-sales case is closed 300 SHORT so the variance is a real number
   * rather than a zero that would pass any comparison.
   */
  await openShiftReport(
    page,
    closeFixtureShift(seedDay(), FIXTURE_FIGURES.expectedCashMinor - 300),
  );
  captured['with-sales']!['shift'] = await figuresOnScreen(page);

  await openShiftReport(
    page,
    closeFixtureShift(emptyShiftSeed(), FIXTURE_FIGURES.openingFloatMinor),
  );
  captured['empty']!['shift'] = await figuresOnScreen(page);

  await openShiftReport(
    page,
    closeFixtureShift(seedAllVoided(), FIXTURE_FIGURES.openingFloatMinor),
  );
  captured['all-voided']!['shift'] = await figuresOnScreen(page);

  // A capture that recorded nothing would commit an empty file and pass every
  // future equality assertion trivially, which is worse than no baseline.
  for (const period of Object.keys(captured)) {
    for (const report of Object.keys(captured[period]!)) {
      expect(
        Object.keys(captured[period]![report]!).length,
        `${period}/${report} produced no figures`,
      ).toBeGreaterThan(0);
    }
  }

  const path = `${BASELINE}/report-figures.json`;
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(captured, null, 2)}\n`, 'utf8');
});

/* ===========================================================================
 * 2. The screenshots (FR-031c)
 *
 * HUMAN REFERENCE ONLY. These are never pixel-compared — not by this spec, not
 * by a later one. The redesign changes every pixel deliberately, so any
 * automated comparison against them would report failure on a correct result.
 * ======================================================================== */

for (const screen of SCREENS) {
  test(`capture the pre-redesign ${screen.id} screen — FR-031c`, async ({
    page,
  }, testInfo) => {
    await openScreen(page, screen);
    await page.screenshot({
      path: `${BASELINE}/screenshots/${screen.id}-${testInfo.project.name}.png`,
      animations: 'disabled',
    });
  });
}
