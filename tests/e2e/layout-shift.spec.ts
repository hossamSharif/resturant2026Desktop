import { expect, test } from '@playwright/test';

import { SCREENS, openScreen } from './helpers/screens';

/*
 * T020 — zero layout shift on data load (FR-024, SC-017).
 *
 * The claim is not "the page loads quickly". It is that nothing MOVES once the
 * cashier can see it. A figure that shifts a card down as its digits arrive, a
 * font that swaps and reflows a whole grid, a total that widens from four
 * digits to five and pushes the commit button — each of those puts a control
 * somewhere other than where the thumb was already heading, and on a till that
 * is a mis-tap rather than an aesthetic complaint.
 *
 * `layout-shift` is the right instrument because it measures exactly that: the
 * browser reports an entry whenever a box that was already painted ends up
 * somewhere else without the user having asked. Measuring paint timing or
 * waiting for a network idle would measure something adjacent and pass while
 * the screen jumped.
 *
 * The observer is installed with `buffered: true`, so entries that occurred
 * BEFORE this code ran are still delivered — a shift during the screen's own
 * data load is precisely what the test is for, and an observer installed
 * afterwards would miss it and report a clean zero.
 *
 * Two exclusions, and both of them are the difference between measuring the
 * requirement and measuring the framework:
 *
 *   1. `hadRecentInput`. A shift the user caused by tapping something is not
 *      the failure being measured.
 *
 *   2. Anything before the screen under test is READY. A single-page
 *      application mounts into an empty document and then navigates: the first
 *      render puts a whole screen where there was nothing, and every step the
 *      registry's `open` drives — sign in, pick a destination, open a form —
 *      replaces one screen with another. The browser correctly reports all of
 *      that as movement, and none of it is the failure FR-024 names. What
 *      FR-024 names is a screen the cashier is ALREADY LOOKING AT moving under
 *      them.
 *
 *      So the clock starts at the registry's `ready` selector, which is defined
 *      as "the screen with its data in place". Everything after it is, by that
 *      definition, movement on a screen that was already up: a font swapping
 *      late, a figure widening from four digits to five, an image decoding, a
 *      second fetch landing.
 *
 * The start time is read from `performance.now()` INSIDE the page rather than
 * taken from the test process, so the shift timestamps and the cutoff are on
 * one clock. The shifts being hunted are milliseconds wide and the two clocks
 * are separated by an IPC boundary.
 */

/** How long to keep listening after the screen declares itself ready. */
const SETTLE_MS = 1_000;

interface Shift {
  value: number;
  at: number;
  sources: string[];
}

interface Probe {
  shifts: Shift[];
}

for (const screen of SCREENS) {
  test(`${screen.id} — nothing shifts once the screen is ready`, async ({ page }) => {
    // Installed as an init script so it is running before the first paint of
    // the first navigation, whichever `open` step performs it.
    await page.addInitScript(() => {
      const w = window as unknown as { __probe?: Probe };
      w.__probe = { shifts: [] };

      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          const shift = entry as PerformanceEntry & {
            value: number;
            hadRecentInput: boolean;
            sources?: { node?: Node }[];
          };
          if (shift.hadRecentInput) continue;
          w.__probe!.shifts.push({
            value: shift.value,
            at: shift.startTime,
            sources: (shift.sources ?? []).map((source) => {
              const node = source.node;
              if (!node || !(node instanceof Element)) return '(text)';
              return (
                node.getAttribute('data-region') ??
                node.getAttribute('data-figure') ??
                node.getAttribute('data-control') ??
                node.tagName
              );
            }),
          });
        }
      }).observe({ type: 'layout-shift', buffered: true });
    });

    await openScreen(page, screen);
    // `openScreen` has waited for the ready selector and for the faces. This is
    // the instant the cashier would first be looking at a finished screen.
    const readyAt = await page.evaluate(() => performance.now());

    // Keep watching: the shifts this exists to catch are the LATE ones.
    await page.waitForTimeout(SETTLE_MS);

    const probe = await page.evaluate(
      () => (window as unknown as { __probe: Probe }).__probe,
    );

    const shifts = probe.shifts.filter((s) => s.at >= readyAt);
    const total = shifts.reduce((sum, s) => sum + s.value, 0);

    expect(
      total,
      `${screen.id}: ${shifts.length} layout shift(s) after the screen was ready, ` +
        `total ${total.toFixed(4)} — ` +
        shifts
          .map(
            (s) =>
              `${s.value.toFixed(4)} at +${(s.at - readyAt).toFixed(0)}ms ` +
              `[${s.sources.join(', ')}]`,
          )
          .join('; '),
    ).toBe(0);
  });
}
