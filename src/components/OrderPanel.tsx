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
}

interface OrderPanelTitleProps {
  /** Number of distinct lines, not total quantity — it counts rows, not items. */
  count: number;
}

export function OrderPanelTitle({ count }: OrderPanelTitleProps) {
  return (
    <div
      className="flex items-baseline justify-between"
      style={TITLE}
      data-region="panel-title"
    >
      <h1 className="font-display text-tab text-ink">الطلب</h1>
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
  );
}

export function OrderLineList({ lines, onIncrement, onDecrement }: OrderPanelProps) {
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
          />
        ))
      )}
    </div>
  );
}
