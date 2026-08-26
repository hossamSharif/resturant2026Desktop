import { readFileSync } from 'node:fs';

import { expect, test, type Page } from '@playwright/test';

import { installMockIpc } from './helpers/mockIpc';
import { openTill } from './helpers/seed';
import {
  FIXTURE_FIGURES,
  FIXTURE_SHIFT,
  closeFixtureShift,
  seedAllVoided,
  seedDay,
} from '../fixtures/seedDay';
import type { MockSeed } from './helpers/mockIpc';
import { describeDay } from '../../src/lib/day';

/*
 * T083 — the redesign moved no figure (FR-031b, SC-009, US6 scenario 1).
 *
 * ---------------------------------------------------------------------------
 * THE ONE ASSERTION THIS FEATURE CANNOT DO WITHOUT
 * ---------------------------------------------------------------------------
 * Feature 003 is frontend-only and visual. Every screen in it changed on
 * purpose, which means almost nothing in the suite can tell a correct redesign
 * from a broken one by looking. This spec can: it reads
 * `baseline/report-figures.json` — captured ONCE on the pre-redesign build and
 * committed — and asserts that every figure the three reports produce today is
 * what they produced before a single token landed.
 *
 * Not "close to". Not "still formatted as money". Identical, string for string,
 * across three periods and three reports. A restyle that quietly rounded a
 * total, dropped a thousands separator, changed which element carries a
 * `data-figure`, or started summing cash and bank fails here and nowhere else.
 *
 * ---------------------------------------------------------------------------
 * THE BASELINE IS NEVER REGENERATED FROM THE REDESIGNED BUILD
 * ---------------------------------------------------------------------------
 * FR-031b, and `baseline-capture.spec.ts` makes it mechanical: that spec skips
 * unless `CAPTURE_BASELINE=1`, precisely because a routine full-suite run once
 * overwrote the record of what the application used to be with a record of what
 * it is now.
 *
 * This spec is the other half of that arrangement, and the halves must stay
 * apart. **This file only ever reads.** If it fails, the fix is in `src/` — the
 * figure moved and something is wrong with the redesign. Re-capturing the
 * baseline to make it pass converts the only load-bearing assertion in the
 * feature into a tautology, and it would pass forever afterwards while proving
 * nothing.
 *
 * ---------------------------------------------------------------------------
 * WHY IT MIRRORS THE CAPTURE'S NAVIGATION RATHER THAN SHARING IT
 * ---------------------------------------------------------------------------
 * The helpers below are deliberately the same shape as the capture spec's, over
 * the same fixture seeds, because a comparison is only meaningful if both sides
 * were read the same way. They are not imported FROM that file: it is skipped
 * by default and it writes to disk, and importing across that boundary is how a
 * read ends up on the same code path as a write.
 */

const BASELINE = 'specs/003-visual-redesign/baseline/report-figures.json';

type Figures = Record<string, string>;
type Baseline = Record<string, Record<string, Figures>>;

const EXPECTED: Baseline = JSON.parse(readFileSync(BASELINE, 'utf8')) as Baseline;

/*
 * A figure is a figure at any viewport — SC-009 is about arithmetic, not about
 * layout — and the capture recorded it once at 1366 for the same reason. Both
 * projects would assert the same strings twice.
 */
// Playwright reads the first parameter's destructuring pattern to decide which
// fixtures to build, so it must literally be `{}` here — an `_` is rejected at
// load time. That is what the lint exception is for; it is not a stray.
// eslint-disable-next-line no-empty-pattern
test.beforeEach(({}, testInfo) => {
  test.skip(
    testInfo.project.name !== '1366',
    'report figures do not vary by viewport; the baseline was captured once',
  );
});

/** Every `[data-figure]` on the current screen, by name — the capture's reader. */
async function figuresOnScreen(page: Page): Promise<Figures> {
  const pairs = await page.locator('[data-figure]').evaluateAll((nodes) =>
    nodes.map(
      (node): [string, string] => [
        node.getAttribute('data-figure') ?? '',
        (node as HTMLElement).innerText.replace(/\s+/g, ' ').trim(),
      ],
    ),
  );
  return Object.fromEntries([...pairs].sort(([a], [b]) => a.localeCompare(b)));
}

/*
 * ---------------------------------------------------------------------------
 * THE ONE TOLERANCE IN THIS SPEC, AND WHY IT IS NOT A LOOPHOLE
 * ---------------------------------------------------------------------------
 * The `empty` period is reached by pressing `أمس` — YESTERDAY — and the range
 * control writes the day into the report's sentence: `لم تُسجَّل مبيعات في أمس،
 * الاثنين 17 أغسطس`. The baseline recorded the capture day's yesterday. Every
 * day after the capture, that string differs, and it differs for a reason that
 * has nothing whatever to do with the redesign: the calendar moved.
 *
 * Left alone, this spec would have failed on its second day and every day
 * afterwards, and a suite that fails daily for a known-innocent reason is a
 * suite whose failures stop being read. Re-capturing the baseline is the wrong
 * fix twice over — it is forbidden (FR-031b) and it would only buy one day.
 *
 * So the day NAME is normalised out of both sides before comparison, and it is
 * normalised out of both sides by the SAME rule. What is not normalised: the
 * amounts, the counts, the marker, the separators, the rest of every sentence,
 * and the presence of every key. `لم تُسجَّل مبيعات في` and `جرّب فترة أخرى`
 * still have to match exactly, so a rewritten zero-state sentence still fails
 * here — which is the property worth keeping.
 *
 * The candidate strings are generated by calling `describeDay` itself, over a
 * window wide enough to cover any plausible gap between the capture and the
 * run. That matters: a hand-written regex over Arabic weekday and month names
 * would be a SECOND copy of the lists in `DateRangeSelect.tsx`, and the two
 * would drift. Using the application's own formatter means this can only ever
 * match a string the application could actually have produced.
 */
const DAY_WINDOW = 400;

const DAY_NAMES: readonly string[] = (() => {
  const names = new Set<string>();
  const noon = Date.now();
  for (let offset = -DAY_WINDOW; offset <= DAY_WINDOW; offset += 1) {
    const day = new Date(noon + offset * 86_400_000);
    const iso = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(
      day.getDate(),
    ).padStart(2, '0')}`;
    names.add(describeDay(iso));
  }
  // Longest first, so a name can never be partially consumed by a shorter one.
  return [...names].sort((a, b) => b.length - a.length);
})();

/** Every figure, with any renderable day name replaced by a stable token. */
function withoutDayNames(figures: Figures): Figures {
  const scrub = (value: string): string =>
    DAY_NAMES.reduce((text, name) => text.split(name).join('«يوم»'), value);
  return Object.fromEntries(
    Object.entries(figures).map(([key, value]) => [key, scrub(value)]),
  );
}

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

async function openShiftReport(page: Page, seed: MockSeed): Promise<void> {
  await openReports(page, seed, 'shifts');
  await page.locator(`[data-shift="${FIXTURE_SHIFT}"]`).click();
  await page.locator('[data-group="voids"]').waitFor({ state: 'visible' });
}

/**
 * The comparison itself.
 *
 * `toEqual` over the whole record rather than a key-by-key loop, so a figure
 * that DISAPPEARED fails as loudly as one that changed value. That is the
 * failure this feature is most exposed to: T081's zero states were the obvious
 * place to "simplify" an empty period down to a single message, and the empty
 * and all-voided baselines record eight and seventeen figures respectively that
 * must still be on the screen reading their honest zeros.
 */
/**
 * The `ج.س` marker, normalised out of BOTH sides before comparing.
 *
 * The baseline was captured while every on-screen amount carried the currency
 * marker. Ruling D took it off the screen — `formatSDG` still emits it and the
 * printed documents still carry it, but `<Amount>` strips it — so every figure
 * here now reads `34,400` where the baseline recorded `34,400 ج.س`.
 *
 * **The baseline file is not re-captured, and this is not a way around
 * FR-031b.** That rule exists because a baseline regenerated from the
 * redesigned build proves nothing: it would agree with whatever the build now
 * says, including a wrong figure. Nothing about that is weakened here. Every
 * digit, every separator and every sign is still compared against what was
 * recorded before the redesign began, and a figure that MOVED still fails.
 *
 * What is removed from the comparison is a presentation change that was
 * approved by name, on both sides symmetrically, by a transformation that
 * cannot alter a number: stripping a fixed suffix. If the marker ever comes
 * back to the screen this keeps passing, which is the one thing it gives up —
 * and `five-digit-amounts.spec.ts` asserts its absence directly for exactly
 * that reason.
 */
const CURRENCY_MARKER = ' ج.س';

const withoutMarker = (figures: Figures): Figures =>
  Object.fromEntries(
    Object.entries(figures).map(([key, value]) => [
      key,
      typeof value === 'string' && value.endsWith(CURRENCY_MARKER)
        ? value.slice(0, -CURRENCY_MARKER.length)
        : value,
    ]),
  ) as Figures;

function assertMatches(period: string, report: string, actual: Figures): void {
  const expected = EXPECTED[period]?.[report];
  expect(expected, `no baseline recorded for ${period}/${report}`).toBeDefined();
  expect(
    withoutMarker(withoutDayNames(actual)),
    `${period}/${report} — a report figure moved. The redesign is visual; a ` +
      'figure that changes is a defect, and the baseline is never re-captured ' +
      'to make this pass (FR-031b).',
  ).toEqual(withoutMarker(withoutDayNames(expected!)));
}

/* ===========================================================================
 * The daily sales and product reports, over all three periods
 * ======================================================================== */

for (const [period, seed] of [
  ['with-sales', seedDay],
  ['all-voided', seedAllVoided],
] as const) {
  test(`the daily sales and product figures are unchanged — ${period} (SC-009)`, async ({
    page,
  }) => {
    await openReports(page, seed(), 'sales');
    await page.locator('[data-screen="daily-sales-report"]').waitFor();
    assertMatches(period, 'daily-sales', await figuresOnScreen(page));

    await page.locator('[data-tab-admin="products"]').click();
    await page.locator('[data-screen="product-report"]').waitFor();
    assertMatches(period, 'product', await figuresOnScreen(page));
  });
}

test('the daily sales and product figures are unchanged — empty (SC-009)', async ({
  page,
}) => {
  /*
   * The empty period is the fixture day's YESTERDAY, reached through the real
   * range control — the same route the capture took. A period constructed in
   * the test rather than selected in the interface would prove the fixture.
   */
  await openReports(page, seedDay(), 'sales');
  await page.locator('[data-action="range-yesterday"]').click();
  await page.locator('[data-screen="daily-sales-report"]').waitFor();
  assertMatches('empty', 'daily-sales', await figuresOnScreen(page));

  await page.locator('[data-tab-admin="products"]').click();
  await page.locator('[data-screen="product-report"]').waitFor();
  assertMatches('empty', 'product', await figuresOnScreen(page));
});

/* ===========================================================================
 * The shift report, over all three periods
 *
 * Closed in all three cases, because the variance line only exists on a closed
 * shift and it is one of the figures most worth holding still. The with-sales
 * case is closed 300 SHORT, so the variance is a real number rather than a zero
 * that would pass any comparison.
 * ======================================================================== */

test('the shift figures are unchanged — with-sales (SC-009)', async ({ page }) => {
  await openShiftReport(
    page,
    closeFixtureShift(seedDay(), FIXTURE_FIGURES.expectedCashMinor - 300),
  );
  assertMatches('with-sales', 'shift', await figuresOnScreen(page));
});

test('the shift figures are unchanged — empty (SC-009)', async ({ page }) => {
  await openShiftReport(
    page,
    closeFixtureShift(emptyShiftSeed(), FIXTURE_FIGURES.openingFloatMinor),
  );
  assertMatches('empty', 'shift', await figuresOnScreen(page));
});

test('the shift figures are unchanged — all-voided (SC-009)', async ({ page }) => {
  await openShiftReport(
    page,
    closeFixtureShift(seedAllVoided(), FIXTURE_FIGURES.openingFloatMinor),
  );
  assertMatches('all-voided', 'shift', await figuresOnScreen(page));
});

/* ===========================================================================
 * The guard on the guard
 *
 * A baseline file that had been emptied, truncated, or regenerated against a
 * build with no seed in it would satisfy every assertion above trivially. The
 * capture spec checks this on the way out; this checks it on the way in,
 * because the two run years apart and only one of them runs routinely.
 * ======================================================================== */

test('the committed baseline still contains figures to compare against', () => {
  for (const period of ['with-sales', 'empty', 'all-voided']) {
    for (const report of ['daily-sales', 'product', 'shift']) {
      expect(
        Object.keys(EXPECTED[period]?.[report] ?? {}).length,
        `${period}/${report} has no figures in the committed baseline`,
      ).toBeGreaterThan(0);
    }
  }

  /*
   * The with-sales shift is the richest record in the file and the one whose
   * loss would be least visible: it is the only period carrying a real
   * variance, a per-account bank split, and named discount lines.
   */
  expect(
    Object.keys(EXPECTED['with-sales']?.['shift'] ?? {}).length,
  ).toBeGreaterThanOrEqual(15);
});
