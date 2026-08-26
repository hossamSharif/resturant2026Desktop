import type { CSSProperties, ReactNode } from 'react';

/*
 * THE DISH CARD GRID — `manage.png`'s catalogue, built properly.
 *
 * ---------------------------------------------------------------------------
 * THIS REOPENS A RECORDED REJECTION, SO HERE IS WHY IT REOPENS IT
 * ---------------------------------------------------------------------------
 * `EntryList.tsx` carries a note recording the reference's multi-column card
 * grid as TRIED AND REJECTED, and `comparisons/story-5-comparison.md` lists it
 * as "the largest single departure from `manage.png` in the feature". The
 * measurement behind that note is correct and this file does not contradict it.
 *
 * What was tried was placing `Entry` — a HORIZONTAL row carrying a name, a
 * status, a figure and two action buttons — into a two-column track. Its
 * fixed-width siblings consumed the width and squeezed the item name to
 * **zero**, measured on the rendered page. That is a true fact about `Entry`.
 *
 * The conclusion drawn from it is the part that does not hold up: that the grid
 * therefore could not be had, because making it work "means rebuilding the
 * entry as a vertical card, which is a REWRITE of a component that works, and
 * FR-027 says restyle rather than rewrite."
 *
 *   - **FR-027 is a rule about not rebuilding working BEHAVIOUR.** Nothing here
 *     changes behaviour: the same commands are called from the same handlers
 *     with the same arguments. Only the arrangement of the same facts changes,
 *     which is the entire purpose of a feature named *visual redesign*. Reading
 *     FR-027 as "no component may be added" would forbid the feature from
 *     adopting any layout the reference shows and the old build lacked — which
 *     is most of what FR-034 asks it to be judged on.
 *
 *   - **`Entry` is not rewritten.** It is untouched, and its four consumers —
 *     categories, users, bank accounts and the shift picker — keep it exactly
 *     as it is. This is a SECOND presentation added beside it, for the one
 *     screen the reference actually draws as a grid.
 *
 * ---------------------------------------------------------------------------
 * THE REFERENCE IS SPECIFIC ABOUT WHICH IS WHICH, AND SO IS THIS
 * ---------------------------------------------------------------------------
 * `manage.png` does **not** make everything a grid. Its categories are a single
 * column of list rows down the inline-start edge; its DISHES are a four-column
 * grid of vertical cards. That distinction is the design rather than an
 * accident of the screenshot: a category is a name and a count, which a row
 * holds perfectly well, while a dish is a picture, a price and a name, which a
 * row cannot hold without becoming the squeezed thing T074 measured.
 *
 * So this is used by the items screen and by nothing else. Applying it to the
 * category list would depart from the reference in the opposite direction.
 *
 * ---------------------------------------------------------------------------
 * WHY IT IS NOT THE TILL'S `ItemCard`
 * ---------------------------------------------------------------------------
 * `ItemCard` is the same shape answering a different question. It is a TARGET:
 * one tap puts the dish on an order, it carries a quantity stepper, and the
 * till register's touch floors size it. This is a HANDLE: it opens an editor
 * and carries two administrative toggles at the admin register's density.
 *
 * Sharing one component would mean a `mode` prop choosing between two unrelated
 * action sets — a component branching on its register in all but name, which
 * contract §2 exists to prevent. They share the card LANGUAGE, through the same
 * tokens, which is the level at which sharing is wanted.
 */

const GRID: CSSProperties = {
  display: 'grid',
  /*
   * `auto-fill` against the measured dish-card width, never a hardcoded column
   * count: the screen decides how many fit, and a card never inflates past its
   * neighbours to fill a row.
   *
   * NOT `--register-card-min`. That is the item card's shorter side, which is a
   * HEIGHT — using it here rendered ten narrow columns of clipped names, which is
   * what sent the measurement back to `manage.png` for the card's width.
   */
  gridTemplateColumns: 'repeat(auto-fill, minmax(var(--size-dish-card-min), 1fr))',
  gap: 'var(--register-gutter)',
  padding: 'var(--space-5)',
  // Rows do not stretch: a short catalogue leaves honest empty space rather
  // than four cards blown up to fill the screen.
  alignContent: 'start',
};

const CARD: CSSProperties = {
  backgroundColor: 'var(--color-surface-raised)',
  borderRadius: 'var(--radius-card)',
  // The hairline and the shadow are ONE device, never used apart (contract
  // §1.4) — the same pairing every card in this feature carries.
  borderWidth: 'var(--size-hairline)',
  borderStyle: 'solid',
  borderColor: 'var(--color-hairline)',
  boxShadow: 'var(--shadow-soft)',
  padding: 'var(--register-control-pad)',
  gap: 'var(--space-2)',
};

/*
 * The deactivated card, making the same argument `ENTRY_INACTIVE` makes one
 * component over: a MATERIAL change, never an opacity drop. The card falls to
 * the counter tone so it recedes into the ground instead of sitting on it, and
 * it still carries the word `موقوف` in a slot that exists whether or not it is
 * occupied. A half-faded card is what disappears at arm's length, at an angle,
 * under fluorescent light, on a cheap panel (FR-049).
 */
const CARD_INACTIVE: CSSProperties = {
  ...CARD,
  backgroundColor: 'var(--color-surface)',
};

/**
 * The disc's box, at the measured diameter.
 *
 * The disc inside is a full-height square, which works on the
 * till because that card's height is fixed and the disc absorbs the remainder.
 * This card is sized by its content, so 100% resolves against nothing and the
 * disc collapsed to nothing on the rendered page. The box states the height the
 * percentage needs.
 */
const DISC_BOX: CSSProperties = {
  blockSize: 'var(--size-dish-disc)',
};

/** The two-line name box, so one long dish name cannot stagger its row. */
const NAME_BOX: CSSProperties = {
  blockSize: 'calc(2 * var(--text-line) * var(--text-line--line-height))',
};

/** The fixed status track. Always rendered, so deactivating moves nothing. */
const STATUS: CSSProperties = {
  color: 'var(--color-ink-muted)',
  minBlockSize: 'var(--space-6)',
};

/** The grid the dish cards sit in. */
export function DishGrid({ children }: { children: ReactNode }) {
  return (
    <div style={GRID} data-region="entries" data-layout="grid">
      {children}
    </div>
  );
}

interface DishCardProps {
  name: string;
  /** The dish's own name, on its own line — never concatenated with anything. */
  label: string;
  /**
   * The category name, set as the micro-label ABOVE the dish name exactly as
   * the reference sets it.
   *
   * **This is the concrete gain from the grid**, and it is worth naming: the
   * row had to write `شواية لحم ضاني — مشويات` as a single string with an em
   * dash, because a row has one line. The reference gives the category its own
   * line at its own size, so the dish name reads alone — which is how a person
   * scanning a catalogue actually finds a dish (X-3c).
   */
  categoryName: string;
  /** The price, already through `<Amount>` by the caller. */
  detail?: ReactNode;
  isActive: boolean;
  /** The disc: a photograph where one exists, the tinted drawing otherwise. */
  media?: ReactNode;
  /** `categoryVars(id)` — sets the `--cat` the disc beneath reads. */
  vars?: CSSProperties;
  /** The administrative toggles. Always text, never an icon (FR-020). */
  children?: ReactNode;
  onSelect?: () => void;
}

export function DishCard({
  name,
  label,
  categoryName,
  detail,
  isActive,
  media,
  vars,
  children,
  onSelect,
}: DishCardProps) {
  return (
    <div
      className="flex flex-col"
      style={{ ...vars, ...(isActive ? CARD : CARD_INACTIVE) }}
      data-entry={name}
      data-active={isActive}
    >
      {/*
       * The card's body is the tap target, as the reference's card is.
       *
       * The action buttons below sit OUTSIDE it rather than nested within: a
       * button inside a button is invalid HTML, and more to the point pressing
       * "stopped selling this" must not also open the editor behind it.
       */}
      <button
        type="button"
        data-control={`open-${name}`}
        onClick={onSelect}
        disabled={!onSelect}
        className="flex min-w-0 shrink-0 flex-col items-center text-center"
        style={{ gap: 'var(--space-2)' }}
      >
        {/*
         * The disc gets the same guarantee, and it needed it: with only the
         * text bands pinned, the disc became the one shrinkable item left in
         * the column and absorbed the whole overflow, collapsing to nothing. Pin
         * some children of a flex column and you have not fixed the squeeze —
         * you have chosen which child takes it.
         */}
        <span className="shrink-0" style={DISC_BOX}>
          {media}
        </span>

        {/*
         * `shrink-0` on every text band in this card, and it is load-bearing.
         *
         * These are flex items in a column, so their default `flex-shrink: 1`
         * lets them be compressed below their own line height when the card is
         * shorter than its contents. Measured on the rendered page before this
         * was added: the micro-label came out a third of its own line
         * height, and the name box under half of its two, which cropped the Arabic
         * through the middle of the glyphs — legible enough in a thumbnail to
         * miss, and unreadable on the screen.
         *
         * A declared height that a flex parent is free to ignore is not a
         * declared height.
         */}
        <span
          className="font-body text-footer-label w-full shrink-0 truncate"
          style={{ color: 'var(--color-ink-muted)' }}
        >
          {categoryName}
        </span>

        <span
          className="font-body text-line text-ink w-full shrink-0 overflow-hidden"
          style={NAME_BOX}
        >
          {label}
        </span>

        {detail !== undefined ? (
          <span
            className="font-numeric text-line-amount tabular-nums shrink-0"
            data-figure={`detail-${name}`}
          >
            {detail}
          </span>
        ) : null}
      </button>

      <span
        className="font-body text-footer-label shrink-0 text-center"
        style={STATUS}
        data-figure={`status-${name}`}
      >
        {isActive ? '' : 'موقوف'}
      </span>

      {/*
       * The toggles STACK and fill the card's width, rather than sitting side
       * by side as they did on the row.
       *
       * Side by side is what broke the first build of this grid: `Action`'s
       * `fixed` prop reserves the full `--size-keypad-inline` so a label that
       * changes between `نفد اليوم` and `متوفر` cannot resize its button and
       * shift the figures beside it — correct on a full-width row, and a pair
       * of them at that width inside a dish card simply overflowed it. That is the
       * same failure T074 measured, arriving from the other direction.
       *
       * Stacked and full-width, the reserved track is unnecessary: the card's
       * own width is the fixed thing, so a changing label cannot move anything
       * outside its own line. The callers therefore drop `fixed` here — the
       * grid supplies the stability the prop existed to provide.
       */}
      <div
        className="flex flex-col [&>*]:w-full"
        style={{ gap: 'var(--space-2)' }}
      >
        {children}
      </div>
    </div>
  );
}
