import type { CSSProperties } from 'react';

import { Keypad } from './Keypad';

/*
 * PIN entry (FR-029, FR-032, design-plan-002.md §3.2 / §B.1.5 — Pass B,
 * APPROVED 2026-08-15).
 *
 * The masked display plus the pad in PIN mode. Used by the first-run wizard,
 * the sign-in screen, and the administrator authorization prompt — one
 * component, because a PIN entered three different ways is three different
 * things to get wrong.
 *
 * ---------------------------------------------------------------------------
 * REBUILT TO `design/reference/login.png` (Ruling E, completed)
 * ---------------------------------------------------------------------------
 * The mock sets this as one card: the person's initial on a teal disc, their
 * name and role under it, the heading, a bordered field carrying the entered
 * dots, a three-column pad of teal keys, and a full-width `تسجيل الدخول` at the
 * foot.
 *
 * **The slots are dots inside a field now, not free-standing squares.** The old
 * note argued a dot "does not read at arm's length on a cheap panel" — true of
 * a dot alone on a wide ground, and not true of one inside a bordered field
 * that says where to look. The field is what the mock draws and it is also what
 * makes the marks legible: they are collected in a box rather than floating.
 *
 * **Six slots are still always rendered**, occupied or not, so entering a digit
 * does not resize the field or move the pad beneath it (FR-099). The maximum is
 * six (FR-029), so six slots is the fixed track — the same "reserve the track,
 * never let content size it" technique the order panel uses.
 *
 * ---------------------------------------------------------------------------
 * WHY THE PAD IS LOCAL AND NOT `Keypad`
 * ---------------------------------------------------------------------------
 * `Keypad` is the MONEY pad: four columns by three, `00` in its own slot, and a
 * `data-key` contract that feature 001's suite depends on. The mock's PIN pad
 * is three by four with a clear key and no `00`, and its confirm is a button
 * below the grid rather than a cell inside it.
 *
 * Reshaping the shared component to serve both would have meant a `mode` prop
 * deciding the grid, the key set AND the confirm's position — a second
 * component wearing the first one's name, and every change to one of them a
 * risk to the other. The money pad is untouched.
 *
 * What IS kept is the selector contract, because that is what the suite reads:
 * `[data-region="keypad"]` on the grid, `[data-region="pin"]` on the field,
 * `data-key` on every key, and `data-key="done"` on the confirm — which is now
 * the full-width button. "Done" is an affordance, not a position.
 */

export const MIN_PIN_LEN = 4;
export const MAX_PIN_LEN = 6;

const SLOTS = Array.from({ length: MAX_PIN_LEN }, (_, i) => i);

/** The field the dots sit in — the well treatment every other entry uses. */
const FIELD: CSSProperties = {
  blockSize: 'var(--size-touch-action)',
  paddingInline: 'var(--space-4)',
  gap: 'var(--space-3)',
  backgroundColor: 'var(--color-surface)',
  borderRadius: 'var(--radius-control)',
  borderWidth: 'var(--size-hairline)',
  borderStyle: 'solid',
  borderColor: 'var(--color-hairline)',
};

const SLOT: CSSProperties = {
  inlineSize: 'var(--space-3)',
  blockSize: 'var(--space-3)',
  borderRadius: 'var(--radius-pill)',
};

/** The identity block the mock puts at the top of the card. */
const DISC: CSSProperties = {
  inlineSize: 'var(--size-avatar)',
  blockSize: 'var(--size-avatar)',
  borderRadius: 'var(--radius-pill)',
  backgroundColor: 'var(--color-accent)',
  color: 'var(--color-surface)',
};

/*
 * The pad: three columns of teal keys.
 *
 * `1fr` columns rather than a fixed key width, so the keys fill the card and
 * come out wide and short as the mock draws them. The ROW height is pinned to
 * `--size-touch-key` — Ruling C kept that floor for the money pad and it costs
 * nothing to honour here, so the two pads stay the same size under a thumb even
 * though they are different components.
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

/*
 * A filled slot takes the ACCENT, not the ink plate (T060).
 *
 * The filled slot is the only feedback a PIN gives — nothing echoes the digit —
 * so it is the one mark on the screen that has to be unmistakable at a glance.
 * The teal is now this application's mark for "this is on, this is chosen", and
 * a PIN slot is exactly that.
 */
const FILLED: CSSProperties = {
  ...SLOT,
  backgroundColor: 'var(--color-accent)',
};

/**
 * An empty slot is a hollow square — a --size-cat-edge edge, no fill. Not a
 * lighter grey square: the edge is the same weight and colour language as every
 * other mark in this system, and it survives the panel.
 */
/*
 * An empty slot is a hollow ring, not an invisible gap.
 *
 * The mock shows only the dots that have been entered, with a caret after them.
 * Rendering nothing for the rest would make the field's contents move as the
 * PIN is keyed, which is the thing the fixed six-slot track exists to prevent —
 * so the unentered slots stay, quietly, as outlines.
 */
const EMPTY: CSSProperties = {
  ...SLOT,
  borderWidth: 'var(--size-hairline)',
  borderStyle: 'solid',
  borderColor: 'var(--color-ink-muted)',
};

/**
 * Apply a PIN-mode key to an entry.
 *
 * Exported and pure so the unit suite can pin the semantics without mounting
 * anything — the same reason the order reducer's `applyKey` lives where it does.
 * `done` is handled by the caller; it is not an entry edit.
 */
export function applyPinKey(entry: string, key: string): string {
  if (key === 'back') return entry.slice(0, -1);
  // The mock's `C`. One press empties the field, where `back` takes one digit —
  // a cashier who has lost track of how many they have keyed wants the first,
  // and counting backspaces to be sure is exactly what they cannot do behind
  // a masked field.
  if (key === 'clear') return '';
  if (!/^[0-9]$/.test(key)) return entry;
  // A leading zero is legitimate in a PIN — unlike an amount, `0421` is a
  // different PIN from `421`, so the order reducer's leading-zero rule must
  // NOT be reused here.
  return (entry + key).slice(0, MAX_PIN_LEN);
}

export const isCompletePin = (entry: string) =>
  entry.length >= MIN_PIN_LEN && entry.length <= MAX_PIN_LEN;

interface PinEntryProps {
  entry: string;
  onEntry: (entry: string) => void;
  onConfirm: () => void;
  /** The heading over the field. e.g. `إدخال رمز PIN` */
  label: string;
  /**
   * The person being verified, shown as the mock's disc and caption.
   *
   * Optional because this component serves three callers and only sign-in has
   * somebody to name: the first-run wizard is setting a PIN for an account it
   * is creating, and the authorization prompt is asking whoever is standing
   * there. Neither has an identity to put at the top of the card.
   */
  identity?: { name: string; role: string };
  /** The confirm's word. `تسجيل الدخول` on sign-in, `تم` everywhere else. */
  confirmLabel?: string;
  /** A refusal or a lockout notice, in place of the hint line. */
  notice?: string;
  noticeTone?: 'muted' | 'alert';
}

export function PinEntry({
  entry,
  onEntry,
  onConfirm,
  label,
  identity,
  confirmLabel = 'تم',
  notice,
  noticeTone = 'muted',
}: PinEntryProps) {
  const complete = isCompletePin(entry);

  const onKey = (key: string) => {
    if (key === 'done') {
      if (complete) onConfirm();
      return;
    }
    onEntry(applyPinKey(entry, key));
  };

  /*
   * The mock's bottom row is `C  0  ⌫`. The two function keys keep their Arabic
   * WORDS rather than taking those glyphs, and that is a font decision as much
   * as a rule one: U+232B is not in the bundled Noto Kufi subset, and it
   * already shipped once as an empty box on the order line's delete before the
   * capture caught it. A glyph the shipped font does not carry is worse than
   * the word it replaced, and invisible in review on a machine that has it.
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

  return (
    <div className="flex w-full flex-col items-stretch" style={{ gap: 'var(--space-4)' }}>
      {identity ? (
        <div className="flex flex-col items-center" style={{ gap: 'var(--space-2)' }}>
          <span
            aria-hidden="true"
            className="font-display text-total flex shrink-0 items-center justify-center"
            style={DISC}
          >
            {identity.name.trim().charAt(0)}
          </span>
          <span
            className="font-body text-footer-label"
            style={{ color: 'var(--color-ink-muted)' }}
          >
            {identity.role} - {identity.name}
          </span>
        </div>
      ) : null}

      <span className="font-display text-card-name text-ink text-center">{label}</span>

      {/* dir="ltr": the slots fill left-to-right, like the digits they stand
        * for, even inside the RTL layout (FR-095). */}
      <div
        dir="ltr"
        data-region="pin"
        data-length={entry.length}
        className="flex items-center justify-center"
        style={FIELD}
        aria-label={label}
      >
        {SLOTS.map((i) => (
          <span
            key={i}
            data-slot={i}
            data-filled={i < entry.length}
            style={i < entry.length ? FILLED : EMPTY}
          />
        ))}
      </div>

      {/* The notice track is always present, so a refusal appearing does not
        * move the keypad under the user's thumb (FR-099). */}
      <span
        className="font-body text-footer-label text-center"
        data-region="pin-notice"
        style={{
          minBlockSize: 'var(--space-6)',
          color:
            noticeTone === 'alert' ? 'var(--color-alert)' : 'var(--color-ink-muted)',
        }}
      >
        {notice ?? ''}
      </span>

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

      {/*
        * The confirm, full width at the foot — the mock's `تسجيل الدخول`.
        *
        * It keeps `data-key="done"` even though it is no longer a cell in the
        * grid: that selector is the suite's name for "the thing that submits a
        * PIN", and moving the affordance is not the same as replacing it.
        */}
      <button
        type="button"
        data-key="done"
        disabled={!complete}
        aria-disabled={!complete}
        onClick={onConfirm}
        className="font-display text-key flex w-full items-center justify-center disabled:opacity-40"
        style={{
          /*
           * `--size-touch-key`, not the action floor.
           *
           * It carries `data-key="done"`, so the suite holds it to the KEY
           * floor along with every digit above it — and that is the right
           * answer rather than an inconvenience: the mock draws this button at
           * the same height as a row of the pad, so honouring the taller floor
           * is also the more faithful rendering. A shorter button under a pad
           * of tall keys reads as an afterthought.
           */
          blockSize: 'var(--size-touch-key)',
          borderRadius: 'var(--radius-control)',
          backgroundColor: 'var(--color-accent)',
          color: 'var(--color-surface)',
        }}
      >
        {confirmLabel}
      </button>
    </div>
  );
}
