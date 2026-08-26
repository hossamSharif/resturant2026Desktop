import type { CSSProperties } from 'react';

import type { OrderLine } from '../lib/orderReducer';
import { OrderEmptyState } from './OrderEmptyState';
import { OrderLineRow } from './OrderLineRow';

/*
 * The order panel's title and its scrolling line list (FR-014, FR-024).
 *
 * The panel's own grid tracks are declared by TillScreen, not here — the
 * footer and payment area must be reserved by the frame rather than by this
 * component's content, which is what makes SC-003 structural. This component
 * owns only the title row and independent scroll container ②.
 */

const TITLE: CSSProperties = {
  blockSize: 'var(--size-panel-title-block)',
  paddingInline: 'var(--space-5)',
};

interface OrderPanelProps {
  lines: OrderLine[];
  onIncrement: (itemId: string) => void;
  onDecrement: (itemId: string) => void;
  /** Story 7, Ruling B. Optional so a spec may mount the list read-only. */
  onRemove?: (itemId: string) => void;
}

interface OrderPanelTitleProps {
  /** Number of distinct lines, not total quantity — it counts rows, not items. */
  count: number;
  /**
   * T167 — opens the discount interruption (FR-049).
   *
   * **This is where an order-level action belongs.** A discount applies to the
   * whole order, and this row is the order's own header — the only place in
   * the panel that is about the order rather than about a line, a figure, or
   * the payment.
   *
   * It landed here after `touch-targets.spec.ts` rejected the first attempt in
   * the panel footer, where the three figure rows leave about 30 dots each and
   * a button came out at half the touch floor. The title track was raised from
   * 44 to `--size-touch-action` to hold a real target, which also fixed a
   * latent overflow: `FormKit`'s `ScreenTitle` uses the same token and has been
   * putting 60-tall actions in a 44-tall track on every administrative screen
   * since Story 2.
   *
   * Absent when the order is empty — discounting nothing is not something a
   * cashier means to do, and `discountRefusal` refuses it anyway.
   */
  onEditDiscount?: () => void;
}

export function OrderPanelTitle({ count, onEditDiscount }: OrderPanelTitleProps) {
  return (
    <div
      className="flex items-center justify-between"
      style={TITLE}
      data-region="panel-title"
    >
      <h1 className="font-display text-tab text-ink">الطلب</h1>

      <div className="flex items-center" style={{ gap: 'var(--space-4)' }}>
        {/*
          * Text, on the raised panel, with no field — the quiet action
          * treatment from §A.3 Change 1. The discount is not the thing a
          * cashier reaches for at speed, and giving it a plate would put a
          * second near-black block in a panel whose one plate is `أتمم البيع`.
          */}
        {onEditDiscount ? (
          <button
            type="button"
            data-action="open-discount"
            onClick={onEditDiscount}
            className="font-display text-footer-label whitespace-nowrap"
            style={{
              /*
               * A BUTTON, and it looks like one now.
               *
               * It used to be muted text on the raised panel — the quiet action
               * treatment from §A.3 Change 1, on the reasoning that a discount
               * is not what a cashier reaches for at speed and that giving it a
               * plate would put a second near-black block beside `أتمم البيع`.
               *
               * The first half of that still holds and the second no longer
               * does: the settle action moved to its own row at the block-end
               * of the payment area (Ruling C), so there is nothing here for a
               * plate to compete with. What the quiet treatment actually
               * produced was a control that did not read as a control at all —
               * a word in the title row that a cashier had no reason to think
               * was pressable.
               *
               * So it takes the accent as a TINT rather than a fill:
               * `--color-primary-tint` carries `--color-ink`, which makes it
               * unmistakably a button while leaving the solid teal to the one
               * action that completes a sale.
               */
              blockSize: 'var(--register-button-block)',
              paddingInline: 'var(--space-4)',
              borderRadius: 'var(--radius-control)',
              backgroundColor: 'var(--color-primary-tint)',
              color: 'var(--color-ink)',
            }}
          >
            خصم
          </button>
        ) : null}

        {/* The line count, in the same register as the category tile counts, so
          * the two read as one idea rather than two decorations. Rendered even at
          * zero: a figure that appears and disappears is a figure that moves its
          * neighbour, and the title track is fixed (FR-015). */}
        <span
          data-figure="line-count"
          className="font-numeric text-tab-count tabular-nums text-ink-muted"
        >
          {count}
        </span>
      </div>
    </div>
  );
}

export function OrderLineList({
  lines,
  onIncrement,
  onDecrement,
  onRemove,
}: OrderPanelProps) {
  return (
    <div
      className="flex flex-col overflow-y-auto overflow-x-hidden"
      style={{ gap: 'var(--space-2)' }}
      data-region="line-list"
    >
      {lines.length === 0 ? (
        <OrderEmptyState />
      ) : (
        lines.map((line) => (
          <OrderLineRow
            key={line.itemId}
            line={line}
            onIncrement={onIncrement}
            onDecrement={onDecrement}
            onRemove={onRemove}
          />
        ))
      )}
    </div>
  );
}
