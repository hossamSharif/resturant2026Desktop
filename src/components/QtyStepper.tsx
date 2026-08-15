import type { CSSProperties } from 'react';

/*
 * The quantity control, shared by the item card (FR-053) and the order line
 * (FR-022). One component because they are one control: the cashier who learns
 * `أقل` / `أكثر` in the panel must find the same two words on the card.
 *
 * The labels are WORDS, never `+` and `−` (FR-048, SC-015). A glyph is an icon,
 * and nothing on this screen may assume prior knowledge of the software.
 *
 * `stopPropagation` on every button is load-bearing on the card, not defensive
 * tidiness: the card body is itself a button that adds the item (FR-021), so
 * without it a tap on `أكثر` would increment AND add, moving the quantity by
 * two. FR-053 states the requirement; this is where it is met.
 */

const GROUP: CSSProperties = { gap: 'var(--space-2)' };

const KEY: CSSProperties = {
  /*
   * The touch floor is a HEIGHT requirement — Constitution Principle XI states
   * a minimum height for a primary action button, not a minimum square, and
   * SC-008 repeats it as a height. So the block size is pinned to
   * `--size-touch-action` and the inline size follows the word.
   *
   * That distinction is load-bearing in the order panel. The panel narrowed
   * from 520 to 460 in revision 2, and a row has to hold a name, a unit price,
   * two buttons, a quantity and a line total. Pinning the buttons square left
   * the item name 128 of 445 — truncating "شواية لحم ضاني" to "شواية لحم ضا…",
   * which is the one string in the row the cashier actually reads. Letting the
   * words size their own buttons gives the name back roughly a third more room
   * without dropping below any floor.
   */
  blockSize: 'var(--size-touch-action)',
  paddingInline: 'var(--space-4)',
};

interface QtyStepperProps {
  qty: number;
  onIncrement: () => void;
  onDecrement: () => void;
  /** Item name, so each control says which line it changes to a screen reader. */
  label: string;
  /** Card variant sits on a plate and inherits its ink; panel variant does not. */
  tone: 'plate' | 'panel';
  /**
   * The `data-figure` name for the quantity.
   *
   * The order line keeps `qty`, which the selector contract already promised
   * and a dozen specs already read. The item card takes `card-qty` instead:
   * FR-053 put a second quantity on screen for every visible card, and reusing
   * one name would turn `[data-figure="qty"]` from a unique locator into a
   * twenty-nine-way ambiguity.
   */
  figureName: 'qty' | 'card-qty';
  /**
   * T092 — a sold-out item (FR-022). Both controls go inert, because the
   * stepper is a second way onto the order and disabling only the card would
   * leave it open.
   */
  disabled?: boolean;
}

export function QtyStepper({
  qty,
  onIncrement,
  onDecrement,
  label,
  tone,
  figureName,
  disabled = false,
}: QtyStepperProps) {
  // On a plate the colour is INHERITED from the slot, which sets `--cat-ink`
  // for the whole card. Naming it here would need an arbitrary value, and
  // arbitrary values are how a colour escapes theme.css (FR-007, enforced by
  // the token-system ESLint rule).
  const face = tone === 'plate' ? '' : 'text-ink';

  const button = (
    text: string,
    onClick: () => void,
    control: string,
    disabled = false,
  ) => (
    <button
      type="button"
      data-control={control}
      aria-label={`${text} ${label}`}
      disabled={disabled}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
      // Pointer-down too: the card's own handler must not fire on the press
      // that precedes the click.
      onPointerDown={(event) => event.stopPropagation()}
      className={`font-body text-footer-label flex items-center justify-center disabled:opacity-40 ${face}`}
      style={KEY}
    >
      {text}
    </button>
  );

  return (
    <div className="flex items-center justify-between" style={GROUP}>
      {button('أقل', onDecrement, 'decrement', disabled || qty === 0)}
      {/* Fixed minimum width and tabular figures: going from 9 to 10 must not
        * widen this cell and shove the two buttons sideways (FR-015). */}
      <span
        data-figure={figureName}
        className={`font-numeric text-line-amount min-w-6 text-center tabular-nums ${face}`}
      >
        {qty}
      </span>
      {button('أكثر', onIncrement, 'increment', disabled)}
    </div>
  );
}
