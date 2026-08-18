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
 * **Filled and empty squares, not asterisks and not dots.** A dot at token
 * scale does not
 * read at arm's length on a cheap panel under fluorescent light, which is the
 * brief's binding legibility bar. A square sized from --space-6 does.
 *
 * **Six slots are always rendered**, occupied or not, so entering a digit does
 * not resize the field or move the pad beneath it (FR-099). The maximum is six
 * (FR-029), so six slots is the fixed track — the same "reserve the track,
 * never let content size it" technique the order panel uses.
 */

export const MIN_PIN_LEN = 4;
export const MAX_PIN_LEN = 6;

const SLOTS = Array.from({ length: MAX_PIN_LEN }, (_, i) => i);

const SLOT: CSSProperties = {
  inlineSize: 'var(--space-6)',
  blockSize: 'var(--space-6)',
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
const EMPTY: CSSProperties = {
  ...SLOT,
  borderWidth: 'var(--size-cat-edge)',
  borderStyle: 'solid',
  borderColor: 'var(--color-ink-muted)',
  borderRadius: 'var(--radius-control)',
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
  /** Shown above the squares. e.g. `الرقم السري — حسن` */
  label: string;
  /** A refusal or a lockout notice, in place of the hint line. */
  notice?: string;
  noticeTone?: 'muted' | 'alert';
}

export function PinEntry({
  entry,
  onEntry,
  onConfirm,
  label,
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

  return (
    <div className="flex flex-col items-center" style={{ gap: 'var(--space-5)' }}>
      <span
        className="font-body text-footer-label"
        style={{ color: 'var(--color-ink-muted)' }}
      >
        {label}
      </span>

      {/* dir="ltr": the squares fill left-to-right, like the digits they stand
        * for, even inside the RTL layout (FR-095). */}
      <div
        dir="ltr"
        data-region="pin"
        data-length={entry.length}
        className="flex"
        style={{ gap: 'var(--space-3)' }}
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
        className="font-body text-footer-label"
        data-region="pin-notice"
        style={{
          minBlockSize: 'var(--space-6)',
          color:
            noticeTone === 'alert' ? 'var(--color-alert)' : 'var(--color-ink-muted)',
        }}
      >
        {notice ?? ''}
      </span>

      <Keypad mode="pin" onKey={onKey} canConfirm={complete} />
    </div>
  );
}
