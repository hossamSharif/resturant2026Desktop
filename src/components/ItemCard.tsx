import type { CSSProperties } from 'react';

import type { Item } from '../fixtures/types';
import { PLATE, categoryVars } from '../lib/categoryStyle';
import { Amount } from './Amount';
import { QtyStepper } from './QtyStepper';

/*
 * An item card, in both of its first-class states (FR-018, FR-019, FR-040),
 * now carrying its own quantity control (FR-053).
 *
 * The image-less card is NOT a degraded card. It is a lit enamel plate in the
 * category's colour with the name set large in the display face on that
 * colour's paired ink — which is why `--color-tint-<name>-ink` is a token rather
 * than a per-card judgement. Roughly a third of the fixture set takes this
 * path, deliberately (FR-039).
 *
 * On the nesting. The card used to be a single <button>. It cannot be one any
 * more: FR-053 puts two more buttons inside it, and a button inside a button is
 * invalid HTML that browsers resolve unpredictably. So the card is a <div>, the
 * add target is a <button> covering the image and caption, and the stepper is
 * its SIBLING rather than its child. That makes "operating a quantity control
 * must not also trigger the card's add behaviour" structural — the two regions
 * simply do not overlap — instead of leaning on event bubbling being stopped
 * correctly at every call site.
 *
 * Card height is fixed by `--size-card-block`, so a name that wraps to two
 * lines does not change the card's size and does not move the card beside it.
 * Beyond two lines the name truncates with an ellipsis (SC-007).
 */

const CARD: CSSProperties = {
  blockSize: 'var(--size-card-block)',
  minInlineSize: 'var(--size-touch-card)',
  backgroundColor: 'var(--color-surface-raised)',
};

const CAPTION: CSSProperties = {
  paddingInline: 'var(--space-4)',
  paddingBlock: 'var(--space-3)',
  gap: 'var(--space-1)',
  // The plate colour still identifies the card, as an edge along the caption.
  borderBlockStartWidth: 'var(--size-cat-edge)',
  borderBlockStartStyle: 'solid',
  borderBlockStartColor: 'var(--cat)',
};

const PLATE_BODY: CSSProperties = {
  ...PLATE,
  padding: 'var(--space-5)',
  gap: 'var(--space-3)',
};

/*
 * The recession. `filter: grayscale` rather than `opacity`, so the card keeps
 * its full contrast against the counter — it reads as OUT rather than as faint,
 * and the photograph does not turn into a pale smear.
 */
const SOLD_OUT: CSSProperties = {
  filter: 'grayscale(1)',
};

const STEPPER_SLOT: CSSProperties = {
  blockSize: 'var(--size-touch-action)',
  paddingInline: 'var(--space-3)',
};

interface ItemCardProps {
  item: Item;
  /** Quantity currently in the order. Zero when the item is not on it. */
  qty: number;
  onAdd: (item: Item) => void;
  onIncrement: (itemId: string) => void;
  onDecrement: (itemId: string) => void;
}

export function ItemCard({
  item,
  qty,
  onAdd,
  onIncrement,
  onDecrement,
}: ItemCardProps) {
  const vars = categoryVars(item.categoryId);
  const onPlate = item.image === undefined;

  /*
   * T092 — sold out today (FR-022).
   *
   * **Shown, not hidden**: a cashier who cannot see the item at all keeps
   * looking for it, and `list_items` deliberately still returns it. So the card
   * stays exactly where muscle memory expects, and stops being a target.
   *
   * The treatment is a WORD plus a recession, never opacity alone — a
   * half-faded card is what disappears at arm's length, at an angle, under
   * fluorescent light, on a cheap panel (FR-049). `نفد` sits where the price
   * sits, because the price is not the useful fact any more.
   */
  const soldOut = !item.isAvailable;

  return (
    <div
      data-item={item.id}
      data-category={item.categoryId}
      data-has-image={item.image !== undefined}
      data-qty={qty}
      data-available={item.isAvailable}
      className="flex flex-col overflow-hidden"
      style={{ ...vars, ...CARD }}
    >
      <button
        type="button"
        data-control="add"
        aria-label={soldOut ? `${item.name} — نفد اليوم` : `أضف ${item.name}`}
        disabled={soldOut}
        aria-disabled={soldOut}
        onClick={() => onAdd(item)}
        className="flex min-h-0 flex-1 flex-col overflow-hidden text-start"
        style={soldOut ? SOLD_OUT : undefined}
      >
        {onPlate ? (
          // --- the designed image-less plate (FR-019) ---
          <span className="flex h-full w-full flex-col justify-between" style={PLATE_BODY}>
            <span className="font-display text-card-name line-clamp-2">
              {item.name}
            </span>
            {soldOut ? (
              <span className="font-body text-card-price">نفد اليوم</span>
            ) : (
              <Amount minor={item.priceMinor} className="text-card-price" />
            )}
          </span>
        ) : (
          // --- the with-image card (FR-018) ---
          <>
            <span className="min-h-0 flex-1 overflow-hidden">
              <img
                src={item.image}
                alt=""
                className="h-full w-full object-cover"
                // Nothing on this screen animates on load (FR-035, SC-016), and
                // a late-decoding image is a layout shift by another name.
                decoding="sync"
              />
            </span>
            <span className="flex w-full flex-col" style={CAPTION}>
              <span className="font-body text-card-name line-clamp-2 text-ink">
                {item.name}
              </span>
              {soldOut ? (
                <span className="font-body text-card-price text-ink-muted">نفد اليوم</span>
              ) : (
                <Amount minor={item.priceMinor} className="text-card-price text-ink" />
              )}
            </span>
          </>
        )}
      </button>

      {/* FR-053. Sibling of the add target, never a child of it. On a plate
        * card the stepper sits on the plate and takes its ink; on an image card
        * it sits on the white caption and takes the panel tone. */}
      <div
        className="flex items-center"
        style={{
          ...STEPPER_SLOT,
          // The slot carries the plate's colour AND its paired ink, so the
          // stepper inside inherits the right foreground without naming a
          // colour of its own.
          ...(onPlate
            ? { backgroundColor: 'var(--cat)', color: 'var(--cat-ink)' }
            : undefined),
        }}
      >
        <div className="w-full">
          <QtyStepper
            qty={qty}
            disabled={soldOut}
            label={item.name}
            tone={onPlate ? 'plate' : 'panel'}
            figureName="card-qty"
            onIncrement={() => onIncrement(item.id)}
            onDecrement={() => onDecrement(item.id)}
          />
        </div>
      </div>
    </div>
  );
}
