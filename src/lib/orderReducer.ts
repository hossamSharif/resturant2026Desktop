import type { CategoryId, Item } from '../fixtures/types';

/*
 * The whole of order and payment state (data-model.md).
 *
 * One reducer over local React state. No Zustand, no Redux, no query library —
 * nothing here is persisted, shared, or fetched, and a state library would be
 * over-engineering (plan.md, State management).
 *
 * Two invariants are maintained here rather than at call sites, because a
 * component that has to remember them will eventually forget:
 *
 *   - a line never exists at quantity zero (FR-023)
 *   - the received-amount entry never exceeds six digits (SC-010)
 */

/**
 * Keypad entry is capped so a mash cannot produce a figure that breaks the
 * panel width SC-010 protects. Six digits is 999,999 SDG.
 *
 * The cap must never sit below a reachable order total, or the cashier cannot
 * tender what is owed and the till dead-ends in a permanent underpayment. At
 * five digits it did: the priciest item is 9,500 SDG, so eleven taps produced a
 * 113,800 SDG total against a 99,999 SDG ceiling. One of every item on the menu
 * is 165,400 SDG, so six digits clears the whole catalogue with room to spare.
 *
 * Six digits was measured against the constraint that fixed five, rather than
 * assumed: at 1366×768 a six-digit change figure occupies roughly two thirds of
 * the change window's inline size and the panel holds its declared width.
 * tests/e2e/large-order-limits.spec.ts asserts both, in real pixels.
 */
const MAX_ENTRY_DIGITS = 6;

/**
 * The order-level discount. A **display-only fixture value** until Story 5
 * replaces it with real entry, resolution, and authorization (FR-049 … FR-053).
 *
 * T014 — 200 whole pounds. Under feature 001 this read `20_000`, meaning the
 * same 200 SDG in piastres; one minor unit is now one whole pound (FR-093a).
 */
const FIXTURE_DISCOUNT_MINOR = 200;

export type PaymentMethod = 'cash' | 'bank';

/**
 * One line of the order under construction.
 *
 * The three snapshot fields — `name`, `unitPriceMinor`, `categoryNameAtSale` —
 * are Constitution Principle IV's triple, and they map one-to-one onto
 * `order_items.name_at_sale`, `unit_price_at_sale_minor`, and
 * `category_name_at_sale`. `commit_order` takes them from here rather than
 * reading them from `items`, so **the price cannot shift between building the
 * order and settling it** (contracts/commands.md, FR-060).
 *
 * `categoryId` is a *view* concern — it resolves the plate colour through
 * `categoryStyle.ts`. It is not what gets stored, and it is not a substitute
 * for the name: a category renamed after the sale must not rewrite the
 * receipt (SC-015).
 */
export interface OrderLine {
  itemId: string;
  /** Copied from the item at add time — Constitution Principle IV's shape. */
  name: string;
  /** Copied at add time. */
  unitPriceMinor: number;
  /**
   * T028 — the third snapshot, completing Principle IV's triple.
   *
   * Feature 001 carried only the name and the unit price, because nothing was
   * persisted. FR-060 requires all three on the stored line, and the product
   * report groups on `category_name_at_sale`; deriving it at commit time from
   * `categoryId` would read the category's name as it is *then*, which is
   * exactly the join Principle IV forbids.
   */
  categoryNameAtSale: string;
  /** View-only: resolves the plate colour. Never stored as the snapshot. */
  categoryId: CategoryId;
  /** Integer >= 1. The reducer never holds a zero. */
  qty: number;
}

export interface OrderState {
  /** Insertion-ordered. Order is stable across quantity edits (FR-015). */
  lines: OrderLine[];
  discountMinor: number;
  method: PaymentMethod;
  /**
   * The keypad entry, as the digits the cashier actually pressed, in whole
   * pounds. Held as a string rather than a number because `⌫` removes a
   * *digit*, and because the five-digit cap is a property of the entry rather
   * than of its value. `receivedMinor` derives the amount from it.
   */
  receivedEntry: string;
}

export type OrderAction =
  /**
   * The category NAME travels with the action rather than being looked up in
   * the reducer (T028). The reducer has no access to the category list — and
   * should not acquire one, because that list arrives from `list_categories`
   * and a reducer that fetched would stop being a pure function of its inputs.
   */
  | { type: 'ADD_ITEM'; item: Item; categoryName: string }
  | { type: 'INCREMENT'; itemId: string }
  | { type: 'DECREMENT'; itemId: string }
  | { type: 'SELECT_METHOD'; method: PaymentMethod }
  | { type: 'KEYPAD'; key: string };

export const initialOrderState: OrderState = {
  lines: [],
  discountMinor: FIXTURE_DISCOUNT_MINOR,
  method: 'cash',
  receivedEntry: '',
};

/* ---------------------------------------------------------------------------
 * Derived figures. Computed here, never stored — a stored copy is a value that
 * can disagree with its inputs.
 * ------------------------------------------------------------------------ */

/** `unitPriceMinor × qty`. Never a field on the line. */
export const lineTotalMinor = (line: OrderLine): number =>
  line.unitPriceMinor * line.qty;

export const subtotalMinor = (state: OrderState): number =>
  state.lines.reduce((sum, line) => sum + lineTotalMinor(line), 0);

/**
 * The part of the discount the order can actually absorb. A discount larger
 * than the subtotal is only ever applied down to zero, so the three figures the
 * footer shows always reconcile: subtotal − applied discount = total. Showing
 * the full `discountMinor` instead let the empty order read `0 − 200 = 0`.
 */
export const appliedDiscountMinor = (state: OrderState): number =>
  Math.min(state.discountMinor, subtotalMinor(state));

/** Subtotal minus the discount the order can absorb. Never negative. */
export const totalMinor = (state: OrderState): number =>
  subtotalMinor(state) - appliedDiscountMinor(state);

/**
 * The keypad enters whole pounds, and a minor unit **is** a whole pound
 * (FR-093a), so there is no conversion to do.
 *
 * T014 — feature 001 multiplied by 100 here. That multiplication was the
 * second half of the piastre assumption `money.ts` carried, and removing only
 * one of the two would have produced a change figure a hundred times out.
 *
 * FR-093b's corollary is visible right here: the entry is a string of digits
 * with no decimal separator anywhere in it, because there is nothing below a
 * pound to enter (SC-012a).
 */
export const receivedMinor = (state: OrderState): number =>
  state.receivedEntry === '' ? 0 : Number(state.receivedEntry);

/**
 * `receivedMinor − totalMinor`. **May be negative**, and the sign is carried
 * into the presentation layer rather than stripped: a negative value is an
 * underpayment and gets a genuinely distinct treatment (FR-030), not a
 * formatting variant of a positive one.
 */
export const changeDueMinor = (state: OrderState): number =>
  receivedMinor(state) - totalMinor(state);

/* ---------------------------------------------------------------------------
 * Keypad entry semantics (data-model.md, asserted by tests/unit/orderReducer)
 * ------------------------------------------------------------------------ */

function applyKey(entry: string, key: string): string {
  if (key === 'back') return entry.slice(0, -1);

  const appended =
    key === '00' ? '00' : /^[0-9]$/.test(key) ? key : null;
  if (appended === null) return entry;

  // A leading zero would let the entry read `007`. Nothing is appended until
  // there is a significant digit.
  if (entry === '' && Number(appended) === 0) return entry;

  // Append what fits. `00` against a four-digit entry contributes one zero
  // rather than being rejected outright, which is what a cashier expects from
  // a till keypad.
  return (entry + appended).slice(0, MAX_ENTRY_DIGITS);
}

/* ---------------------------------------------------------------------------
 * The reducer
 * ------------------------------------------------------------------------ */

export function orderReducer(state: OrderState, action: OrderAction): OrderState {
  switch (action.type) {
    case 'ADD_ITEM': {
      const { item, categoryName } = action;
      const existing = state.lines.findIndex((l) => l.itemId === item.id);

      if (existing !== -1) {
        // Increment in place. Rebuilding the array in a different order here is
        // how FR-015 gets broken without anyone noticing.
        return {
          ...state,
          lines: state.lines.map((line, i) =>
            i === existing ? { ...line, qty: line.qty + 1 } : line,
          ),
        };
      }

      return {
        ...state,
        lines: [
          ...state.lines,
          {
            itemId: item.id,
            name: item.name,
            unitPriceMinor: item.priceMinor,
            categoryNameAtSale: categoryName,
            categoryId: item.categoryId,
            qty: 1,
          },
        ],
      };
    }

    case 'INCREMENT':
      return {
        ...state,
        lines: state.lines.map((line) =>
          line.itemId === action.itemId ? { ...line, qty: line.qty + 1 } : line,
        ),
      };

    case 'DECREMENT': {
      const lines: OrderLine[] = [];
      for (const line of state.lines) {
        if (line.itemId !== action.itemId) {
          lines.push(line);
          continue;
        }
        // Reaching zero removes the line (FR-023). The reducer never holds one.
        if (line.qty > 1) lines.push({ ...line, qty: line.qty - 1 });
      }
      return { ...state, lines };
    }

    case 'SELECT_METHOD':
      // Changes the selection and nothing else. Nothing is processed, nothing
      // is recorded (Constitution Principle V, spec Assumptions).
      return { ...state, method: action.method };

    case 'KEYPAD':
      return { ...state, receivedEntry: applyKey(state.receivedEntry, action.key) };

    default:
      return state;
  }
}
