import type { CSSProperties } from 'react';

import type { Item } from '../fixtures/types';
import { categoryVars } from '../lib/categoryStyle';
import { Amount } from './Amount';
import { CategoryMedia } from './CategoryMedia';
import { QtyStepper } from './QtyStepper';

/*
 * An item card, in both of its first-class states (FR-018, FR-019, FR-030,
 * FR-053), rebuilt to the reference's card language (T041, Story 2).
 *
 * ---------------------------------------------------------------------------
 * WHAT CHANGED, AND WHAT DELIBERATELY DID NOT
 * ---------------------------------------------------------------------------
 * The card is restyled IN PLACE (FR-027) and carries exactly the capabilities
 * it carried before: add the item, see its price, change its quantity, see that
 * it is sold out. Story 2 scenario 4 is explicit that no capability is added or
 * removed here, and the only new thing on the card is a LABEL — the category
 * micro-label (X-3c), which names something the card already encoded as a
 * colour.
 *
 * Feature 001's enamel plate is gone with the direction that produced it. The
 * card is now the reference's: a raised near-white surface, the card radius, one
 * soft shadow paired with a hairline, and a circular image area at the top.
 *
 * ---------------------------------------------------------------------------
 * THE COMPOSITION, AND WHY THE MEDIA AREA IS THE FLEXIBLE ONE
 * ---------------------------------------------------------------------------
 *
 *      ┌──────────────────────┐
 *      │ مشويات               │  media   — flex, absorbs the remainder:
 *      │        ( ◕ )         │            the disc, with the micro-label
 *      │                      │            in the space beside it
 *      │  شواية لحم ضاني       │  name    — fixed at exactly two lines
 *      │  ٣٬٨٠٠      [−] 2 [+]│  price + stepper — one row, at the mark size
 *      └──────────────────────┘
 *
 * Every band except the media is a FIXED block size, and the media takes what
 * is left. That is what makes the card's geometry hold under a long item name
 * (T042): a name that wraps to two lines, or is clamped from five, cannot
 * change the card's height and cannot push the price or the stepper out,
 * because the name's own box is the same height either way. The disc shrinks or
 * grows; nothing moves.
 *
 * The alternative — letting the name size itself — is what produces a grid of
 * cards whose prices sit at four different heights, and this menu has names
 * like `كباب حلة سوداني بالبصل والطماطم` sitting beside `أرز`.
 *
 * ---------------------------------------------------------------------------
 * ON THE NESTING
 * ---------------------------------------------------------------------------
 * The card is a <div>, not a <button>. FR-053 puts two more buttons inside it,
 * and a button inside a button is invalid HTML that browsers resolve
 * unpredictably. So the add target is a <button> covering the media and the
 * caption, and the stepper is its SIBLING. "Operating a quantity control must
 * not also trigger the card's add behaviour" is therefore structural — the two
 * regions do not overlap — rather than leaning on event bubbling being stopped
 * correctly at every call site.
 */

const CARD: CSSProperties = {
  blockSize: 'var(--size-card-block)',
  minInlineSize: 'var(--register-card-min)',
  // The card is a plain white plate on the near-white ground, as the
  // reference's is — see the note on the media band for where the grey went.
  backgroundColor: 'var(--color-surface-raised)',
  borderRadius: 'var(--radius-card)',
  // The hairline and the shadow are ONE device, never used apart (contract
  // §1.4). The shadow alone reads as a smudge on a cheap panel; the hairline
  // alone reads as a table.
  borderWidth: 'var(--size-hairline)',
  borderStyle: 'solid',
  borderColor: 'var(--color-hairline)',
  boxShadow: 'var(--shadow-soft)',
  padding: 'var(--space-3)',
  gap: 'var(--space-2)',
};

/*
 * The name's box: exactly two lines, whatever the name does inside it.
 *
 * Computed from the type tokens rather than typed as a number, so the two stay
 * in step — changing the step or its line height cannot leave this box at the
 * wrong height, which is the failure a hardcoded height would produce silently.
 *
 * Two rather than one because these names are long and Arabic does not
 * abbreviate gracefully; two rather than three because the third line comes out
 * of the disc, and past two lines the useful word is already on screen.
 */
function nameBox(token: '--text-card-name' | '--text-line'): CSSProperties {
  return {
    blockSize: `calc(2 * var(${token}) * var(${token}--line-height))`,
  };
}

/*
 * The price-and-stepper row, which is ONE row now (Ruling C).
 *
 * The reference sets `$10.00   − 0 ⊕` on a single line at the foot of the card,
 * and this build had them on two: a price row, then a full-width stepper under
 * it at the action floor. Two rows at that height was well over a third of the
 * old card spent on a figure and two keys.
 *
 * One row at the mark size is 26, and it is also simply what the reference
 * does. The price takes the space the stepper does not.
 */
const PRICE_ROW: CSSProperties = {
  blockSize: 'var(--size-glyph-key)',
  gap: 'var(--space-2)',
};

/*
 * The recession. `filter: grayscale` rather than `opacity`, so the card keeps
 * its full contrast against the counter — it reads as OUT rather than as faint,
 * and the photograph does not turn into a pale smear.
 */
const SOLD_OUT: CSSProperties = {
  filter: 'grayscale(1)',
};

interface ItemCardProps {
  item: Item;
  /**
   * The category's display name. Shown as the micro-label (X-3c) and used to
   * resolve the illustration by name (design decision D3).
   */
  categoryName: string;
  /** Quantity currently in the order. Zero when the item is not on it. */
  qty: number;
  onAdd: (item: Item) => void;
  onIncrement: (itemId: string) => void;
  onDecrement: (itemId: string) => void;
}

export function ItemCard({
  item,
  categoryName,
  qty,
  onAdd,
  onIncrement,
  onDecrement,
}: ItemCardProps) {
  const vars = categoryVars(item.categoryId);
  const noPhoto = item.image === undefined;

  /*
   * T092 — sold out today (FR-022).
   *
   * **Shown, not hidden**: a cashier who cannot see the item at all keeps
   * looking for it, and `list_items` deliberately still returns it. So the card
   * stays exactly where muscle memory expects, and stops being a target.
   *
   * The treatment is a WORD plus a recession, never opacity alone — a
   * half-faded card is what disappears at arm's length, at an angle, under
   * fluorescent light, on a cheap panel (FR-049). `نفد اليوم` sits where the
   * price sits, because the price is not the useful fact any more.
   */
  const soldOut = !item.isAvailable;

  /*
   * FR-030 and exclusion X-3b: the name is set LARGER on a card with no
   * photograph.
   *
   * Both steps are existing tokens rather than a new one. The card without a
   * photograph has less to look at, so the name is the card — it takes
   * `--text-card-name`. The card with a photograph has the photograph doing
   * that work, so its name steps down to `--text-line` and lets the image lead,
   * which is also what the reference does.
   */
  const nameToken = noPhoto ? '--text-card-name' : '--text-line';
  const nameClass = noPhoto ? 'text-card-name' : 'text-line';

  return (
    <div
      data-item={item.id}
      data-category={item.categoryId}
      data-has-image={item.image !== undefined}
      data-qty={qty}
      data-available={item.isAvailable}
      className="flex flex-col overflow-hidden"
      style={{
        ...vars,
        ...CARD,
        /*
         * On the order, and saying so.
         *
         * The reference outlines a card whose item is on the current order in
         * its teal, and this does the same. It is not decoration: without it the
         * only trace of an item being on the order is the figure in its own
         * stepper, which a cashier scanning a grid of twenty-nine cards for
         * "did I already add the tea?" has to read one card at a time.
         *
         * The border was already there in the hairline, so the selected state
         * changes its COLOUR rather than its width. Adding a border on selection
         * would move the card's content by a pixel every time a quantity crossed
         * zero, which is the kind of shift `layout-shift.spec.ts` exists to catch.
         */
        ...(qty > 0 ? { borderColor: 'var(--color-accent)' } : {}),
      }}
    >
      <button
        type="button"
        data-control="add"
        aria-label={soldOut ? `${item.name} — نفد اليوم` : `أضف ${item.name}`}
        disabled={soldOut}
        aria-disabled={soldOut}
        onClick={() => onAdd(item)}
        className="flex min-h-0 flex-1 flex-col text-start"
        style={{ gap: 'var(--space-2)', ...(soldOut ? SOLD_OUT : {}) }}
      >
        {/*
          * The media band: the disc centred, with the category micro-label
          * (X-3c) in the space beside it.
          *
          * The label sits HERE rather than on its own row, and that is a
          * measurement rather than a preference. A till card is about 170 CSS
          * pixels wide at 1366; the price at its own step already takes well
          * over half of that, so a label sharing a row with it ellipsised
          * `مشويات` down to `مش…` — a truncated label is worse than no label,
          * because it still costs the line. The band beside a centred disc is
          * dead space that was already paid for, and the label is short by
          * construction. It remains above the item name, which is what X-3c
          * describes.
          *
          * `min-h-0` so the band can actually give space back to the text below
          * it rather than overflowing the card.
          */}
        <span className="relative flex min-h-0 w-full flex-1 items-center justify-center">
          <span
            data-figure="item-category"
            className="font-body text-tab-count text-ink-muted absolute start-0 top-0 max-w-full truncate"
          >
            {categoryName}
          </span>
          <CategoryMedia src={item.image} categoryName={categoryName} />
        </span>

        {/* Exactly two lines tall, always. See `nameBox` above. */}
        <span
          className={`font-display ${nameClass} text-ink line-clamp-2 w-full`}
          style={nameBox(nameToken)}
        >
          {item.name}
        </span>

      </button>

      {/*
        * The price and the stepper, on one line at the foot of the card.
        *
        * FR-053 still holds: the stepper is a SIBLING of the add target, never
        * a child of it, so operating a quantity control cannot also fire the
        * card's add. The two are now in one row rather than two, which is the
        * reference's arrangement and what lets the card be 176 tall.
        */}
      <div className="flex shrink-0 items-center justify-between" style={PRICE_ROW}>
        {soldOut ? (
          <span className="font-body text-card-price text-ink-muted">نفد اليوم</span>
        ) : (
          <Amount minor={item.priceMinor} className="text-card-price text-ink" />
        )}
        <div className="shrink-0">
          <QtyStepper
            qty={qty}
            disabled={soldOut}
            label={item.name}
            tone="panel"
            figureName="card-qty"
            onIncrement={() => onIncrement(item.id)}
            onDecrement={() => onDecrement(item.id)}
          />
        </div>
      </div>
    </div>
  );
}
