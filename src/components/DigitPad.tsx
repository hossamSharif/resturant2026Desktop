import type { CSSProperties } from 'react';

/*
 * The digit pad, in the shape feature 003 settled on for PIN entry.
 *
 * ---------------------------------------------------------------------------
 * WHY THIS EXISTS RATHER THAN `Keypad`
 * ---------------------------------------------------------------------------
 * `Keypad` is the MONEY pad: four columns by three, `00` in its own slot, and
 * `تم` as a cell inside the grid. `PinEntry` explains at length why it does not
 * use it — the PIN pad is three by four with a clear key, no `00`, and a
 * confirm that is a full-width button below the grid rather than a cell.
 *
 * The licence code entry has exactly the PIN pad's needs, not the money pad's:
 * digits, a clear, a delete, and a confirm that means "submit what I typed".
 * Building it on `Keypad` put two different pad geometries back to back in one
 * flow — the administrator's PIN on the three-column pad, then the twelve-digit
 * code on the four-column one — which is precisely the muscle-memory break
 * Article XI's "identical geometry" rule exists to prevent.
 *
 * ---------------------------------------------------------------------------
 * WHY IT IS SHARED AND `PinEntry`'s IS NOT (YET)
 * ---------------------------------------------------------------------------
 * `PinEntry` keeps its own copy for now. Reshaping it is a change to sign-in,
 * first run and the administrator prompt at once, and its `data-key` selectors
 * are read by a large part of the suite — not a refactor to land in the same
 * breath as a merge.
 *
 * **This is a known duplicate.** The two pads must stay identical; the moment
 * they differ, the flow this component exists to fix is broken again. Folding
 * `PinEntry` onto this component is the follow-up.
 *
 * The selector contract is `PinEntry`'s, deliberately: `data-region="keypad"`,
 * `data-mode="pin"`, `data-key` on every key, and `data-key="done"` on the
 * confirm — "done" is an affordance, not a position.
 */

/*
 * Three columns of teal keys, `1fr` wide so they fill the card and come out
 * wide and short as the reference draws them. The row height is pinned to
 * `--size-touch-key` so this pad and the money pad stay the same size under a
 * thumb even though they are different components.
 */
const PAD: CSSProperties = {
  gridTemplateColumns: 'repeat(3, 1fr)',
  gridAutoRows: 'var(--size-touch-key)',
  gap: 'var(--space-2)',
};

const PAD_KEY: CSSProperties = {
  backgroundColor: 'var(--color-accent)',
  color: 'var(--color-surface)',
  borderRadius: 'var(--radius-control)',
};

const CONFIRM: CSSProperties = {
  // `--size-touch-key`, not the action floor: it carries `data-key="done"`, so
  // the suite holds it to the KEY floor along with every digit above it, and
  // the reference draws it at the height of a pad row.
  blockSize: 'var(--size-touch-key)',
  borderRadius: 'var(--radius-control)',
  backgroundColor: 'var(--color-accent)',
  color: 'var(--color-surface)',
};

/*
 * `مسح` and `حذف` are WORDS.
 *
 * `⌫` is a glyph, a glyph is an icon, and no icon-only control is admitted on
 * these screens (FR-098, SC-029). A glyph the shipped font does not carry is
 * also worse than the word it replaced, and invisible in review on a machine
 * that has it.
 */
const KEYS: { key: string; face: string; word?: boolean }[] = [
  { key: '1', face: '1' },
  { key: '2', face: '2' },
  { key: '3', face: '3' },
  { key: '4', face: '4' },
  { key: '5', face: '5' },
  { key: '6', face: '6' },
  { key: '7', face: '7' },
  { key: '8', face: '8' },
  { key: '9', face: '9' },
  { key: 'clear', face: 'مسح', word: true },
  { key: '0', face: '0' },
  { key: 'back', face: 'حذف', word: true },
];

interface DigitPadProps {
  /** `'0'`–`'9'`, `'clear'`, `'back'`. The confirm arrives via `onConfirm`. */
  onKey: (key: string) => void;
  onConfirm: () => void;
  confirmLabel: string;
  /** The confirm is inert until the entry is a valid length. */
  canConfirm: boolean;
  /** `data-action` on the confirm, so a spec can name it. */
  confirmName: string;
}

export function DigitPad({
  onKey,
  onConfirm,
  confirmLabel,
  canConfirm,
  confirmName,
}: DigitPadProps) {
  return (
    <div className="flex w-full flex-col items-stretch" style={{ gap: 'var(--space-4)' }}>
      {/* `dir="ltr"`: a digit layout is read left to right even in an Arabic
          interface. That is a property of numerals, not a physical-direction
          layout choice — the same reason `<Ltr>` isolates its figures. */}
      <div dir="ltr" data-region="keypad" data-mode="pin" className="grid" style={PAD}>
        {KEYS.map(({ key, face, word }) => (
          <button
            key={key}
            type="button"
            data-key={key}
            aria-label={face}
            onClick={() => onKey(key)}
            className={`flex items-center justify-center ${
              word ? 'font-body text-footer-label' : 'font-numeric text-key tabular-nums'
            }`}
            style={PAD_KEY}
          >
            {face}
          </button>
        ))}
      </div>

      <button
        type="button"
        data-key="done"
        data-action={confirmName}
        disabled={!canConfirm}
        aria-disabled={!canConfirm}
        onClick={onConfirm}
        className="font-display text-key flex w-full items-center justify-center disabled:opacity-40"
        style={CONFIRM}
      >
        {confirmLabel}
      </button>
    </div>
  );
}
