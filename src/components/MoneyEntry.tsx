import type { CSSProperties } from 'react';

import { Amount } from './Amount';
import { Keypad } from './Keypad';
import { applyMoneyKey } from '../lib/orderReducer';

/*
 * An amount, keyed on the money pad, inside an interruption slab
 * (design-plan-002.md §B.1.3 — Pass B, APPROVED 2026-08-15).
 *
 * ---------------------------------------------------------------------------
 * WHY THIS EXISTS AS A COMPONENT
 * ---------------------------------------------------------------------------
 * Three Story 4 screens key an amount: the opening float, the payout amount,
 * and the counted cash. §B.1.3 gives all three the SAME register —
 * `--text-received`, the till's received field, because it is the same act: a
 * person keying an amount they have counted.
 *
 * "One register, three screens" is a claim that only stays true if there is
 * one implementation of it. This is `PinEntry`'s counterpart for money, and it
 * is the money half of what §3.2 means by *extract, do not rebuild*.
 *
 * ---------------------------------------------------------------------------
 * The pad is INLINE here, not the floating portal
 * ---------------------------------------------------------------------------
 * `FloatingKeypad` exists because the till's received field is one control on a
 * crowded screen and the pad has to arrive without moving anything. On an
 * interruption slab the amount IS the screen — there is nothing else to
 * summon it from and nothing for it to cover — so the pad is always present
 * and always in the same place. That is the stronger form of the same rule:
 * a pad that is never dismissed can never appear somewhere slightly different.
 *
 * It is the same `Keypad` component in the same mode, so `data-key` and the
 * `dir="ltr"` island — both part of the layer 1 test contract — are unchanged.
 *
 * **No decimal key** (FR-093b, SC-012a): one minor unit is one whole pound, so
 * there is nothing to separate.
 */

const FIGURE: CSSProperties = {
  // The same track the till's received field holds, so the figure does not
  // resize the slab as digits are keyed (FR-099).
  blockSize: 'var(--size-received-block)',
  paddingInline: 'var(--space-4)',
  backgroundColor: 'var(--color-surface)',
  // The same field treatment the till's received field takes (T058).
  borderRadius: 'var(--radius-control)',
  borderWidth: 'var(--size-hairline)',
  borderStyle: 'solid',
  borderColor: 'var(--color-hairline)',
};

interface MoneyEntryProps {
  /** e.g. `النقد في الدرج` — sits above the figure, in the label register. */
  label: string;
  /** The digits keyed, in whole pounds. `''` renders as zero. */
  entry: string;
  onEntry: (entry: string) => void;
  /** Named for the measured Playwright assertions. */
  name: string;
  /**
   * A refusal, in `--color-alert`, replacing the label — Pass A's field
   * grammar (§A.1.2), reused so a refusal reads the same on a slab as on a
   * form. The label track is fixed either way, so it never shifts the figure.
   */
  refusal?: string;
}

export function MoneyEntry({ label, entry, onEntry, name, refusal }: MoneyEntryProps) {
  return (
    <div className="flex flex-col items-center" style={{ gap: 'var(--space-4)' }}>
      <span
        className="font-body text-footer-label"
        data-refusal={refusal ? 'true' : undefined}
        style={{ color: refusal ? 'var(--color-alert)' : 'var(--color-ink-muted)' }}
      >
        {refusal ?? label}
      </span>

      <div
        className="flex items-center justify-center"
        style={{ ...FIGURE, inlineSize: 'var(--size-keypad-inline)' }}
        data-control={name}
      >
        <Amount
          minor={entry === '' ? 0 : Number(entry)}
          className="text-received"
          quietMarker
          data-figure={name}
        />
      </div>

      <Keypad onKey={(key) => onEntry(applyMoneyKey(entry, key))} />
    </div>
  );
}

/** The keyed digits as minor units. `''` is zero, never `NaN`. */
export const entryToMinor = (entry: string): number =>
  entry === '' ? 0 : Number(entry);
