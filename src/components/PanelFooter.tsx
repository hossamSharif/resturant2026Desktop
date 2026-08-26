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
 * Layout: see the note on `ROWS`. The labels take the inline-start edge and the
 * figures the inline-end, which is the same pair of edges the order lines above
 * use — so the three summary figures fall in the same column as the line totals
 * they add up.
 */

const FOOTER: CSSProperties = {
  blockSize: 'var(--size-panel-footer-block)',
  paddingBlock: 'var(--space-3)',
  paddingInline: 'var(--space-5)',
};

/*
 * Label at the inline-start, figure at the inline-end, across the panel's full
 * width — the same two edges every order line above already uses.
 *
 * This reverses finding A-2's fix, and the reason is that A-2 solved the wrong
 * problem. It observed that a label at one edge and its figure at the other is
 * a long way for the eye to travel, and packed the pair together at the
 * inline-end. That did shorten the journey — and it broke the COLUMN: the item
 * names above sit at the inline-start and their totals at the inline-end, so a
 * totals block packed to one side left `المجموع` floating in the middle of the
 * panel under nothing, and the three figures no longer lined up with the line
 * totals they are the sum of.
 *
 * Alignment down a shared edge is what makes a column of figures readable, and
 * it is worth more than the travel A-2 was measuring. `1fr max-content` gives
 * the labels the start edge and pins every figure — line totals and summary
 * alike — to the same inline-end rule.
 */
const ROWS: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: '1fr max-content',
  columnGap: 'var(--space-5)',
  rowGap: 'var(--space-1)',
  alignItems: 'baseline',
};

/*
 * T167 — the discount trigger is NOT here, and that is a correction.
 *
 * The first build made the `الخصم` label itself a button, on the reasoning
 * that the row a cashier is already looking at is the natural affordance. It
 * is, and it was still wrong: the footer holds three rows inside a fixed
 * `--size-panel-footer-block`, so each row is about 30 tall and the button
 * came out at less than half the 60 touch floor.
 *
 * `touch-targets.spec.ts` caught it — *"controls below the floor: الخصم"* —
 * which is exactly the catch-all case that spec describes itself as
 * existing for: a control added later without a size.
 *
 * The trigger moved to `OrderPanelTitle`, which is the order's own header and
 * a track that can hold a real target. This file went back to being three
 * figures and nothing else (FR-026).
 */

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
        <span className="font-body text-footer-label text-start text-ink-muted">المجموع</span>
        <Amount
          minor={subtotal}
          data-figure="subtotal"
          className="text-footer-amount text-end text-ink"
        />

        <span className="font-body text-footer-label text-start text-ink-muted">الخصم</span>
        <Amount
          minor={discount}
          data-figure="discount"
          className="text-footer-amount text-end text-ink"
        />

        <span className="font-body text-footer-label text-start text-ink">الإجمالي</span>
        <Amount
          minor={total}
          data-figure="total"
          className="text-total text-end text-ink"
        />
      </div>
    </div>
  );
}
