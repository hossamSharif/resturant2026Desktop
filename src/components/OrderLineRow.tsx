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
 * ---------------------------------------------------------------------------
 * THE COMPOSITION, AND WHY THE LINE TOTAL MOVED
 * ---------------------------------------------------------------------------
 *
 *      ┌───────────────────────────────────────────────┐
 *      │ ┌───┐              شيش طاووق                  │
 *      │ │ + │  2                                 ┌───┐│
 *      │ │ − │       ٣٬٠٠٠ للواحد        ٣٬٠٠٠   │ × ││
 *      │ └───┘                                    └───┘│
 *      └───────────────────────────────────────────────┘
 *        stepper          name column            delete
 *         fixed             flexible              fixed
 *
 * The row used to run five things across ONE line — name, unit price, stepper,
 * quantity and line total — and `--size-panel-inline` is 460 at its widest. The
 * old comment here recorded the consequence: every unit spent anywhere else
 * came out of the item name, which is the one string in this row a cashier
 * actually reads.
 *
 * Story 7 adds a sixth thing (the delete, Ruling B), which that arrangement had
 * no room for at all. So the row is now two COLUMNS rather than one line: the
 * fixed controls sit at the two edges, and the name column between them stacks
 * the name over its two figures. The name gets the column's full width instead
 * of the remainder after four fixed neighbours — roughly half the panel's width against the
 * third it had before — so the name is wider NOW, with a delete control in
 * the row, than it was before either existed.
 *
 * The line total moving onto the second line is the trade that buys that. It
 * stays inline-end aligned and the name column is a fixed width, so the totals
 * still stack in one vertical line down the panel — the eye finds them in the
 * same place on every row, which is what mattered about the edge (finding A-2).
 *
 * Row height is fixed rather than content-driven, and the row does not shrink.
 * A line whose name wraps must not become taller than its neighbour, or the
 * rows below it move when a quantity changes — which is FR-015.
 *
 * The `--size-cat-edge` edge in the category colour is what ties the panel back
 * to the grid's colour grammar — it is the same `--cat` var the tab and the
 * card use — and it is also the row separator, since §0 bans hairline rules.
 * Gate 2 item 3 signed it off as a difference from the reference; it is not
 * quietly "corrected" here.
 */

const ROW: CSSProperties = {
  blockSize: 'var(--size-line-block)',
  paddingBlock: 'var(--space-2)',
  // Tighter than the panel's other rows on purpose: this row carries six
  // pieces of information across the width `--size-panel-inline` allows, and
  // every unit spent on padding comes out of the item name (FR-022, FR-040).
  paddingInline: 'var(--space-3)',
  gap: 'var(--space-3)',
  borderInlineStartWidth: 'var(--size-cat-edge)',
  borderInlineStartStyle: 'solid',
  borderInlineStartColor: 'var(--cat)',
  // What the confirm flash flashes: the line's own category colour, so the
  // colour that identified the card the cashier tapped is the colour that
  // acknowledges the tap. Read by the @keyframes in theme.css.
  '--confirm-flash-color': 'var(--cat)',
} as CSSProperties;

/*
 * The delete control (Ruling B).
 *
 * The quiet treatment, not the alert one. `--color-alert` is spent on the
 * change window going short — the one figure on this screen that must stop a
 * cashier mid-motion — and a red button on every order line would spend it
 * thirty times a shift on something that is not an emergency. Removing a line
 * from an uncommitted order destroys nothing: the item is still two taps away
 * on the grid behind it.
 *
 * `--size-glyph-key` square, which is exactly the box the stepper's keys take.
 * Three controls in one row at three different sizes would read as three
 * unrelated things.
 */
const DELETE: CSSProperties = {
  blockSize: 'var(--size-glyph-key)',
  inlineSize: 'var(--size-glyph-key)',
  borderRadius: 'var(--radius-control)',
  backgroundColor: 'var(--color-surface)',
  borderWidth: 'var(--size-hairline)',
  borderStyle: 'solid',
  borderColor: 'var(--color-hairline)',
  color: 'var(--color-ink-muted)',
};

interface OrderLineRowProps {
  line: OrderLine;
  onIncrement: (itemId: string) => void;
  onDecrement: (itemId: string) => void;
  /** Ruling B. Optional so a spec may still mount the panel read-only. */
  onRemove?: (itemId: string) => void;
}

export function OrderLineRow({
  line,
  onIncrement,
  onDecrement,
  onRemove,
}: OrderLineRowProps) {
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
      {/* Quantity controls — fixed size, never squeezed. The same component the
        * item card uses (FR-053), because they are the same control: a cashier
        * who learns the pair in the panel must find it on the card too. */}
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

      {/* The name column — the only part allowed to be squeezed, and now the
        * only thing competing for this width. */}
      <div className="flex min-w-0 flex-1 flex-col justify-center">
        <span className="font-body text-line truncate text-ink">{line.name}</span>
        <span className="flex items-baseline justify-between" style={{ gap: 'var(--space-3)' }}>
          {/* The unit price, so a cashier can see WHY the line total is what it
            * is without dividing in their head. */}
          <span className="font-body text-footer-label text-ink-muted truncate">
            <Amount minor={line.unitPriceMinor} />
          </span>
          <Amount
            minor={lineTotalMinor(line)}
            data-figure="line-total"
            className="text-line-amount shrink-0 text-ink"
          />
        </span>
      </div>

      {onRemove ? (
        <button
          type="button"
          data-control="remove-line"
          // Ruling A's marker — see QtyStepper. The scan in
          // `text-labels.spec.ts` exempts it and asserts the label below.
          data-glyph="ruling-a"
          aria-label={`احذف ${line.name} من الطلب`}
          onClick={() => onRemove(line.itemId)}
          className="flex shrink-0 items-center justify-center"
          style={DELETE}
        >
          {/*
            * U+00D7 MULTIPLICATION SIGN, not a trash can and not U+232B.
            *
            * Not a trash can because the trash can is the convention this
            * application's own brief singles out as a word the reader has to
            * guess — `text-labels.spec.ts` names it in as many words. This mark
            * is not a metaphor for a filing system; it is the standard "take
            * this one off the list" sign.
            *
            * Not U+232B ERASE TO THE LEFT, which was the first choice and
            * rendered as TOFU on the till: the bundled Rubik subset does not
            * carry it, so the button showed an empty box. A glyph the shipped
            * font does not have is worse than the word it replaced, and it is
            * invisible in review because the reviewer's system font has it.
            * U+00D7 is Latin-1 and every weight of the subset carries it.
            */}
          <span aria-hidden="true">×</span>
        </button>
      ) : null}
    </div>
  );
}
