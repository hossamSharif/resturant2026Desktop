import type { CSSProperties } from 'react';

import type { Category, CategoryId } from '../fixtures/types';
import { PLATE, categoryVars } from '../lib/categoryStyle';

/*
 * The full-width category band (FR-016, FR-016a, FR-017, FR-054, research.md R2).
 *
 * Eight equal fractions of the whole viewport. The band is full width — rather
 * than confined to the item-grid column, which is where the reference
 * screenshot puts it — precisely so each tile gets the wider of the two widths
 * research.md R2 compares — roughly two thirds more tile than the column-width
 * version affords, which is the difference between holding a full Arabic
 * category name plus a count and not. Every tile carries the name staff
 * actually use, unabbreviated.
 *
 * Selection is expressed by lighting the category's own plate, NOT by
 * `--color-accent` (design-plan.md §1): the band is where the cashier learns
 * the colour-to-category mapping the entire grid depends on, so overriding it
 * with a single accent would erase that mapping exactly where it is taught.
 *
 * The count (FR-054) is a second identity cue that does not depend on colour.
 * It matters more in revision 2 than it would have in revision 1: the light
 * ground forced the ramp down to a single lightness tier, so hue carries more
 * of the discrimination than it used to and a non-colour cue earns its place.
 * It is DERIVED from the fixture set on every render — a `count` field on the
 * category would be a second source of truth that drifts the moment an item is
 * added (data-model.md).
 */

const band = (count: number): CSSProperties => ({
  // T060 — derived from the categories actually returned by `list_categories`
  // rather than from a fixture's length. FR-016 lets an administrator create
  // them, so the band can no longer assume eight.
  gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))`,
  gap: 'var(--space-2)',
  paddingInline: 'var(--space-4)',
  // No block padding: a tile fills the band's full height, so the target has no
  // dead space above or below it and the plates butt against the band's edges
  // the way enamel plates butt against a rail.
});

const TILE: CSSProperties = { gap: 'var(--space-1)' };

const UNSELECTED: CSSProperties = {
  backgroundColor: 'var(--color-surface-raised)',
  color: 'var(--color-ink)',
  // The plate colour is still present, as an edge facing the grid below it —
  // so an unselected tile still teaches its colour.
  borderBlockEndWidth: 'var(--size-cat-edge)',
  borderBlockEndStyle: 'solid',
  borderBlockEndColor: 'var(--cat)',
};

interface CategoryRailProps {
  categories: Category[];
  /**
   * Item counts (FR-054), still DERIVED rather than stored — a `count` column
   * on `categories` would be a second source of truth that drifts the moment an
   * item is added (data-model.md). It is computed by `TillScreen` from the same
   * `list_items` response the grid renders, so the two cannot disagree.
   */
  counts: Map<string, number>;
  selected: CategoryId;
  onSelect: (id: CategoryId) => void;
}

export function CategoryRail({
  categories,
  counts,
  selected,
  onSelect,
}: CategoryRailProps) {
  const ordered = [...categories].sort((a, b) => a.order - b.order);

  return (
    <div role="tablist" className="grid h-full w-full" style={band(categories.length)}>
      {ordered.map((category) => {
        const isSelected = category.id === selected;
        const count = counts.get(category.id) ?? 0;
        return (
          <button
            key={category.id}
            type="button"
            role="tab"
            aria-selected={isSelected}
            data-tab={category.id}
            data-tab-count={count}
            onClick={() => onSelect(category.id)}
            className="flex flex-col items-center justify-center overflow-hidden"
            style={{
              ...categoryVars(category.id),
              ...TILE,
              ...(isSelected ? PLATE : UNSELECTED),
            }}
          >
            <span
              data-tab-label
              className="font-display text-tab whitespace-nowrap"
            >
              {category.name}
            </span>
            {/* No `صنف` suffix: the numeral under a category name is
              * unambiguous, and the suffix would push the tile to two lines. */}
            <span
              className="font-numeric text-tab-count tabular-nums opacity-70"
              // The count inherits the tile's ink — bone on a lit plate, ink on
              // an unselected one — so it never needs a colour of its own.
            >
              {count}
            </span>
          </button>
        );
      })}
    </div>
  );
}
