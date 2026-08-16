/*
 * Shift reconciliation arithmetic, for the close screen (FR-043, SC-011).
 *
 * ---------------------------------------------------------------------------
 * PRESENTATION-SIDE ONLY. THE AUTHORITATIVE FIGURE IS COMPUTED IN RUST.
 * ---------------------------------------------------------------------------
 * `close_shift` recomputes both of these from `v_active_orders` inside the
 * closing transaction, and `shift_report` recomputes them again every time it
 * is read (Principle VI: expected cash and variance are a FORMULA, never a
 * stored column — a stored copy is a figure that can disagree with its
 * inputs). What Rust returns is what is recorded and reported.
 *
 * This module exists for one reason: the close screen shows the variance
 * updating as the cashier keys the counted amount, and a round trip per
 * keypress to recompute `counted − expected` would be an IPC call to perform a
 * subtraction.
 *
 * That makes it a second implementation of one formula, so the duplication is
 * bounded on purpose:
 *
 *   - it takes ALREADY-SUMMED components and does arithmetic on them;
 *   - it does not know what a cash sale is, does not filter voided orders,
 *     and never queries anything;
 *   - it has NO bank input at all, so FR-046's "bank contributes nothing to
 *     the drawer" is structural here rather than remembered.
 *
 * Everything that could meaningfully disagree with Rust stays in Rust. Only
 * `+` and `−` live here, and `src-tauri/src/domain/shifts.rs` carries the same
 * cases against the same hand-calculated figures.
 */

/**
 * The drawer's inputs, as Rust has already summed them.
 *
 * **There is deliberately no bank field.** FR-046 and SC-012 exclude bank
 * transfers from every drawer figure, and the cheapest way to guarantee that
 * is for the function to have nowhere to put one. Bank takings are reported
 * beside these figures, per account, and never summed into them (FR-047).
 */
export interface ShiftDrawerInputs {
  /** Counted into the drawer when the shift opened (FR-038). */
  openingFloatMinor: number;
  /** Cash sales on active orders only — voided orders contribute zero. */
  cashSalesMinor: number;
  /**
   * Always `0` in v1. Refunds are not an interface capability (Principle
   * XVI), so nothing can produce a non-zero value here yet.
   *
   * Carried anyway because FR-043 states the formula with the term in it, and
   * a formula that silently drops a term is one that has to be re-derived —
   * and re-checked against the Rust copy — the day refunds arrive.
   */
  cashRefundsMinor: number;
  /** Cash paid out of the drawer during the shift (FR-042). */
  payoutsMinor: number;
}

/**
 * `opening_float + cash_sales − cash_refunds − payouts` (FR-043).
 *
 * **Not clamped at zero.** A drawer cannot hold less than nothing, so a
 * negative result means the payouts recorded against this shift are
 * impossible — which is precisely the discrepancy reconciliation exists to
 * surface. Clamping would hide it and make the variance read as an ordinary
 * shortfall instead.
 */
export function expectedCashMinor({
  openingFloatMinor,
  cashSalesMinor,
  cashRefundsMinor,
  payoutsMinor,
}: ShiftDrawerInputs): number {
  return openingFloatMinor + cashSalesMinor - cashRefundsMinor - payoutsMinor;
}

/**
 * `counted − expected`.
 *
 * **The sign is kept and carried into presentation**, exactly as
 * `changeDueMinor` does in the order reducer. `--color-alert` on the close
 * screen is chosen from it (design-plan-002.md §B.1.4): negative is short and
 * is the condition the screen exists to surface; zero or positive is ink,
 * because an over is not an error.
 *
 * `+ 0` normalises `-0` away. `varianceMinor(0, 0)` would otherwise produce
 * `-0`, and a `-0` reaching `formatSDG` renders `-0 ج.س` on a drawer that
 * reconciled perfectly.
 */
export function varianceMinor(countedMinor: number, expectedMinor: number): number {
  return countedMinor - expectedMinor + 0;
}
