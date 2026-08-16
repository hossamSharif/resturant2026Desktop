import type { CategoryId, Item } from '../fixtures/types';
import { resolveDiscountMinor } from './discount';
import type { Discount } from './discount';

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
  /**
   * T151 — the discount **as entered**, not as resolved (FR-049, FR-050).
   *
   * `orders` carries `discount_value` *and* `discount_amount_minor` as two
   * columns for exactly this reason: a receipt has to be able to say "10%"
   * rather than only the pounds it came to, and the resolved figure alone
   * cannot be turned back into the entry — 420 off could have been 10% or a
   * flat 420.
   *
   * Keeping the entry also means a percentage **re-resolves against the
   * current subtotal**: adding an item after discounting changes what the
   * discount comes to, and a frozen figure would leave a receipt whose own
   * three lines do not reconcile.
   *
   * Feature 001 held a display-only `discountMinor: 200` here. That was
   * correct while nothing was persisted and there was no entry, no
   * calculation, and no authorization; applied to a real order it would be a
   * financial defect.
   */
  discount: Discount | null;
  /**
   * FR-052 — who authorized an over-threshold discount. `null` when none was
   * needed. **Cleared whenever the discount changes**, so an order cannot
   * carry an authorization for a discount that no longer exists.
   */
  discountAuthorizedByUserId: string | null;
  method: PaymentMethod;
  /**
   * The keypad entry, as the digits the cashier actually pressed, in whole
   * pounds. Held as a string rather than a number because `⌫` removes a
   * *digit*, and because the five-digit cap is a property of the entry rather
   * than of its value. `receivedMinor` derives the amount from it.
   *
   * **Cash only.** `received_minor` is what the cashier was handed, and a
   * transfer hands over nothing — so switching to bank clears it.
   */
  receivedEntry: string;
  /** FR-054 — bank only. Both this and `referenceNo` are required to commit. */
  bankAccountId: string | null;
  referenceNo: string;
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
  | { type: 'KEYPAD'; key: string }
  /* T151 — Story 5. */
  | {
      type: 'SET_DISCOUNT';
      discount: Discount;
      /** FR-052. `null` when the discount is at or below the threshold. */
      authorizedByUserId: string | null;
    }
  | { type: 'CLEAR_DISCOUNT' }
  | { type: 'SELECT_BANK_ACCOUNT'; bankAccountId: string }
  | { type: 'SET_REFERENCE'; referenceNo: string }
  /** After `commit_order` returns. The till must be ready for the next customer. */
  | { type: 'RESET' };

export const initialOrderState: OrderState = {
  lines: [],
  discount: null,
  discountAuthorizedByUserId: null,
  method: 'cash',
  receivedEntry: '',
  bankAccountId: null,
  referenceNo: '',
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
 * The part of the discount the order can actually absorb.
 *
 * A discount larger than the subtotal is only ever applied down to zero, so
 * the three figures the footer shows always reconcile: subtotal − applied
 * discount = total. Showing the entered figure instead let the empty order
 * read `0 − 200 = 0`.
 *
 * The clamp here is **presentation**, not permission: `discountRefusal` in
 * `discount.ts` refuses an over-subtotal discount outright (FR-053), and
 * `commit_order` refuses it again in Rust. This exists so that a state which
 * somehow holds one still renders three figures that add up.
 */
export const appliedDiscountMinor = (state: OrderState): number =>
  state.discount === null
    ? 0
    : Math.min(
        // Re-resolved on every read, so a percentage follows the subtotal.
        resolveDiscountMinor(subtotalMinor(state), state.discount),
        subtotalMinor(state),
      );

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

/**
 * Apply a money-mode keypad key to an entry.
 *
 * **Exported for the Story 4 money slabs** — the opening float, the payout
 * amount, and the counted cash all key an amount on the same pad under the
 * same rules (design-plan-002.md §B.1.3). Three private copies of the
 * six-digit cap and the leading-zero rule would be three places for them to
 * drift, and `tests/unit/orderReducer.test.ts` already pins the semantics.
 *
 * Deliberately **not** shared with `applyPinKey` in `PinEntry.tsx`: a PIN's
 * leading zero is significant (`0421` is not `421`) where an amount's is not,
 * so they are two rules that happen to look alike.
 */
export function applyMoneyKey(entry: string, key: string): string {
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

    case 'SELECT_METHOD': {
      /*
       * Nothing is processed and nothing is recorded here (Principle V) —
       * `commit_order` is the only thing that records a payment.
       *
       * T151 — switching method now CLEARS the other method's fields, and
       * that is not tidiness. The schema has two `CHECK`s enforcing FR-054's
       * shape: a bank payment names both an account and a reference, and a
       * cash payment names neither. Carrying stale fields across a method
       * change would build a payload SQLite is guaranteed to reject, at the
       * last possible moment — after the cashier has taken the money.
       */
      if (action.method === state.method) return state;
      return action.method === 'bank'
        ? { ...state, method: 'bank', receivedEntry: '' }
        : { ...state, method: 'cash', bankAccountId: null, referenceNo: '' };
    }

    case 'KEYPAD':
      return { ...state, receivedEntry: applyMoneyKey(state.receivedEntry, action.key) };

    case 'SET_DISCOUNT':
      /*
       * The authorizer is replaced wholesale, never merged. A cashier who
       * authorizes a large discount, cancels it, and enters a small one must
       * not leave the order carrying an authorization for a discount that no
       * longer exists — that is a record which is false rather than stale, and
       * FR-052 says the column names who authorized *this* discount.
       */
      return {
        ...state,
        discount: action.discount,
        discountAuthorizedByUserId: action.authorizedByUserId,
      };

    case 'CLEAR_DISCOUNT':
      return { ...state, discount: null, discountAuthorizedByUserId: null };

    case 'SELECT_BANK_ACCOUNT':
      return { ...state, bankAccountId: action.bankAccountId };

    case 'SET_REFERENCE':
      return { ...state, referenceNo: action.referenceNo };

    case 'RESET':
      /*
       * The till is ready for the next customer the instant `commit_order`
       * returns. Anything surviving here — a line, a discount, an
       * authorization, a bank reference — is silently carried into somebody
       * else's order, which is the worst class of defect this screen can have.
       *
       * Returning the shared constant rather than spreading it means a field
       * added to `OrderState` later cannot be forgotten here.
       */
      return initialOrderState;

    default:
      return state;
  }
}
