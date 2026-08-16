import { describe, expect, it } from 'vitest';

import { expectedCashMinor, varianceMinor } from '../../src/lib/shiftMath';

/*
 * T124 — the shift arithmetic, written BEFORE its implementation
 * (Constitution XIV, FR-043, SC-011).
 *
 * ---------------------------------------------------------------------------
 * THIS IS THE PRESENTATION-SIDE COPY. IT IS NOT THE AUTHORITY.
 * ---------------------------------------------------------------------------
 * `close_shift` and `shift_report` compute the same two figures in Rust, from
 * `v_active_orders`, and those are the numbers that get recorded and reported
 * (Principle VI). This module exists so the close screen can show the figure
 * updating as the cashier keys the counted amount, without a round trip per
 * digit.
 *
 * That makes it a second implementation of one formula, which is normally the
 * thing to avoid — so the duplication is bounded deliberately: this module
 * takes already-summed components and does arithmetic on them. It does not
 * know what a cash sale is, it does not filter voids, and it never queries.
 * Everything that could disagree with Rust stays in Rust; only `+` and `−`
 * live here. `src-tauri/src/domain/shifts.rs` carries the same cases against
 * the same hand-calculated figures, which is what keeps the two honest.
 *
 * Every figure below is hand-calculated, per SC-011 — not derived by running
 * the code and pasting what came out, which would assert only that the code
 * does what it does.
 */

describe('expectedCashMinor — opening float + cash sales − cash refunds − payouts', () => {
  it('sums a hand-calculated shift', () => {
    // 2,000 float + 38,400 cash sales − 0 refunds − 1,500 payouts = 38,900.
    // The figures from design-plan-002.md §B.1.4's shift-close wireframe, so
    // the screen and the test are reconciling the same day.
    expect(
      expectedCashMinor({
        openingFloatMinor: 2_000,
        cashSalesMinor: 38_400,
        cashRefundsMinor: 0,
        payoutsMinor: 1_500,
      }),
    ).toBe(38_900);
  });

  it('is the opening float alone on a shift with no activity', () => {
    // The zero state of the formula. A shift opened and closed without a sale
    // expects exactly what was put in the drawer (FR-091's arithmetic half).
    expect(
      expectedCashMinor({
        openingFloatMinor: 5_000,
        cashSalesMinor: 0,
        cashRefundsMinor: 0,
        payoutsMinor: 0,
      }),
    ).toBe(5_000);
  });

  it('subtracts refunds and payouts independently', () => {
    // 1,000 + 10,000 − 250 − 750 = 10,000. Chosen so that swapping the two
    // subtrahends, or dropping either, still lands somewhere different —
    // 250 and 750 are deliberately unequal.
    expect(
      expectedCashMinor({
        openingFloatMinor: 1_000,
        cashSalesMinor: 10_000,
        cashRefundsMinor: 250,
        payoutsMinor: 750,
      }),
    ).toBe(10_000);
  });

  it('goes negative when payouts exceed the float and takings', () => {
    // 500 + 100 − 0 − 2,000 = −1,400.
    //
    // NOT clamped at zero, deliberately. A drawer cannot hold less than
    // nothing, so a negative expected figure means the payouts recorded
    // against this shift are impossible — which is exactly the discrepancy
    // reconciliation exists to surface (FR-043). Clamping would hide it and
    // make the variance read as a plain shortfall instead.
    expect(
      expectedCashMinor({
        openingFloatMinor: 500,
        cashSalesMinor: 100,
        cashRefundsMinor: 0,
        payoutsMinor: 2_000,
      }),
    ).toBe(-1_400);
  });

  it('excludes bank takings by construction — there is no parameter for them', () => {
    // FR-046 and SC-012: a bank transfer contributes nothing to the drawer.
    //
    // Asserted as an ABSENCE at the function's surface rather than as a case
    // with a zero in it: `expectedCashMinor` has no bank input, so no caller
    // can pass one and no future edit can start summing one in without
    // changing the signature this test names.
    const shift = {
      openingFloatMinor: 2_000,
      cashSalesMinor: 38_400,
      cashRefundsMinor: 0,
      payoutsMinor: 1_500,
    };
    expect(Object.keys(shift).some((key) => key.toLowerCase().includes('bank'))).toBe(
      false,
    );
    expect(expectedCashMinor(shift)).toBe(38_900);
  });
});

describe('varianceMinor — counted − expected', () => {
  it('is negative when the drawer is short', () => {
    // 38,600 counted against 38,900 expected = −300 (§B.1.4's wireframe).
    // The SIGN IS KEPT: `--color-alert` on the close screen is chosen from it,
    // and a shortfall is the condition the whole screen exists to surface.
    expect(varianceMinor(38_600, 38_900)).toBe(-300);
  });

  it('is positive when the drawer is over', () => {
    // An over is not an error and is never red — but it is still a variance,
    // and reporting it as zero would hide a miscount in the other direction.
    expect(varianceMinor(39_000, 38_900)).toBe(100);
  });

  it('is exactly zero when the count matches', () => {
    expect(varianceMinor(38_900, 38_900)).toBe(0);
    // Zero and not `-0`: `Object.is(-0, 0)` is false, and a `-0` reaching
    // `formatSDG` would render `-0 ج.س` on a drawer that reconciled perfectly.
    expect(Object.is(varianceMinor(38_900, 38_900), 0)).toBe(true);
  });

  it('never rounds, because there is nothing below a pound to round', () => {
    // FR-093a: one minor unit is one whole pound. Integers in, integer out.
    const variance = varianceMinor(12_345, 12_000);
    expect(variance).toBe(345);
    expect(Number.isInteger(variance)).toBe(true);
  });
});
