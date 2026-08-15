import type { CSSProperties } from 'react';

import type { CategoryId, Item } from '../fixtures/types';
import { ItemCard } from './ItemCard';

/*
 * The item grid — independent scroll container ① (FR-020, FR-042, FR-052,
 * SC-009, SC-020).
 *
 * Four columns at 1366 and six at 1920. The column count is the only thing that
 * changes between the two resolutions; card height, type sizes, and every fixed
 * track stay identical, so the cashier's hands relearn nothing when they move
 * between terminals.
 *
 * The grid must look deliberate in both the three-item category and the
 * twenty-eight-item one, which is why the cards are a fixed size in a fixed
 * column count rather than stretching to fill the row.
 *
 * Search (FR-052) filters across ALL categories, not within the selected one.
 * That is the useful behaviour — a cashier searching for شاي does not first
 * want to remember which tab it lives under — and it is why a non-empty search
 * overrides the category filter rather than compounding with it.
 */

const GRID: CSSProperties = {
  gap: 'var(--space-4)',
  padding: 'var(--space-5)',
  // Rows do not stretch: a sparse category leaves honest empty space rather
  // than three enormous cards (SC-009).
  gridAutoRows: 'var(--size-card-block)',
};

const EMPTY: CSSProperties = { padding: 'var(--space-8)', gap: 'var(--space-3)' };

interface ItemGridProps {
  /**
   * T060 — the menu now arrives from `list_items` rather than from a fixture
   * import (FR-014). The grid is a pure renderer of what it is given; which
   * items exist, and whether they came from SQLite or from layer 1's seed, is
   * `TillScreen`'s problem and not this component's.
   */
  items: Item[];
  categoryId: CategoryId;
  search: string;
  /** Item id → quantity currently in the order, for the in-grid stepper. */
  quantities: Map<string, number>;
  onAdd: (item: Item) => void;
  onIncrement: (itemId: string) => void;
  onDecrement: (itemId: string) => void;
}

export function ItemGrid({
  items,
  categoryId,
  search,
  quantities,
  onAdd,
  onIncrement,
  onDecrement,
}: ItemGridProps) {
  const term = search.trim();
  const shown =
    term === ''
      ? items.filter((item) => item.categoryId === categoryId)
      : items.filter((item) => item.name.includes(term));

  if (shown.length === 0) {
    // A designed state, not a blank grid (SC-020). It states what happened and
    // what to do about it, in the interface's voice.
    return (
      <div
        data-region="grid-empty"
        className="flex h-full flex-col items-center justify-center text-center"
        style={EMPTY}
      >
        <span className="font-display text-card-name text-ink">
          لا يوجد صنف بهذا الاسم
        </span>
        <span className="font-body text-footer-label text-ink-muted">
          امسح البحث للرجوع إلى القائمة
        </span>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-4 content-start 2xl:grid-cols-6" style={GRID}>
      {shown.map((item) => (
        <ItemCard
          key={item.id}
          item={item}
          qty={quantities.get(item.id) ?? 0}
          onAdd={onAdd}
          onIncrement={onIncrement}
          onDecrement={onDecrement}
        />
      ))}
    </div>
  );
}
