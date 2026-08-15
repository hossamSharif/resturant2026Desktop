/*
 * The money presentation boundary (Constitution Principle II, FR-093a).
 *
 * Amounts are integer minor units everywhere else in this codebase — fixtures,
 * the order reducer, every column in SQLite, every field crossing IPC. This
 * module is the ONLY place a number becomes a money string, and `<Amount>` is
 * the only component permitted to render one. A component that formats an
 * amount itself breaks the contract in contracts/tokens.md.
 *
 * ---------------------------------------------------------------------------
 * ONE MINOR UNIT IS ONE WHOLE SUDANESE POUND (FR-093a)
 * ---------------------------------------------------------------------------
 * Feature 001 treated it as a piastre and divided by 100 here. That was wrong
 * against FR-093a and it was corrected in feature 002 Story 1 — T013, plan.md
 * *Deviation 1* — **before any price reached the database**. Left alone,
 * SQLite would have stored piastres while every requirement, report, and
 * hand-calculated reconciliation figure reasons in pounds; SC-023 would then
 * reconcile against a scale two orders of magnitude out, in a way that looks
 * entirely plausible on every screen.
 *
 * There is no conversion in this file any more, and there should never be one
 * again. A stored `250` is 250 SDG.
 *
 * The corollary FR-093b draws from this: **no money input anywhere in the
 * application offers a decimal separator**, because there is nothing below a
 * pound to separate (SC-012a).
 */

/** Sudanese Pound marker. Never a currency code, never a symbol lookup. */
const MARKER = 'ج.س';

/**
 * Format an amount for display.
 *
 * Whole pounds, comma thousands separator, `ج.س` marker, and never a decimal
 * fraction (FR-093a).
 *
 * Two deliberate implementation choices, both pinned by tests/unit/money.test.ts:
 *
 * 1. **Hand-rolled separator, not `toLocaleString`.** An Arabic locale emits
 *    Arabic-Indic digits (`٠`-`٩`), which FR-095 forbids outright. Passing
 *    `'en-US'` would work today and would be one careless edit away from not
 *    working, so the locale machinery is not used at all.
 * 2. **The sign is kept.** A negative value is an underpayment, and
 *    `<ChangeDue>` needs the sign to choose the distinct treatment FR-030
 *    requires. Stripping it here would push that decision to every call site.
 *
 * `Math.trunc` remains, and is no longer doing a unit conversion: every amount
 * in the system is now an integer count of pounds, so a fractional input
 * should not arise. The function is total anyway, and truncating toward zero
 * means a stray float never displays more than is actually owed or received.
 *
 * @param minorUnits Integer minor units — whole pounds. May be negative.
 * @returns e.g. `12,500 ج.س`, `0 ج.س`, `-1,250 ج.س`
 */
export function formatSDG(minorUnits: number): string {
  const pounds = Math.trunc(minorUnits);
  const sign = pounds < 0 ? '-' : '';
  const digits = Math.abs(pounds).toString();

  let grouped = '';
  for (let i = 0; i < digits.length; i += 1) {
    // A separator goes before every digit whose distance from the end is a
    // non-zero multiple of three.
    const fromEnd = digits.length - i;
    if (i > 0 && fromEnd % 3 === 0) grouped += ',';
    grouped += digits[i];
  }

  return `${sign}${grouped} ${MARKER}`;
}
