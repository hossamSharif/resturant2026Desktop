import type { CSSProperties } from 'react';

/*
 * The keypad's keys (FR-031, FR-031a, FR-032, FR-048, FR-093b,
 * Constitution Principle XI).
 *
 * This component is the pad itself and nothing else. Where it is mounted, when
 * it appears and how it is dismissed all live in FloatingKeypad.
 *
 * Four columns by three rows rather than three by four (design-plan.md §6.3):
 * the change window took the width above it, and this arrangement gives `حذف`
 * and `00` dedicated column positions instead of crowding `0` on the bottom row.
 *
 * `حذف` is a WORD. `⌫` is a glyph, a glyph is an icon, and FR-048 / SC-015
 * admit no icon-only control on this screen.
 *
 * The pad is `dir="ltr"` because a digit layout is read left-to-right even in
 * an Arabic interface — the same reason <Amount> isolates its figures. This is
 * a property of numerals, not a physical-direction layout choice.
 *
 * ---------------------------------------------------------------------------
 * TWO MODES (design-plan-002.md §3.2, Pass B — APPROVED 2026-08-15)
 * ---------------------------------------------------------------------------
 * **Extracted, not rebuilt.** The grid, the key sizes, the `data-key` contract
 * and the `dir="ltr"` island are unchanged — they are part of the layer 1 test
 * contract that feature 001's suite already depends on.
 *
 *   money — the existing behaviour. Digits, `00`, `حذف`.
 *   pin   — digits and `حذف`, no `00`, with `تم` in `00`'s slot.
 *
 * **The slot is reused rather than blanked**, so every key sits in the same
 * physical place in both modes. That is the muscle-memory rule applied to the
 * pad itself, and it is also the "distinct affordance for entry complete" §3.2
 * calls for — necessary because a PIN is 4 to 6 digits and has no natural end,
 * unlike an amount which ends when the cashier stops.
 *
 * The Pass B plan sketched this as a 3×4 pad; that ASCII was schematic. The
 * binding rules are *identical geometry between modes* and *the `00` slot is
 * reused*, and both are satisfied on the real 4×3 pad without moving a key.
 *
 * **NO DECIMAL KEY IN EITHER MODE** (FR-093b, SC-012a). One minor unit is one
 * whole pound, so there is nothing below a pound to separate.
 */

const KEYPAD: CSSProperties = {
  inlineSize: 'var(--size-keypad-inline)',
  gridTemplateColumns: 'repeat(4, var(--size-key-inline))',
  gridTemplateRows: 'repeat(3, var(--size-touch-key))',
  gap: 'var(--space-2)',
};

const KEY: CSSProperties = {
  backgroundColor: 'var(--color-surface)',
  color: 'var(--color-ink)',
  borderRadius: 'var(--radius-control)',
  borderWidth: 'var(--size-hairline)',
  borderStyle: 'solid',
  borderColor: 'var(--color-hairline)',
};

/**
 * The confirming key in PIN mode takes the ink plate, matching the primary
 * action treatment Pass A settled on (§A.3, Change 1) — so "the thing that
 * completes this" looks the same wherever it appears.
 */
const KEY_CONFIRM: CSSProperties = {
  ...KEY,
  backgroundColor: 'var(--color-accent)',
  color: 'var(--color-surface)',
  borderColor: 'var(--color-accent)',
};

export type KeypadMode = 'money' | 'pin';

/** Reading order left-to-right, top to bottom, as printed on a till. */
const KEYS = ['7', '8', '9', 'back', '4', '5', '6', '00', '1', '2', '3', '0'];

const FACE: Record<string, string> = { back: 'حذف', done: 'تم' };

interface KeypadProps {
  onKey: (key: string) => void;
  mode?: KeypadMode;
  /** PIN mode only: `تم` is inert until the entry is a valid length. */
  canConfirm?: boolean;
}

export function Keypad({ onKey, mode = 'money', canConfirm = true }: KeypadProps) {
  return (
    <div dir="ltr" data-region="keypad" data-mode={mode} className="grid shrink-0" style={KEYPAD}>
      {KEYS.map((slot) => {
        // The one substitution. Every other key, and every position, is shared.
        const key = mode === 'pin' && slot === '00' ? 'done' : slot;
        const isWord = key === 'back' || key === 'done';
        const isConfirm = key === 'done';
        const disabled = isConfirm && !canConfirm;

        return (
          <button
            key={key}
            type="button"
            data-key={key}
            disabled={disabled}
            aria-disabled={disabled}
            onClick={() => onKey(key)}
            className={
              isWord
                ? 'font-body text-footer-label flex items-center justify-center disabled:opacity-40'
                : 'font-numeric text-key tabular-nums flex items-center justify-center'
            }
            style={{ ...KEY, ...(isConfirm ? KEY_CONFIRM : undefined) }}
          >
            {FACE[key] ?? key}
          </button>
        );
      })}
    </div>
  );
}
