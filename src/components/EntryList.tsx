import type { CSSProperties, ReactNode } from 'react';

/*
 * Pass A's list pattern (design-plan-002.md §A.1.0, §A.1.1 — APPROVED
 * 2026-08-15).
 *
 * ---------------------------------------------------------------------------
 * THE UNIT IS AN ENTRY, NOT A ROW
 * ---------------------------------------------------------------------------
 * The reference for these screens is not a database client. It is the price
 * list on the wall and the staff book behind the counter: a small number of
 * entries, each one a physical thing you point at, written large enough to read
 * from where you stand.
 *
 * Three consequences, and each removes a way this could have become a table:
 *
 * 1. An entry is a block of --color-surface-raised sitting on the counter.
 * 2. **The gap IS the rule.** Entries are separated by bare counter showing
 *    through; there is no border, no divider, no hairline. §A.2.1 finding 3 is
 *    explicit that the absence of rules is the only thing holding this design
 *    away from AI-default #3, and a list of records is exactly where the
 *    "row separator" reflex arrives.
 * 3. Every entry carries the --size-cat-edge category mark on its
 *    inline-start — the same
 *    grammar that already ties a category tile to an item card to an order
 *    line. On screens with no category the edge is --color-accent.
 *
 * ---------------------------------------------------------------------------
 * THE DEACTIVATED STATE IS PERMANENT, SO IT IS DESIGNED
 * ---------------------------------------------------------------------------
 * FR-025 means nothing is ever deleted, so **every one of these lists contains
 * deactivated entries forever.** Not an edge case.
 *
 * It is conveyed by a MATERIAL change, not by opacity: the entry drops to the
 * counter tone, so it recedes into the ground instead of sitting on it. A
 * 50%-opacity row is exactly what disappears at arm's length, at an angle,
 * under fluorescent light, on a cheap panel — which is the brief's binding
 * legibility bar.
 *
 * It also carries the WORD `موقوف` (FR-098, SC-029) — not a badge, not a dot,
 * not a strikethrough. **The slot for that word exists in every entry**,
 * occupied or empty, so deactivating one does not move the figures beside it.
 */

const ENTRY: CSSProperties = {
  blockSize: 'var(--size-line-block)',
  paddingInline: 'var(--space-5)',
  gap: 'var(--space-4)',
  backgroundColor: 'var(--color-surface-raised)',
  borderInlineStartWidth: 'var(--size-cat-edge)',
  borderInlineStartStyle: 'solid',
  borderInlineStartColor: 'var(--color-accent)',
};

const ENTRY_INACTIVE: CSSProperties = {
  ...ENTRY,
  backgroundColor: 'var(--color-surface)',
  borderInlineStartColor: 'var(--color-ink-muted)',
};

const STACK: CSSProperties = {
  gap: 'var(--space-2)',
  padding: 'var(--space-5)',
};

/** The fixed slot. Always rendered, so a status change moves nothing. */
const STATUS: CSSProperties = {
  inlineSize: 'var(--size-nav-inline)',
  color: 'var(--color-ink-muted)',
};

export function EntryStack({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col" style={STACK} data-region="entries">
      {children}
    </div>
  );
}

interface EntryProps {
  /** Test hook and identity. */
  name: string;
  /** The primary reading line — a category or item name, a person, an account. */
  label: string;
  /** The secondary figure: an item count, a price, a role, an identifier. */
  detail?: ReactNode;
  isActive: boolean;
  /** The category's own ramp colour, where the entry has one. */
  edgeColor?: string;
  /** Move controls, activate/deactivate, edit — always text (FR-098). */
  children?: ReactNode;
  onSelect?: () => void;
}

export function Entry({
  name,
  label,
  detail,
  isActive,
  edgeColor,
  children,
  onSelect,
}: EntryProps) {
  const style: CSSProperties = {
    ...(isActive ? ENTRY : ENTRY_INACTIVE),
    ...(isActive && edgeColor ? { borderInlineStartColor: edgeColor } : undefined),
  };

  return (
    <div
      className="flex shrink-0 items-center"
      style={style}
      data-entry={name}
      data-active={isActive}
    >
      {/* The name is the tap target where the entry is editable. One line and
        * truncated: an admin list is read by scanning, and a two-line entry
        * destroys the scan (§A.1.1). */}
      <button
        type="button"
        data-control={`open-${name}`}
        onClick={onSelect}
        disabled={!onSelect}
        className="flex min-w-0 flex-1 items-center text-start"
        style={{ blockSize: 'var(--size-touch-action)', gap: 'var(--space-4)' }}
      >
        <span className="font-body text-line truncate text-ink">{label}</span>
      </button>

      <span
        className="font-body text-footer-label shrink-0"
        style={STATUS}
        data-figure={`status-${name}`}
      >
        {isActive ? '' : 'موقوف'}
      </span>

      {detail !== undefined ? (
        <span
          className="font-numeric text-line-amount tabular-nums shrink-0"
          data-figure={`detail-${name}`}
        >
          {detail}
        </span>
      ) : null}

      <div className="flex shrink-0 items-center" style={{ gap: 'var(--space-2)' }}>
        {children}
      </div>
    </div>
  );
}

/**
 * The zero state. A list with nothing in it says what to do next, because an
 * empty screen is an invitation to act rather than a blank.
 */
export function EntryEmpty({ message }: { message: string }) {
  return (
    <div
      data-region="entries-empty"
      className="flex flex-col items-center justify-center"
      style={{ padding: 'var(--space-8)', gap: 'var(--space-3)' }}
    >
      <span className="font-body text-line" style={{ color: 'var(--color-ink-muted)' }}>
        {message}
      </span>
    </div>
  );
}
