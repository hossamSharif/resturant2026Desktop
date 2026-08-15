import { useEffect, useMemo, useState } from 'react';
import type { CSSProperties, Dispatch } from 'react';

import type { Category, CategoryId, Item } from '../fixtures/types';
import { getDataDirectory, listCategories, listItems, resolveImage } from '../lib/ipc';
import type { OrderAction, OrderState, PaymentMethod } from '../lib/orderReducer';
import { AppHeader } from '../components/AppHeader';
import { CategoryRail } from '../components/CategoryRail';
import { ItemGrid } from '../components/ItemGrid';
import { NavRail } from '../components/NavRail';
import { OrderLineList, OrderPanelTitle } from '../components/OrderPanel';
import { PanelFooter } from '../components/PanelFooter';
import { PaymentArea } from '../components/PaymentArea';

/*
 * The screen frame (FR-013, FR-014, FR-015, FR-025, FR-051, FR-052, SC-003).
 *
 * Every track size below comes from a frame token. **No track is derived from
 * content**, and that is the whole point: the empty order and the overflowing
 * order produce identical footer, payment-area, and received-field bounding
 * boxes because content cannot reach the track definitions. Position stability
 * is structural here, not aspirational — the e2e suite measures it.
 *
 * RTL note: the layout direction comes from `dir="rtl"` on <html>, set once
 * (FR-010). In RTL the FIRST grid column is the inline-start edge — the right
 * side of the screen — so the nav rail is declared first, then the item grid,
 * and the order panel, pinned inline-end, last. That is the exact mirror of the
 * reference screenshot, which is what RTL means.
 *
 * Why the category band spans the full width rather than sitting inside the
 * content column, as the reference draws it: at 1366, subtracting the nav rail
 * and the panel leaves each of eight tiles narrower than the width research.md
 * R2 already measured and rejected for forcing abbreviated labels — and the
 * tile now has to carry a count as well as a name. FR-016a was amended to
 * require the full-width band so this is not re-derived a third time.
 */

interface TillScreenProps {
  state: OrderState;
  dispatch: Dispatch<OrderAction>;
  /** Nav-rail navigation. Optional so the screen still stands alone in a spec. */
  onNavigate?: (id: string) => void;
  /** T117 — a cashier is shown no administrative destination at all. */
  isAdmin?: boolean;
}

const SCREEN_TRACKS: CSSProperties = {
  gridTemplateRows: [
    'var(--size-header-block)',
    'var(--size-rail-block)',
    '1fr', // the content row — the only row that differs between resolutions
  ].join(' '),
  gridTemplateColumns: [
    'var(--size-nav-inline)', // inline-start: the right edge in RTL
    '1fr', // the item grid
    'var(--size-panel-inline)', // inline-end: the left edge in RTL
  ].join(' '),
};

const PANEL_TRACKS: CSSProperties = {
  gridTemplateRows: [
    'var(--size-panel-title-block)',
    '1fr', // the line list — the only track that flexes, and it scrolls
    'var(--size-panel-footer-block)',
    'var(--size-payment-block)',
  ].join(' '),
};

const RAIL_REGION: CSSProperties = { blockSize: 'var(--size-rail-block)' };

export function TillScreen({ state, dispatch, onNavigate, isAdmin = false }: TillScreenProps) {
  // View state, deliberately NOT in the order reducer: neither which category is
  // filtered nor what is typed in the search box is part of the order, and
  // neither must survive into it.
  const [selected, setSelected] = useState<CategoryId | null>(null);
  const [search, setSearch] = useState('');

  /*
   * T060 — the menu comes from the database (FR-014).
   *
   * Fetched once, here, rather than per component: `CategoryRail` needs the
   * item counts and `ItemGrid` needs the items, and two fetches would be two
   * answers that can disagree. Both are pure renderers of what they are given.
   *
   * No query library and no store (plan.md, State management). One terminal,
   * one user, and a menu that changes weekly do not justify a cache layer.
   */
  const [categories, setCategories] = useState<Category[]>([]);
  const [items, setItems] = useState<Item[]>([]);

  useEffect(() => {
    void (async () => {
      const [categoryRows, itemRows, dataDir] = await Promise.all([
        listCategories(false),
        listItems(false),
        getDataDirectory(),
      ]);

      setCategories(
        categoryRows.map((row) => ({
          id: row.id,
          name: row.name,
          order: row.displayOrder,
        })),
      );

      setItems(
        itemRows.map((row) => ({
          id: row.id,
          name: row.name,
          priceMinor: row.priceMinor,
          categoryId: row.categoryId,
          image: resolveImage(row.imageFilename, dataDir),
          isAvailable: row.isAvailable,
          isActive: row.isActive,
        })),
      );

      // Selection follows the data rather than being seeded with a guess: the
      // first category is whichever one the administrator ordered first, and on
      // an empty menu there is no selection to make.
      setSelected((current) => current ?? categoryRows[0]?.id ?? null);
    })();
  }, []);

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of items) {
      map.set(item.categoryId, (map.get(item.categoryId) ?? 0) + 1);
    }
    return map;
  }, [items]);

  // T028 — the category NAME is resolved here and snapshotted onto the line
  // (Principle IV). It is deliberately not derived at commit time: a category
  // renamed after the sale must not rewrite the receipt (SC-015).
  const categoryNameOf = (categoryId: CategoryId): string =>
    categories.find((c) => c.id === categoryId)?.name ?? categoryId;

  const add = (item: Item) =>
    dispatch({
      type: 'ADD_ITEM',
      item,
      categoryName: categoryNameOf(item.categoryId),
    });
  const increment = (itemId: string) => dispatch({ type: 'INCREMENT', itemId });
  const decrement = (itemId: string) => dispatch({ type: 'DECREMENT', itemId });
  // The six-digit entry cap lives in the reducer, not here — a component that
  // enforced it would be a second place the rule could drift (SC-010).
  const press = (key: string) => dispatch({ type: 'KEYPAD', key });
  const selectMethod = (method: PaymentMethod) =>
    dispatch({ type: 'SELECT_METHOD', method });

  // Quantities the grid needs in order to show a stepper on each card (FR-053).
  // Derived on every render rather than mirrored into state: a second copy of
  // the quantity is a second thing that can be wrong.
  const quantities = new Map(state.lines.map((line) => [line.itemId, line.qty]));

  return (
    <div className="grid h-screen w-screen overflow-hidden bg-surface" style={SCREEN_TRACKS}>
      {/* Header — full width, above everything (FR-052). */}
      <div className="col-span-full">
        <AppHeader search={search} onSearch={setSearch} />
      </div>

      {/* Category band — full width, fixed height (FR-016, FR-016a). */}
      {/*
        * The band's track is --size-rail-block whether or not the categories
        * have arrived, so the grid below it does not move as data loads
        * (FR-099, SC-027). This is the "reserve the track, never let content
        * size it" rule the order panel already follows, applied to the one
        * region that now renders from an `await invoke`.
        */}
      <header className="col-span-full" data-region="rail" style={RAIL_REGION}>
        <CategoryRail
          categories={categories}
          counts={counts}
          selected={selected ?? ''}
          onSelect={setSelected}
        />
      </header>

      {/* Nav rail — inline-start, full content height (FR-051). */}
      <NavRail active="order" onNavigate={onNavigate} isAdmin={isAdmin} />

      {/* Item grid — independent scroll container ① (FR-020). */}
      <main className="overflow-y-auto overflow-x-hidden" data-region="grid">
        <ItemGrid
          items={items}
          categoryId={selected ?? ''}
          search={search}
          quantities={quantities}
          onAdd={add}
          onIncrement={increment}
          onDecrement={decrement}
        />
      </main>

      {/* Order panel — pinned inline-end, fixed width, never content-sized. */}
      <aside
        className="grid overflow-hidden bg-surface-raised"
        style={PANEL_TRACKS}
        data-region="panel"
      >
        <OrderPanelTitle count={state.lines.length} />
        <OrderLineList
          lines={state.lines}
          onIncrement={increment}
          onDecrement={decrement}
        />
        <PanelFooter state={state} />
        <PaymentArea state={state} onKey={press} onSelectMethod={selectMethod} />
      </aside>
    </div>
  );
}
