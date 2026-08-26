import type { CSSProperties } from 'react';

import type { Category, CategoryId, Item } from '../fixtures/types';
import { ItemCard } from './ItemCard';

/*
 * The item grid — independent scroll container ① (FR-020, FR-042, FR-052,
 * SC-009, SC-020).
 *
 * Four columns at 1366 and six at 1920, and whatever fits at any other width —
 * the count is derived from `--size-item-card-min` rather than declared (see
 * `GRID`). The column count is the only thing that changes between resolutions;
 * card height, type sizes, and every fixed track stay identical, so the
 * cashier's hands relearn nothing when they move between terminals.
 *
 * ---------------------------------------------------------------------------
 * T044 — THE GUTTER IS THE REGISTER'S, NOT THE REFERENCE'S
 * ---------------------------------------------------------------------------
 * `var(--register-gutter)` and `var(--register-card-min)` rather than a spacing
 * step chosen here. The grid is one component serving both registers, and the
 * two registers disagree about density on purpose: Constitution XI-a says the
 * reference's density is explicitly NOT applied at the till, and FR-016 says it
 * IS applied in administration. The wrapper's `data-register` decides; this
 * component never branches on it.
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
  /*
   * The column count follows the WIDTH, at every width (Story 7).
   *
   * This replaced `grid-cols-4 2xl:grid-cols-6`, which was the only
   * width-responsive declaration in the entire `src/` tree and knew about
   * exactly two screens. Below 1366 it kept asking for four columns out of a
   * track that could not hold them, and since `body { overflow: hidden }` the
   * result was not a scrolling page but a clipped one.
   *
   * `auto-fill` against a measured minimum instead — the same construction
   * `DishGrid` already uses for the administrative catalogue. The screen
   * decides how many fit, and the `1fr` half of the `minmax` lets the cards
   * that do fit share the remainder evenly, so a row is never ragged.
   *
   * The arithmetic still lands on the two figures the frame was designed
   * around: 4 columns at 1366 and 6 at 1920, unchanged. What is new is that
   * 1280 gets 3 and 1024 gets 3 instead of both getting four columns' worth of
   * clipping.
   */
  gridTemplateColumns: 'repeat(auto-fill, minmax(var(--size-item-card-min), 1fr))',
  gap: 'var(--register-gutter)',
  padding: 'var(--register-gutter)',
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
  /**
   * The categories, for the card's micro-label and its illustration (X-3c,
   * design decision D3). Passed down rather than fetched here for the reason
   * `TillScreen` already fetches them once: two fetches would be two truths.
   */
  categories: Category[];
  categoryId: CategoryId;
  search: string;
  /** Item id → quantity currently in the order, for the in-grid stepper. */
  quantities: Map<string, number>;
  onAdd: (item: Item) => void;
  onIncrement: (itemId: string) => void;
  onDecrement: (itemId: string) => void;
}

/*
 * A designed zero state, in the interface's voice (SC-020).
 *
 * Consistent with the report zero states, and consistent in the way that
 * matters: it says what happened and what to do about it, in two lines, rather
 * than apologising or leaving the space blank. A blank grid reads as a broken
 * screen, and a cashier who thinks the till is broken calls someone.
 */
function Empty({ title, hint, region }: { title: string; hint: string; region: string }) {
  return (
    <div
      data-region={region}
      className="flex h-full flex-col items-center justify-center text-center"
      style={EMPTY}
    >
      <span className="font-display text-card-name text-ink">{title}</span>
      <span className="font-body text-footer-label text-ink-muted">{hint}</span>
    </div>
  );
}

export function ItemGrid({
  items,
  categories,
  categoryId,
  search,
  quantities,
  onAdd,
  onIncrement,
  onDecrement,
}: ItemGridProps) {
  const term = search.trim();
  const searching = term !== '';
  const shown = searching
    ? items.filter((item) => item.name.includes(term))
    : items.filter((item) => item.categoryId === categoryId);

  const nameOf = (id: string) => categories.find((c) => c.id === id)?.name ?? '';

  if (shown.length === 0) {
    /*
     * Two zero states, not one, because they are two different situations and
     * the useful next action differs. A search that found nothing is undone by
     * clearing the search. A category that is genuinely empty is not — telling
     * that cashier to clear a search they never typed would send them looking
     * for a control that is already empty.
     */
    return searching ? (
      <Empty
        region="grid-empty"
        title="لا يوجد صنف بهذا الاسم"
        hint="امسح البحث للرجوع إلى القائمة"
      />
    ) : (
      <Empty
        region="grid-empty-category"
        title="لا توجد أصناف في هذه المجموعة"
        hint="اختر مجموعة أخرى، أو أضف أصنافًا من شاشة الإدارة"
      />
    );
  }

  return (
    <div className="grid content-start" style={GRID}>
      {shown.map((item) => (
        <ItemCard
          key={item.id}
          item={item}
          categoryName={nameOf(item.categoryId)}
          qty={quantities.get(item.id) ?? 0}
          onAdd={onAdd}
          onIncrement={onIncrement}
          onDecrement={onDecrement}
        />
      ))}
    </div>
  );
}
