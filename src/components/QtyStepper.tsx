import type { CSSProperties } from 'react';

/*
 * The quantity control, shared by the item card (FR-053) and the order line
 * (FR-022). One component because they are one control: the cashier who learns
 * `أقل` / `أكثر` in the panel must find the same two words on the card.
 *
 * ---------------------------------------------------------------------------
 * THE LABELS ARE WORDS, AND THE REFERENCE'S ARE NOT
 * ---------------------------------------------------------------------------
 * The reference sets this control as `−  0  ⊕`, with the plus a filled teal
 * circle. We keep its SHAPE — a quiet decrement, the figure between, an
 * accented increment — and replace its glyphs with words, because FR-020 and
 * FR-048 forbid an icon-only control anywhere in this application and SC-015
 * asserts it. Nothing here may assume prior knowledge of the software, and `−`
 * is prior knowledge.
 *
 * That is a difference from the reference, it is a real one, and it is recorded
 * as such in the Story 2 comparison rather than waved through: the exclusion
 * list does not cover it, and a requirement outranking the reference is not the
 * same thing as the difference not existing.
 *
 * ---------------------------------------------------------------------------
 * WHY THE INCREMENT IS THE ACCENTED ONE
 * ---------------------------------------------------------------------------
 * The reference accents its plus and leaves its minus quiet, and that ordering
 * is right for the same reason here: adding is the frequent, forward action and
 * removing is the correction. The accent is `--color-accent` carrying white,
 * which is the pairing `--color-accent` was contrast-corrected against.
 *
 * `stopPropagation` on every button is load-bearing on the card, not defensive
 * tidiness: the card body is itself a button that adds the item (FR-021), so
 * without it a tap on `أكثر` would increment AND add, moving the quantity by
 * two. FR-053 states the requirement; this is where it is met.
 */

const GROUP: CSSProperties = { gap: 'var(--space-2)' };

const KEY: CSSProperties = {
  /*
   * The touch floor is a HEIGHT requirement — Constitution Principle XI-a
   * states a minimum height for a primary action button, not a minimum square,
   * and SC-008 repeats it as a height. So the block size is pinned to
   * `--register-button-block` and the inline size follows the word.
   *
   * `--register-button-block` rather than `--size-touch-action`: the control is
   * one component serving both registers, and it must not carry the till's
   * floor into the admin screens at the reference's density (FR-016). The till
   * block sets that variable to the XI-a floor, so it is met where it applies.
   *
   * That distinction is load-bearing in the order panel. The panel holds a
   * name, a unit price, two buttons, a quantity and a line total across one
   * fixed track. Pinning the buttons square truncated `شواية لحم ضاني` — the one string in
   * the row the cashier actually reads. Letting the words size their own
   * buttons gives the name back roughly a third more room without dropping
   * below any floor.
   */
  blockSize: 'var(--register-button-block)',
  paddingInline: 'var(--register-control-pad)',
  borderRadius: 'var(--radius-control)',
};

const QUIET: CSSProperties = {
  ...KEY,
  backgroundColor: 'var(--color-surface)',
  borderWidth: 'var(--size-hairline)',
  borderStyle: 'solid',
  borderColor: 'var(--color-hairline)',
};

const ACCENT: CSSProperties = {
  ...KEY,
  backgroundColor: 'var(--color-accent)',
  color: 'var(--color-surface)',
};

interface QtyStepperProps {
  qty: number;
  onIncrement: () => void;
  onDecrement: () => void;
  /** Item name, so each control says which line it changes to a screen reader. */
  label: string;
  /**
   * Which surface the control sits on. `panel` is the ordinary case — a card or
   * the order panel, both raised near-white. `plate` is retained for a control
   * sitting directly on a category tint, where the foreground is inherited from
   * the tint's paired ink rather than named here.
   */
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
    style: CSSProperties,
    tint: string,
    isDisabled: boolean,
  ) => (
    <button
      type="button"
      data-control={control}
      aria-label={`${text} ${label}`}
      disabled={isDisabled}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
      // Pointer-down too: the card's own handler must not fire on the press
      // that precedes the click.
      onPointerDown={(event) => event.stopPropagation()}
      className={`font-body text-footer-label flex items-center justify-center disabled:opacity-40 ${tint}`}
      style={style}
    >
      {text}
    </button>
  );

  return (
    <div className="flex items-center justify-between" style={GROUP}>
      {button('أقل', onDecrement, 'decrement', QUIET, face, disabled || qty === 0)}
      {/* Fixed minimum width and tabular figures: going from 9 to 10 must not
        * widen this cell and shove the two buttons sideways (FR-015). */}
      <span
        data-figure={figureName}
        className={`font-numeric text-line-amount min-w-6 text-center tabular-nums ${face}`}
      >
        {qty}
      </span>
      {button('أكثر', onIncrement, 'increment', ACCENT, '', disabled)}
    </div>
  );
}
