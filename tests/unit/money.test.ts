import { describe, expect, it } from 'vitest';

import { formatSDG } from '../../src/lib/money';

/*
 * T011 — rewritten for the minor-unit correction (plan.md Deviation 1, FR-093a).
 *
 * ---------------------------------------------------------------------------
 * WHAT CHANGED, AND WHY IT HAD TO
 * ---------------------------------------------------------------------------
 * Feature 001 shipped this module treating the minor unit as a PIASTRE:
 * `MINOR_UNITS_PER_POUND = 100`, so `formatSDG(50_000)` read `500 ج.س`.
 *
 * FR-093a says the stored integer IS the pound. Feature 002 persists these
 * integers to SQLite. Left alone, the database would store piastres while
 * every requirement, every report, and every hand-calculated reconciliation
 * figure reasons in whole pounds — and SC-023 would reconcile all three
 * reports against the wrong scale, off by exactly two orders of magnitude, in
 * a way that looks plausible on every screen.
 *
 * So: **one minor unit is one whole Sudanese Pound.** `formatSDG(500)` is
 * `500 ج.س`. The correction lands here, in `orderReducer.ts`, in
 * `catalog.ts`, and in the e2e seed helper, and it lands BEFORE any price
 * reaches the database.
 *
 * ---------------------------------------------------------------------------
 * What did NOT change — every property below is still a requirement
 * ---------------------------------------------------------------------------
 *   FR-093a  whole pounds, comma thousands separator, the `ج.س` marker,
 *            and never a decimal fraction
 *   FR-095   Western Arabic digits only — no `٠`-`٩` may ever be produced,
 *            which is the trap `Number.prototype.toLocaleString('ar')` sets
 *   FR-030   an underpayment keeps its sign; the presentation layer needs it
 *            to choose a distinct treatment, so formatSDG must not strip it
 */

const MARKER = 'ج.س';

/** Any digit-dot-digit sequence. Cannot just look for '.' — the marker has one. */
const DECIMAL_FRACTION = /\d[.,]\d\d(?!\d)/;
const ARABIC_INDIC_DIGIT = /[٠-٩۰-۹]/;

describe('formatSDG', () => {
  it('renders zero without a sign', () => {
    expect(formatSDG(0)).toBe(`0 ${MARKER}`);
  });

  it('treats one minor unit as one whole pound (FR-093a)', () => {
    // The single assertion the correction exists for. Under feature 001 this
    // read `5 ج.س`.
    expect(formatSDG(500)).toBe(`500 ${MARKER}`);
    expect(formatSDG(1)).toBe(`1 ${MARKER}`);
  });

  it('places the separator at four digits', () => {
    expect(formatSDG(1_000)).toBe(`1,000 ${MARKER}`);
    expect(formatSDG(3_500)).toBe(`3,500 ${MARKER}`);
  });

  it('places the separator at five digits', () => {
    expect(formatSDG(12_500)).toBe(`12,500 ${MARKER}`);
    expect(formatSDG(98_760)).toBe(`98,760 ${MARKER}`);
  });

  it('separates every three digits in a six-digit figure', () => {
    expect(formatSDG(123_456)).toBe(`123,456 ${MARKER}`);
  });

  it('keeps the sign on a negative (underpayment) value', () => {
    expect(formatSDG(-1_250)).toBe(`-1,250 ${MARKER}`);
    expect(formatSDG(-98_760)).toBe(`-98,760 ${MARKER}`);
  });

  it('carries the ج.س marker on every output', () => {
    for (const minor of [0, 1, -1, 500, -500, 12_500, 98_760]) {
      expect(formatSDG(minor)).toContain(MARKER);
    }
  });

  it('never emits a decimal fraction (FR-093a, SC-012a)', () => {
    // There is nothing below a pound to separate. FR-093b goes further and
    // bans a decimal key from every money input in the application for the
    // same reason — this is the display half of that rule.
    for (const minor of [1, 99, 150, 12_345, -12_345, 1_250_099, -1_250_099]) {
      expect(formatSDG(minor)).not.toMatch(DECIMAL_FRACTION);
    }
  });

  it('truncates a non-integer toward zero rather than rounding up', () => {
    // A fractional minor unit should never arise now that the minor unit IS
    // the pound — every amount in the system is an integer count of pounds.
    // The function stays total anyway, and this pins what it does when a
    // stray float reaches it: it shows no more than is actually owed.
    expect(formatSDG(12.9)).toBe(`12 ${MARKER}`);
    expect(formatSDG(-12.9)).toBe(`-12 ${MARKER}`);
    expect(formatSDG(0.99)).toBe(`0 ${MARKER}`);
    expect(formatSDG(-0.99)).toBe(`0 ${MARKER}`);
  });

  it('never emits an Arabic-Indic digit (FR-095, SC-012a)', () => {
    for (const minor of [0, 7, 500, 1_000, 12_500, 98_760, -98_760]) {
      expect(formatSDG(minor)).not.toMatch(ARABIC_INDIC_DIGIT);
    }
  });
});
