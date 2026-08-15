import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';

import type { OrderLine } from '../lib/orderReducer';
import { lineTotalMinor } from '../lib/orderReducer';
import { categoryVars } from '../lib/categoryStyle';
import { Amount } from './Amount';
import { QtyStepper } from './QtyStepper';

/*
 * One line of the order (FR-015, FR-022, FR-023, FR-048, SC-015).
 *
 * The quantity controls carry WORDS, not `+` and `−`. A glyph is an icon, and
 * FR-048 admits no icon-only control: staff turnover is high and nothing here
 * may assume prior knowledge of the software (design-plan.md §5, §6.4).
 *
 * The `--size-cat-edge` edge in the category colour is what ties the panel back
 * to the grid's colour grammar — it is the same `--cat` var the tab and the
 * card use — and it is also the row separator, since §0 bans hairline rules.
 *
 * Row height is fixed rather than content-driven, and the row does not shrink.
 * A line whose name wraps must not become taller than its neighbour, or the
 * rows below it move when a quantity changes — which is FR-015.
 */

const ROW: CSSProperties = {
  blockSize: 'var(--size-line-block)',
  paddingBlock: 'var(--space-3)',
  // Tighter than the panel's other rows on purpose: this row carries five
  // pieces of information across the width `--size-panel-inline` allows, and
  // every unit spent on padding comes out of the item name (FR-022, FR-040).
  paddingInline: 'var(--space-4)',
  gap: 'var(--space-3)',
  borderInlineStartWidth: 'var(--size-cat-edge)',
  borderInlineStartStyle: 'solid',
  borderInlineStartColor: 'var(--cat)',
  // What the confirm flash flashes: the line's own category colour, so the
  // colour that identified the card the cashier tapped is the colour that
  // acknowledges the tap. Read by the @keyframes in theme.css.
  '--confirm-flash-color': 'var(--cat)',
} as CSSProperties;

interface OrderLineRowProps {
  line: OrderLine;
  onIncrement: (itemId: string) => void;
  onDecrement: (itemId: string) => void;
}

export function OrderLineRow({ line, onIncrement, onDecrement }: OrderLineRowProps) {
  /*
   * The one animation in this design (design-plan.md §5 FR-047): the row
   * flashes its category colour when its quantity changes, for 140ms, and is
   * over. It confirms a tap the cashier already made — nothing here runs on
   * load and nothing runs at rest (FR-035, SC-016, asserted by T072).
   *
   * The class is removed on `animationend` rather than by a timer, so the next
   * quantity change re-adds it and the animation restarts. The row is NOT
   * remounted to restart it: a remount would drop keyboard focus from the very
   * button that was just pressed (FR-033).
   *
   * Whether it animates at all is decided entirely in CSS — the rule lives
   * inside `@media (prefers-reduced-motion: no-preference)`. This class is
   * inert under reduced motion, which is why suppression needs no branch here.
   */
  const [confirming, setConfirming] = useState(false);
  useEffect(() => setConfirming(true), [line.qty]);

  return (
    <div
      data-line={line.itemId}
      data-confirming={confirming}
      onAnimationEnd={() => setConfirming(false)}
      className={`flex shrink-0 items-center${confirming ? ' motion-confirm' : ''}`}
      style={{ ...categoryVars(line.categoryId), ...ROW }}
    >
      {/* Name and unit price — the only part allowed to be squeezed. */}
      <div className="flex min-w-0 flex-1 flex-col justify-center">
        <span className="font-body text-line truncate text-ink">{line.name}</span>
        <span className="font-body text-footer-label text-ink-muted">
          <Amount minor={line.unitPriceMinor} quietMarker />
        </span>
      </div>

      {/* Quantity controls — fixed size, never squeezed. The same component the
        * item card uses (FR-053), because they are the same control: a cashier
        * who learns أقل / أكثر in the panel must find those two words on the
        * card, not a second vocabulary. */}
      <div className="shrink-0">
        <QtyStepper
          qty={line.qty}
          label={line.name}
          tone="panel"
          figureName="qty"
          onIncrement={() => onIncrement(line.itemId)}
          onDecrement={() => onDecrement(line.itemId)}
        />
      </div>

      <Amount
        minor={lineTotalMinor(line)}
        quietMarker
        data-figure="line-total"
        className="text-line-amount shrink-0 text-ink"
      />
    </div>
  );
}
