import type { CSSProperties } from 'react';

import type { OrderState } from '../lib/orderReducer';
import { appliedDiscountMinor, subtotalMinor, totalMinor } from '../lib/orderReducer';
import { Amount } from './Amount';

/*
 * Subtotal, discount, total (FR-026).
 *
 * Three distinct figures, all rendered through <Amount> — no component on this
 * screen formats an amount itself.
 *
 * The discount is the **display-only fixture value**. There is no entry, no
 * calculation, and no authorization here: that is Constitution Principle VIII's
 * territory and a later feature's (spec Assumptions). It appears because the
 * cashier needs to see it, not because this feature can change it.
 *
 * The whole footer lives inside the reserved `--size-panel-footer-block` track,
 * so none of these three rows can push the payment area down.
 *
 * There is no tax row. The reference screenshot carries one; this restaurant
 * does not, and FR-026 fixes the footer at exactly three figures.
 *
 * Layout answers finding A-2 of the revision 1 post-build critique: the old
 * footer pushed each label to the inline-start edge and its figure to the
 * inline-end, almost the full panel apart, which asks the eye to travel a long
 * way for figures read in a hurry. The rows are now a two-column block packed to
 * the inline-end, so the labels sit beside their figures and all three figures
 * still align on the edge where the eye already looks for them.
 */

const FOOTER: CSSProperties = {
  blockSize: 'var(--size-panel-footer-block)',
  paddingBlock: 'var(--space-3)',
  paddingInline: 'var(--space-5)',
};

const ROWS: CSSProperties = {
  display: 'grid',
  // Label, then figure. Both columns sized to their content and the whole block
  // packed toward the figures, rather than the two being pushed apart.
  gridTemplateColumns: 'max-content max-content',
  justifyContent: 'end',
  columnGap: 'var(--space-8)',
  alignItems: 'baseline',
};

interface PanelFooterProps {
  state: OrderState;
}

export function PanelFooter({ state }: PanelFooterProps) {
  const subtotal = subtotalMinor(state);
  const discount = appliedDiscountMinor(state);
  const total = totalMinor(state);

  return (
    <div
      data-region="panel-footer"
      className="flex flex-col justify-center"
      style={FOOTER}
    >
      <div style={ROWS}>
        <span className="font-body text-footer-label text-end text-ink-muted">المجموع</span>
        <Amount
          minor={subtotal}
          quietMarker
          data-figure="subtotal"
          className="text-footer-amount text-end text-ink"
        />

        <span className="font-body text-footer-label text-end text-ink-muted">الخصم</span>
        <Amount
          minor={discount}
          quietMarker
          data-figure="discount"
          className="text-footer-amount text-end text-ink"
        />

        <span className="font-body text-footer-label text-end text-ink">الإجمالي</span>
        <Amount
          minor={total}
          quietMarker
          data-figure="total"
          className="text-total text-end text-ink"
        />
      </div>
    </div>
  );
}
