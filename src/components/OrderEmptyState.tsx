import type { CSSProperties } from 'react';

/*
 * The empty order (FR-025, SC-003).
 *
 * A designed state, not an error and not a loading state. It occupies the
 * identical footprint of a populated line list, because it sits in the same
 * fixed grid track — the footer and payment area below it cannot move whether
 * this is on screen or ten line rows are.
 *
 * The copy is an invitation to act, per the brief: it names what to do, in the
 * words staff use, and it does not apologise for being empty.
 */

const EMPTY: CSSProperties = {
  gap: 'var(--space-3)',
  padding: 'var(--space-6)',
};

export function OrderEmptyState() {
  return (
    <div
      data-region="order-empty"
      className="flex h-full w-full flex-col items-center justify-center text-center"
      style={EMPTY}
    >
      <p className="font-display text-tab text-ink">ابدأ الطلب</p>
      <p className="font-body text-footer-label text-ink-muted">
        اضغط على أي صنف
      </p>
    </div>
  );
}
