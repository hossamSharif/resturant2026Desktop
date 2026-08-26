import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

import { expect, test } from '@playwright/test';

import { SCREENS, openScreen } from './helpers/screens';

/*
 * T084 — the Story 6 capture (FR-034, US6 scenario 1).
 *
 * Every report AND every report zero state, at both viewport projects, taken
 * **from the registry** rather than from a list written here (FR-033). The set
 * named below is checked against the registry by the first test in this file,
 * so a report screen that is renamed or dropped fails loudly instead of being
 * silently skipped — a capture spec that quietly captures nothing is the one
 * failure mode an FR-034 comparison cannot survive, because the comparison it
 * feeds would then be written against no evidence.
 *
 * Compared against `manage.png`. Reports take the reference's density DIRECTLY
 * (FR-016, Constitution XI-b) — they are administration, not the till.
 *
 * The zero states are captured as first-class screens rather than as a footnote
 * on the populated ones. US6 scenario 2 is a scenario about a designed state,
 * and a state nobody photographed is a state nobody compared.
 */

const OUT = 'specs/003-visual-redesign/comparisons/story-6';

const REPORTS = new Set([
  'daily-sales-report',
  'daily-sales-report-zero',
  'product-report',
  'product-report-zero',
  'shift-picker',
  'shift-report',
  'shift-report-all-voided',
  'day-picker',
  'order-history',
  /*
   * `reprint` is captured here, and it is captured here because a coverage
   * check over the registry found it in NO story capture set at all — the one
   * registered screen with no FR-034 comparison behind it. It reads as feature
   * 002's printing story rather than as a report, which is exactly how it fell
   * between the two.
   *
   * It belongs with this set on the merits as well as by elimination: it is a
   * read-only view of a stored order reached from `order-history` and from
   * nowhere else (FR-079), which makes it the same kind of surface as the
   * reports beside it — something you open to look at a record you cannot
   * change.
   */
  'reprint',
]);

const CASES = SCREENS.filter((screen) => REPORTS.has(screen.id));

test('every report screen in this set is actually registered', () => {
  expect(
    [...REPORTS].filter((id) => !SCREENS.some((s) => s.id === id)),
    'a report screen id in this spec is not in the registry',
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
