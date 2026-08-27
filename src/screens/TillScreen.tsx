import { useEffect, useMemo, useState } from 'react';
import type { CSSProperties, Dispatch } from 'react';

import type { Category, CategoryId, Item } from '../fixtures/types';
import {
  commitOrder,
  getDataDirectory,
  getSettings,
  isPosError,
  listBankAccounts,
  listCategories,
  listItems,
  markLicenceWarned,
  maySell,
  resolveImage,
} from '../lib/ipc';
import type { BankAccount, LicenceState, Shift } from '../lib/ipc';
import { BankPaymentEntry } from '../components/BankPaymentEntry';
import { DiscountEntry } from '../components/DiscountEntry';
import { PrintRetryBanner } from '../components/PrintRetryBanner';
import { OrderHistoryScreen } from './OrderHistoryScreen';
import { printSale, printSettings } from '../lib/receipt/print';
import type { PrintSettings } from '../lib/receipt/print';
import { receivedMinor, subtotalMinor, totalMinor } from '../lib/orderReducer';
import type { OrderAction, OrderState, PaymentMethod } from '../lib/orderReducer';
import { AppHeader } from '../components/AppHeader';
import { LicenceGate } from '../components/LicenceGate';
import { CategoryRail } from '../components/CategoryRail';
import { Action } from '../components/FormKit';
import { ItemGrid } from '../components/ItemGrid';
import { NavRail } from '../components/NavRail';
import { OrderLineList, OrderPanelTitle } from '../components/OrderPanel';
import { PanelFooter } from '../components/PanelFooter';
import { PaymentArea } from '../components/PaymentArea';
import { PayoutScreen } from './PayoutScreen';
import { ShiftCloseScreen } from './ShiftCloseScreen';
import { ShiftReportScreen } from './ShiftReportScreen';
import { ShiftOpenScreen } from './ShiftOpenScreen';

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
 * ---------------------------------------------------------------------------
 * THE PANEL RUNS THE WHOLE SIDE OF THE SCREEN (Ruling C)
 * ---------------------------------------------------------------------------
 * It used to start below the category band, because the band spanned the full
 * width and took the second row from edge to edge. The reference does not do
 * that: its order panel runs from under the app header to the bottom of the
 * window, and its menu tabs sit INSIDE the content column beside it.
 *
 * That was not only a resemblance problem. The panel's chrome — title, totals,
 * payment area — is fixed height by design, so every pixel the band took from
 * the top of the panel came out of the one track that flexes, the line list.
 * At the band's old height that left the list barely two rows tall, which is
 * why an order of four items showed one and a half of them and scrolled.
 *
 * So the band now spans the nav and grid columns only, and the panel spans the
 * band's row and the content row together. The list gains the band's full
 * height and then some, because Ruling C brought the chrome down with it.
 *
 * FR-016a required the full-width band, on a measurement about eight tiles
 * being too narrow inside the content column. That measurement was taken at
 * Constitution XI-a's density; at the reference's the tiles fit, and the band
 * scrolls when they do not.
 */

interface TillScreenProps {
  state: OrderState;
  dispatch: Dispatch<OrderAction>;
  /** Nav-rail navigation. Optional so the screen still stands alone in a spec. */
  onNavigate?: (id: string) => void;
  /** T117 — a cashier is shown no administrative destination at all. */
  isAdmin?: boolean;
  /**
   * T138 — the open shift, or `null` (FR-040).
   *
   * `null` means **the till is unavailable**: not an empty till and not an
   * error, but a different screen with exactly one action on it. Optional so
   * that feature 001's specs, which know nothing about shifts, still mount the
   * selling frame.
   */
  shift?: Shift | null;
  /** Required by every mutating shift command (FR-037, SC-010). */
  userId?: string;
  /** Refetch the shift after it is opened or closed. */
  onShiftChanged?: () => void;
  /**
   * 004 — what the till SHOWS about the licence. Optional so feature 001's
   * specs, which know nothing about licensing, still mount the selling frame.
   *
   * It is never the control. A sale is stopped by `LicenceRequired` coming back
   * from `commitOrder`, and nothing here is permitted to decide otherwise.
   */
  licence?: LicenceState | null;
  /** Refetch after a sale consumes a free order, and after an activation. */
  onLicenceChanged?: () => void;
}

/**
 * What is occupying the grid track (design-plan-002.md §B.1.0).
 *
 * The interruption **replaces the item grid** and leaves the frame standing —
 * header, nav rail and order panel stay exactly where they are, at full
 * contrast, with no backdrop and no dimming. There is no overlay layer in this
 * application, so `position: fixed`, z-index, and focus traps are not merely
 * unused here; they are unavailable.
 */
type Interruption =
  | 'none'
  | 'shift'
  | 'payout'
  | 'close'
  /* T167 — Story 5. */
  | 'discount'
  | 'bank'
  | 'history'
  /* T216 — Story 7. The cashier's own shift report, and the ONLY route they
   * have to one: there is no picker here and `shift_report` refuses them any
   * shift but their own (FR-090a, SC-009a). */
  | 'report'
  /* 004 — the commercial gate. The licence surface takes the grid track like
   * every other interruption, which is what keeps FR-015 true: this is not a
   * third full-screen takeover, it is the same slab the cashier already knows
   * from discount, void, payout and shift close. */
  | 'licence';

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

/*
 * What the flexing track actually gets, at the two binding resolutions:
 *
 *   1366×768   768 − 64 header = 704 panel
 *              704 − 44 title − 84 footer − 244 payment = 332 list ≈ 5.9 rows
 *   1920×1080 1080 − 64 header = 1016 panel
 *             1016 − 44 − 84 − 244 = 644 list ≈ 11.5 rows
 *
 * Against 176 and 2.3 rows before Ruling C. Two changes bought it and both were
 * needed: the panel gained the category band's row, and the chrome came down to
 * the reference's density.
 */

const RAIL_REGION: CSSProperties = {
  blockSize: 'var(--size-rail-block)',
  // Row 2, and the first two columns only — the panel beside it starts at the
  // header and this must not run underneath it.
  gridRow: 2,
  gridColumn: '1 / 3',
};

/**
 * The order panel: the band's row AND the content row, at the inline-end.
 *
 * Stated explicitly rather than left to auto-placement, because auto-placement
 * cannot express "two rows tall" — it would drop the panel into the content row
 * beside the grid and leave the band running behind it.
 */
const PANEL_REGION: CSSProperties = {
  gridRow: '2 / 4',
  gridColumn: 3,
};

/**
 * The no-shift frame: header, then everything else. **Two rows, not three** —
 * the category band's row is not merely emptied, it is not declared, so the
 * shift-open screen gets `--size-rail-block` back rather than leaving a bare
 * strip across the top of the screen (T142).
 */
const NO_SHIFT_TRACKS: CSSProperties = {
  gridTemplateRows: ['var(--size-header-block)', '1fr'].join(' '),
  gridTemplateColumns: [
    'var(--size-nav-inline)',
    '1fr', // the grid and panel tracks together — the panel has nothing to show
  ].join(' '),
};

export function TillScreen({
  state,
  dispatch,
  onNavigate,
  isAdmin = false,
  shift = null,
  userId,
  onShiftChanged,
  licence = null,
  onLicenceChanged,
}: TillScreenProps) {
  // View state, deliberately NOT in the order reducer: neither which category is
  // filtered nor what is typed in the search box is part of the order, and
  // neither must survive into it.
  const [selected, setSelected] = useState<CategoryId | null>(null);
  const [search, setSearch] = useState('');
  const [interruption, setInterruption] = useState<Interruption>('none');

  /*
   * 004 FR-008 — the one-time notice, three free orders from the end.
   *
   * It fires HERE rather than at the block, and that is the whole point: a shop
   * warned at the moment of refusal is a shop that discovers the problem with a
   * customer at the counter. Three orders of warning is enough to photograph the
   * request code and send it while the kitchen is quiet.
   *
   * `shouldWarn` is decided in Rust and cleared by `markLicenceWarned`, so it is
   * once per term and not once per launch. It also waits for `interruption` to
   * be clear: interrupting a shift close or a discount to mention the trial
   * would be the notice choosing the worst possible moment.
   */
  useEffect(() => {
    if (!licence?.shouldWarn || interruption !== 'none') return;
    setInterruption('licence');
    void markLicenceWarned().then(() => onLicenceChanged?.());
    // `licence.shouldWarn` is the trigger; re-running on every licence refetch
    // is harmless because Rust has already cleared the flag by then.
  }, [licence?.shouldWarn, interruption, onLicenceChanged]);
  const [bankAccounts, setBankAccounts] = useState<BankAccount[]>([]);
  const [thresholdMinor, setThresholdMinor] = useState(0);
  /** A refusal from `commit_order`, shown without losing the order. */
  const [commitRefusal, setCommitRefusal] = useState<string | undefined>();
  const [committing, setCommitting] = useState(false);
  const [printing, setPrinting] = useState<PrintSettings | null>(null);
  /**
   * T197 — orders whose documents did not print (FR-076).
   *
   * Held here rather than read back from `list_print_jobs`, because the banner
   * is about **this session's** failures: a job left `failed` from last night
   * is the settings screen's business, not a banner in front of the next
   * customer. Retrying re-renders from the stored order, so the id is all
   * that needs keeping.
   */
  const [unprinted, setUnprinted] = useState<{ orderId: string; method: PaymentMethod }[]>(
    [],
  );
  const [retrying, setRetrying] = useState(false);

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
      const [categoryRows, itemRows, dataDir, accounts, settings] = await Promise.all([
        listCategories(false),
        listItems(false),
        getDataDirectory(),
        // T167 — needed to resolve the chosen account's name in the payment
        // area, and to populate the bank interruption without a second fetch
        // that could disagree with this one.
        listBankAccounts(false),
        getSettings(),
      ]);

      setBankAccounts(accounts);
      // FR-051. A missing or malformed setting reads as 0, which is the
      // conservative direction: every discount then needs authorization. The
      // same default `commit_order` applies in Rust.
      setThresholdMinor(Number(settings.discount_threshold_minor ?? '0') || 0);
      // T200 — the paper width and the restaurant name, read once. The width
      // drives the renderer and nothing else about either document.
      setPrinting(printSettings(settings));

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
  /*
   * Story 7 — Ruling B. Distinct from decrementing to zero: this is the whole
   * line, at one tap, whatever its quantity. Every figure in the panel is
   * derived from `state.lines`, so nothing else here has to know it happened.
   */
  const remove = (itemId: string) => dispatch({ type: 'REMOVE_LINE', itemId });
  // The six-digit entry cap lives in the reducer, not here — a component that
  // enforced it would be a second place the rule could drift (SC-010).
  const press = (key: string) => dispatch({ type: 'KEYPAD', key });
  const selectMethod = (method: PaymentMethod) =>
    dispatch({ type: 'SELECT_METHOD', method });

  // Quantities the grid needs in order to show a stepper on each card (FR-053).
  // Derived on every render rather than mirrored into state: a second copy of
  // the quantity is a second thing that can be wrong.
  const quantities = new Map(state.lines.map((line) => [line.itemId, line.qty]));

  /*
   * T167 — the commit (FR-058).
   *
   * **One call.** The lines carry their own snapshots, taken at add time by
   * the reducer, so `commit_order` never reads `items` for a name or a price
   * and the receipt reflects exactly what was on screen when the cashier
   * tapped (Principle IV, FR-060).
   *
   * **Printing is explicitly NOT part of this** (FR-075, Principle IX). The
   * sale is committed by this command and nothing else; the print job is
   * enqueued after it returns, in Story 6. A printer that is unreachable
   * cannot reach back into a transaction that has already closed — which is
   * what makes SC-021 structural rather than careful.
   *
   * A refusal keeps the order intact. Every one of the three — an unauthorized
   * discount, a short cash payment, an incomplete bank payment — is something
   * the cashier can act on and retry, and clearing the order would throw away
   * work in front of a waiting customer.
   */
  /*
   * Everything the sale needs is present.
   *
   * **The courtesy, not the control.** Each of these is re-decided in Rust:
   * FR-057 refuses a short cash payment and FR-054 refuses an incomplete bank
   * payment, regardless of what this expression concluded. Disabling the
   * action here means the cashier does not press a button that cannot work —
   * it is not what makes the rule true.
   */
  const canCommit =
    state.lines.length > 0 &&
    (state.method === 'cash'
      ? receivedMinor(state) >= totalMinor(state)
      : state.bankAccountId !== null && state.referenceNo.trim() !== '');

  const commit = async () => {
    if (!shift || !userId || state.lines.length === 0) return;
    setCommitting(true);
    setCommitRefusal(undefined);
    const method = state.method;
    try {
      const committed = await commitOrder(
        {
          shiftId: shift.id,
          lines: state.lines.map((line) => ({
            itemId: line.itemId,
            nameAtSale: line.name,
            unitPriceAtSaleMinor: line.unitPriceMinor,
            categoryNameAtSale: line.categoryNameAtSale,
            qty: line.qty,
          })),
          discount: state.discount
            ? {
                kind: state.discount.kind,
                value: state.discount.value,
                authorizedByUserId: state.discountAuthorizedByUserId,
              }
            : null,
          payment: {
            method: state.method,
            bankAccountId: state.method === 'bank' ? state.bankAccountId : null,
            referenceNo: state.method === 'bank' ? state.referenceNo : null,
            receivedMinor: state.method === 'cash' ? receivedMinor(state) : null,
          },
        },
        userId,
      );

      // The till is ready for the next customer the instant the call returns.
      dispatch({ type: 'RESET' });

      // 004 FR-006. The sale consumed a free order, so the chip is now stale.
      // A no-op on an activated machine — the count stops moving there.
      onLicenceChanged?.();

      /*
       * T197 — printing starts HERE, after the commit has returned, and is
       * deliberately NOT awaited (FR-075, SC-021).
       *
       * Awaiting it would put the printer's timeout between the cashier and
       * the next customer, which is the freeze SC-021 exists to prevent — the
       * transport waits up to three seconds per document on an unreachable
       * printer, and there are two documents.
       *
       * A failure surfaces as the retry banner. It cannot reach the sale:
       * `commit_order` has already returned, and nothing below touches a
       * financial row.
       */
      if (printing) {
        void (async () => {
          const results = await printSale(committed.orderId, printing, method);
          if (results.some((r) => r.status === 'rejected')) {
            setUnprinted((current) => [
              ...current,
              { orderId: committed.orderId, method },
            ]);
          }
        })();
      }
    } catch (error) {
      /*
       * 004 FR-011. A licence block is not an ordinary refusal, and it does not
       * belong in the refusal slab: that surface says "the order was not
       * completed" and offers `حسنًا`, which here would leave the cashier
       * exactly where they started with nothing to do about it.
       *
       * Branching on `kind` and not on the message text — the message is free
       * to be reworded, and matching prose would break the first time it is.
       *
       * The order itself is untouched (FR-012). `RESET` is above, on the
       * success path only, so every line the cashier built is still in the
       * panel behind this surface at full contrast.
       */
      if (isPosError(error) && error.kind === 'LicenceRequired') {
        onLicenceChanged?.();
        setInterruption('licence');
        return;
      }
      setCommitRefusal(
        isPosError(error)
          ? error.message
          : 'تعذّر إتمام الطلب. أعد المحاولة، وإذا تكرر الخطأ راجع المدير.',
      );
    } finally {
      setCommitting(false);
    }
  };

  /*
   * T198 — retry every unprinted sale (FR-076, SC-022).
   *
   * Re-rendered from the STORED order, which is what makes the reprint
   * byte-identical to the original: `order_items` snapshots name, price and
   * category, so `get_order` a week later produces the same document
   * (Principle IV). And it creates **no new financial record** — `printSale`
   * touches `print_jobs` and nothing else.
   *
   * Anything that fails again stays in the list, so the banner is honest about
   * what is still outstanding rather than clearing optimistically.
   */
  const retryPrints = async () => {
    if (!printing) return;
    setRetrying(true);
    const stillFailing: typeof unprinted = [];
    for (const pending of unprinted) {
      const results = await printSale(pending.orderId, printing, pending.method);
      if (results.some((r) => r.status === 'rejected')) stillFailing.push(pending);
    }
    setUnprinted(stillFailing);
    setRetrying(false);
  };

  const navigate = (id: string) => {
    // The rail's own destination for the shift stays inside this screen: it is
    // not a route, it is an interruption of the one the cashier is already on.
    if (id === 'shift') {
      setInterruption('shift');
      return;
    }
    onNavigate?.(id);
  };

  /*
   * T138 — FR-040. With no open shift there is no till.
   *
   * The shift-open screen takes the grid track AND the panel track, per
   * §B.1.1 rule 6: the panel has no order to show, and there is nothing to go
   * back to, so this is the one interruption in the pass with no `إلغاء`.
   *
   * The header and the rail persist around it — the cashier can still sign
   * out, which is the only other thing they could legitimately want to do.
   */
  if (shift === null && userId) {
    return (
      <div className="grid h-screen w-screen overflow-hidden" style={NO_SHIFT_TRACKS}>
        <div className="col-span-full">
          <AppHeader search={search} onSearch={setSearch} licence={licence} />
        </div>
        {/*
          * T142 — NO reserved category band here.
          *
          * The first build rendered the band's track empty, by reflex, on the
          * "reserve the track so nothing shifts as data loads" rule. The
          * screenshot showed it for what it is: an unexplained empty strip
          * across the top of the screen.
          *
          * That rule exists so a region does not MOVE when its data arrives.
          * On this screen the data is never arriving — there is no menu to
          * show, because there is no till. Reserving space for it is reserving
          * space for nothing.
          */}
        <NavRail active="shift" onNavigate={onNavigate} isAdmin={isAdmin} />
        <div className="overflow-hidden" data-region="grid">
          <ShiftOpenScreen
            userId={userId}
            onOpened={() => onShiftChanged?.()}
          />
        </div>
      </div>
    );
  }

  return (
    <div
      /*
       * No `bg-surface` here any more: the frame lets the page's branded ground
       * through. Every region inside it — the header, the rail, the band's
       * chips, the cards, the order panel — is opaque on its own, so the
       * drawing shows in the grid's gutters and behind nothing that has to be
       * read.
       */
      className="grid h-screen w-screen overflow-hidden"
      style={SCREEN_TRACKS}
    >
      {/* Header — full width, above everything (FR-052). */}
      <div className="col-span-full">
        <AppHeader search={search} onSearch={setSearch} licence={licence} />
      </div>

      {/* Category band — the nav and grid columns, NOT the panel's (Ruling C). */}
      {/*
        * The band's track is --size-rail-block whether or not the categories
        * have arrived, so the grid below it does not move as data loads
        * (FR-099, SC-027). This is the "reserve the track, never let content
        * size it" rule the order panel already follows, applied to the one
        * region that now renders from an `await invoke`.
        */}
      <header data-region="rail" style={RAIL_REGION}>
        <CategoryRail
          categories={categories}
          counts={counts}
          selected={selected ?? ''}
          onSelect={setSelected}
        />
      </header>

      {/* Nav rail — inline-start, full content height (FR-051). */}
      <NavRail
        active={interruption === 'none' ? 'order' : 'shift'}
        onNavigate={navigate}
        isAdmin={isAdmin}
      />

      {/*
        * The grid track — the item grid, or whatever is interrupting it
        * (§B.1.0). Same element, same track, same overflow behaviour: the
        * interruption is a different surface on the instrument, not a layer
        * above it. Independent scroll container ① (FR-020).
        */}
      <main className="flex flex-col overflow-y-auto overflow-x-hidden" data-region="grid">
        {/*
          * §B.1.6 — docked to the block-start of the grid region, taking its
          * height from the grid's own scroll area rather than overlaying it.
          * Nothing is hidden behind it: the grid has `--size-touch-action`
          * less room and scrolls, which it already does.
          *
          * Inside `<main>` rather than above it, so the frame's grid tracks —
          * and therefore the order panel and the nav rail — do not move when a
          * printer fails (FR-099).
          */}
        <PrintRetryBanner
          failedCount={unprinted.length}
          retrying={retrying}
          onRetry={() => void retryPrints()}
          // Dismissing hides the notice and LEAVES THE JOBS QUEUED — the
          // table survives a restart, so this is not discarding (FR-077).
          onDismiss={() => setUnprinted([])}
        />

        {interruption === 'none' && !commitRefusal ? (
          <ItemGrid
            items={items}
            categories={categories}
            categoryId={selected ?? ''}
            search={search}
            quantities={quantities}
            onAdd={add}
            onIncrement={increment}
            onDecrement={decrement}
          />
        ) : null}

        {interruption === 'shift' && shift ? (
          <ShiftActions
            onPayout={() => setInterruption('payout')}
            onClose={() => setInterruption('close')}
            onHistory={() => setInterruption('history')}
            onReport={() => setInterruption('report')}
            onCancel={() => setInterruption('none')}
          />
        ) : null}

        {interruption === 'report' && shift && userId ? (
          <ShiftReportScreen
            shiftId={shift.id}
            userId={userId}
            printing={printing}
            // The name already came back with the print settings (T200), so it
            // is not fetched a second time here — two reads of one setting are
            // two answers that can disagree.
            restaurantName={printing?.restaurantName ?? ''}
            onClose={() => setInterruption('shift')}
          />
        ) : null}

        {/*
          * A commit refusal is an interruption, not a panel notice.
          *
          * The panel has no free track (see PaymentArea's budget), and a
          * refused sale genuinely IS an interruption — the cashier has a
          * customer waiting and has to do something before trying again. It
          * shows the Arabic message unchanged, because that message already
          * states what went wrong and what to do (FR-098), and it keeps the
          * order intact: dismissing returns to exactly the till that was
          * refused, with every line still on it.
          */}
        {commitRefusal ? (
          <div
            className="flex h-full w-full flex-col items-center overflow-y-auto"
            style={{
              backgroundColor: 'var(--color-surface-raised)',
              padding: 'var(--space-8)',
              gap: 'var(--space-6)',
            }}
            data-screen="commit-refused"
          >
            <h1 className="font-display text-total text-ink">لم يتم إتمام الطلب</h1>
            <p
              className="font-body text-line text-center"
              data-figure="commit-refusal"
              style={{
                color: 'var(--color-alert)',
                maxInlineSize: 'var(--size-keypad-float-inline)',
              }}
            >
              {commitRefusal}
            </p>
            <p
              className="font-body text-footer-label text-center"
              style={{ color: 'var(--color-ink-muted)' }}
            >
              الطلب كما هو.
            </p>
            <Action
              name="dismiss-refusal"
              label="حسنًا"
              onClick={() => setCommitRefusal(undefined)}
            />
          </div>
        ) : null}

        {interruption === 'payout' && shift && userId ? (
          <PayoutScreen
            shiftId={shift.id}
            userId={userId}
            onRecorded={() => setInterruption('none')}
            onCancel={() => setInterruption('shift')}
          />
        ) : null}

        {interruption === 'close' && shift && userId ? (
          <ShiftCloseScreen
            shift={shift}
            userId={userId}
            onClosed={() => {
              setInterruption('none');
              onShiftChanged?.();
            }}
            onCancel={() => setInterruption('shift')}
          />
        ) : null}

        {interruption === 'discount' ? (
          <DiscountEntry
            subtotalMinor={subtotalMinor(state)}
            thresholdMinor={thresholdMinor}
            hasDiscount={state.discount !== null}
            onApply={(discount, authorizedByUserId) => {
              dispatch({ type: 'SET_DISCOUNT', discount, authorizedByUserId });
              setInterruption('none');
            }}
            onClear={() => {
              dispatch({ type: 'CLEAR_DISCOUNT' });
              setInterruption('none');
            }}
            onCancel={() => setInterruption('none')}
          />
        ) : null}

        {interruption === 'bank' ? (
          <BankPaymentEntry
            bankAccountId={state.bankAccountId}
            referenceNo={state.referenceNo}
            onChoose={(bankAccountId) =>
              dispatch({ type: 'SELECT_BANK_ACCOUNT', bankAccountId })
            }
            onReference={(referenceNo) => dispatch({ type: 'SET_REFERENCE', referenceNo })}
            onDone={() => setInterruption('none')}
            onCancel={() => setInterruption('none')}
          />
        ) : null}

        {interruption === 'history' && shift && userId ? (
          <OrderHistoryScreen
            shiftId={shift.id}
            userId={userId}
            printing={printing}
            onClose={() => setInterruption('shift')}
          />
        ) : null}

        {/*
          * 004 — the licence surface, in the grid track like every other
          * interruption. Reached two ways: a sale refused with
          * `LicenceRequired`, and the one-time notice near the end of the trial.
          *
          * `onDismiss` is offered only while the machine can still sell. Once
          * it cannot, there is nothing to go back to — the item grid behind
          * this surface would accept taps that produce the same refusal — so
          * the only ways out are activating or leaving the till by the rail,
          * which stays available (FR-013).
          */}
        {interruption === 'licence' && licence && userId ? (
          <LicenceGate
            licence={licence}
            userId={userId}
            onActivated={() => {
              onLicenceChanged?.();
              setInterruption('none');
            }}
            onDismiss={maySell(licence) ? () => setInterruption('none') : undefined}
          />
        ) : null}
      </main>

      {/* Order panel — pinned inline-end, fixed width, never content-sized. */}
      <aside
        className="grid overflow-hidden bg-surface-raised"
        style={{
          ...PANEL_REGION,
          ...PANEL_TRACKS,
          // The same hairline the header and the nav rail use on their own
          // edges. Three regions of chrome, one device separating each of them
          // from the content.
          borderInlineStartWidth: 'var(--size-hairline)',
          borderInlineStartStyle: 'solid',
          borderInlineStartColor: 'var(--color-hairline)',
        }}
        data-region="panel"
      >
        <OrderPanelTitle
          count={state.lines.length}
          onEditDiscount={
            state.lines.length > 0 ? () => setInterruption('discount') : undefined
          }
        />
        <OrderLineList
          lines={state.lines}
          onIncrement={increment}
          onDecrement={decrement}
          onRemove={remove}
        />
        <PanelFooter state={state} />
        <PaymentArea
          state={state}
          onKey={press}
          onSelectMethod={selectMethod}
          onEditBank={() => setInterruption('bank')}
          bankAccountName={
            bankAccounts.find((a) => a.id === state.bankAccountId)?.displayName ?? null
          }
          onCommit={() => void commit()}
          canCommit={canCommit}
          committing={committing}
          refusal={commitRefusal}
        />
      </aside>
    </div>
  );
}

/*
 * What `الورديّة` on the rail opens.
 *
 * Two things can be done to an open shift — record a payout and close it — and
 * both are interruptions of the till rather than destinations away from it.
 * This is the branch, and it instantiates the approved Pass B slab exactly:
 * title, one sentence of what to do, actions in a fixed row at the block-end,
 * dismissal as `إلغاء` and nothing else (§B.1.1 rules 1–5).
 *
 * It is not a fourth pattern. Putting the two actions on the rail instead
 * would have been — the rail carries destinations, and neither of these is one.
 */
function ShiftActions({
  onPayout,
  onClose,
  onHistory,
  onReport,
  onCancel,
}: {
  onPayout: () => void;
  onClose: () => void;
  onHistory: () => void;
  onReport: () => void;
  onCancel: () => void;
}) {
  return (
    <div
      /* §B.2.3 — block-start, not centred. See ShiftOpenScreen. */
      className="flex h-full w-full flex-col items-center overflow-y-auto"
      style={{
        backgroundColor: 'var(--color-surface-raised)',
        padding: 'var(--space-8)',
        gap: 'var(--space-6)',
      }}
      data-screen="shift-actions"
    >
      <div className="flex flex-col items-center" style={{ gap: 'var(--space-3)' }}>
        <h1 className="font-display text-total text-ink">الورديّة</h1>
        <p
          className="font-body text-line text-center"
          style={{
            color: 'var(--color-ink-muted)',
            maxInlineSize: 'var(--size-keypad-float-inline)',
          }}
        >
          الوردية مفتوحة. سجّل صرفًا من الدرج، أو أقفلها وسلّم النقد.
        </p>
      </div>

      <div className="flex flex-col" style={{ gap: 'var(--space-4)' }}>
        {/*
          * Order history lives here rather than on the rail (§C.1.5): it is
          * scoped to the current shift, a cashier needs it to void, and the
          * rail carries destinations — none of these three is one.
          */}
        <Action name="open-history" label="طلبات الوردية" onClick={onHistory} />
        {/*
          * T216 — the cashier's own shift report, on the same reasoning order
          * history is here: it is scoped to the shift they are standing in
          * front of, and the rail carries destinations. There is no picker and
          * no date selection beside it (FR-090a, §C.1.6).
          */}
        <Action name="open-shift-report" label="تقرير الوردية" onClick={onReport} />
        <Action name="open-payout" label="سجّل صرفًا" onClick={onPayout} />
        <Action name="open-close-shift" label="أقفل الوردية" onClick={onClose} />
      </div>

      <Action name="cancel-shift" label="إلغاء" variant="quiet" onClick={onCancel} />
    </div>
  );
}
