import type { CSSProperties } from 'react';

/*
 * The quantity control, shared by the item card (FR-053) and the order line
 * (FR-022). One component because they are one control: the cashier who learns
 * the pair in the panel must find the same pair on the card.
 *
 * ---------------------------------------------------------------------------
 * THE LABELS ARE GLYPHS, AND THEY DID NOT USED TO BE
 * ---------------------------------------------------------------------------
 * This control carried the words `أقل` and `أكثر` from feature 001 until
 * 2026-08-21, on the reading that FR-020/FR-048/SC-015 forbid an icon-only
 * control anywhere and that `−` is prior knowledge. Gate 2 signed that
 * divergence off deliberately rather than by omission, and the Story 2 and
 * Story 3 comparison records both classify it as "requirement outranks the
 * reference".
 *
 * **Ruling A** (`design-plan-003.md`, 2026-08-21) reverses that, narrowly. A
 * control whose whole meaning is arithmetic may carry the arithmetic sign,
 * because `+` and `−` are not knowledge of THIS SOFTWARE — which is what the
 * requirement was protecting — and because the word labels had a measured
 * cost: they consumed the width the order line's item name needed, and that
 * row must now also carry a delete control.
 *
 * The exemption comes with conditions, and both are met here:
 *
 *   - **The `aria-label` still names the action and its subject, in Arabic.**
 *     It is unchanged — `أقل شيش طاووق` — so a screen reader hears exactly
 *     what it heard before, and the specs that locate these buttons by
 *     accessible name keep working.
 *   - **The region is named in words.** The card carries the item's name above
 *     this control and the panel carries `الطلب` above it. A glyph inside a
 *     named region is not a control the reader has to guess.
 *
 * Ruling A extends no further than that. `NavRail`, `MethodSelector`,
 * `Keypad`'s `حذف`, and every action in an interruption keep their words, and
 * the comments in those files asserting the old rule remain correct for them.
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
 * without it a tap on `+` would increment AND add, moving the quantity by
 * two. FR-053 states the requirement; this is where it is met.
 */

const GROUP: CSSProperties = { gap: 'var(--space-1)' };

const KEY: CSSProperties = {
  /*
   * SQUARE, at the reference's own mark size (Ruling C).
   *
   * This was `--register-button-block` tall — Constitution XI-a's action floor —
   * against a reference that draws these as small round marks beside the price,
   * a little over half that. The one figure was most of what made the card look
   * wrong: a key at the action floor forces a card tall enough to hold it, and
   * that card forces a grid of enormous tiles where the reference shows a menu.
   *
   * `--size-glyph-key` is that measured mark, and it is held to
   * `--size-touch-step` rather than to `--size-touch-action` — see the floors
   * in theme.css for why a stepper and an action are not the same kind of
   * control and should not share a floor.
   *
   * Both axes, because a mark is round: a key wider than it is tall reads as a
   * button, which is the thing this stopped being.
   */
  blockSize: 'var(--size-glyph-key)',
  inlineSize: 'var(--size-glyph-key)',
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
    glyph: string,
    /** The word the glyph replaces. Still the accessible name (Ruling A). */
    word: string,
    onClick: () => void,
    control: string,
    style: CSSProperties,
    tint: string,
    isDisabled: boolean,
  ) => (
    <button
      type="button"
      data-control={control}
      /*
       * Ruling A's marker. `text-labels.spec.ts` reads it to exempt this
       * control from the icon-only scan, and asserts in the same pass that
       * every element carrying it has a non-empty `aria-label` — so the
       * exemption cannot quietly become an unlabelled button.
       */
      data-glyph="ruling-a"
      aria-label={`${word} ${label}`}
      disabled={isDisabled}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
      // Pointer-down too: the card's own handler must not fire on the press
      // that precedes the click.
      onPointerDown={(event) => event.stopPropagation()}
      className={`font-body text-footer-label flex items-center justify-center leading-none disabled:opacity-40 ${tint}`}
      style={style}
    >
      {/* `aria-hidden`: the glyph is decoration once the label carries the
        * word, and a screen reader announcing "minus أقل شيش طاووق" would be
        * reading the same instruction twice. */}
      <span aria-hidden="true">{glyph}</span>
    </button>
  );

  return (
    <div className="flex items-center justify-between" style={GROUP}>
      {/* U+2212 MINUS SIGN, not a hyphen: a hyphen is a third the width and
        * sits at a different height, which reads as a dash beside the plus
        * rather than as its pair. */}
      {button('−', 'أقل', onDecrement, 'decrement', QUIET, face, disabled || qty === 0)}
      {/* Fixed minimum width and tabular figures: going from 9 to 10 must not
        * widen this cell and shove the two buttons sideways (FR-015). */}
      <span
        data-figure={figureName}
        className={`font-numeric text-footer-label min-w-5 text-center tabular-nums ${face}`}
      >
        {qty}
      </span>
      {button('+', 'أكثر', onIncrement, 'increment', ACCENT, '', disabled)}
    </div>
  );
}
