import { beforeEach, describe, expect, it } from 'vitest';

import type { Item } from '../../src/fixtures/types';
import type { Discount } from '../../src/lib/discount';
import {
  appliedDiscountMinor,
  changeDueMinor,
  initialOrderState,
  orderReducer,
  receivedMinor,
  subtotalMinor,
  totalMinor,
  type OrderState,
} from '../../src/lib/orderReducer';

/*
 * T033 — written BEFORE src/lib/orderReducer.ts exists.
 *
 * Constitution Principle XIV makes unit tests non-negotiable for the order
 * state machine, written first. This is the whole of the order and payment
 * state: there is no second store, no persistence, and no async anywhere in
 * it, so everything below is a pure function of (state, action).
 *
 * ---------------------------------------------------------------------------
 * Corrected in feature 002 Story 1 alongside T012, for two reasons
 * ---------------------------------------------------------------------------
 * 1. **The minor unit** (plan.md Deviation 1, FR-093a). Every figure below was
 *    written in piastres and is now in whole pounds. tasks.md names
 *    `money.test.ts` and `fixtures.test.ts`; this file holds just as many
 *    scale-dependent expectations, and leaving it would have meant a suite
 *    that passed while asserting the wrong scale.
 * 2. **`categoryNameAtSale`** (T028). The line now carries all three of
 *    Principle IV's snapshots, so `ADD_ITEM` carries the category name.
 */

const shawarma: Item = {
  id: 'sand-shawarma-lahm',
  name: 'ساندويتش شاورما لحم',
  categoryId: 'sandwiches',
  priceMinor: 1_800,
  isAvailable: true,
  isActive: true,
};
const tea: Item = {
  id: 'shai-naanaa',
  name: 'شاي بالنعناع',
  categoryId: 'hot-drinks',
  priceMinor: 400,
  isAvailable: true,
  isActive: true,
};
const kabab: Item = {
  id: 'kabab-hella',
  name: 'كباب حلة سوداني بالبصل والطماطم',
  categoryId: 'grills',
  priceMinor: 4_500,
  isAvailable: true,
  isActive: true,
};

/** The category names, as the till resolves them before dispatching (T028). */
const CATEGORY_NAME: Record<string, string> = {
  sandwiches: 'ساندويتشات',
  'hot-drinks': 'مشروبات ساخنة',
  grills: 'مشويات',
};

/** Apply a sequence of actions to the initial state. */
const run = (...actions: Parameters<typeof orderReducer>[1][]): OrderState =>
  actions.reduce(orderReducer, initialOrderState);

const add = (item: Item) =>
  ({
    type: 'ADD_ITEM',
    item,
    categoryName: CATEGORY_NAME[item.categoryId] ?? item.categoryId,
  }) as const;
const key = (k: string) => ({ type: 'KEYPAD', key: k }) as const;

/**
 * Apply a discount with no authorizer — the ordinary case, below threshold.
 *
 * A helper rather than an inline action because the discount is now a shape
 * with two fields and it appears in a dozen expectations; the cases that are
 * *about* authorization dispatch `SET_DISCOUNT` directly, so the thing under
 * test is visible at the call site.
 */
const discounted = (state: OrderState, discount: Discount): OrderState =>
  orderReducer(state, { type: 'SET_DISCOUNT', discount, authorizedByUserId: null });

describe('initial state', () => {
  it('starts with no lines', () => {
    expect(initialOrderState.lines).toEqual([]);
  });

  it('preselects cash with no cashier action (FR-027)', () => {
    expect(initialOrderState.method).toBe('cash');
  });

  it('starts with nothing received', () => {
    expect(receivedMinor(initialOrderState)).toBe(0);
  });

  it('starts with no discount (T150, FR-049)', () => {
    // Feature 001 seeded a display-only 200 here, because there was no entry,
    // no calculation and no authorization until Story 5. Story 5 is now, and a
    // fixture discount silently applied to every real order would be a
    // financial defect rather than a placeholder.
    expect(initialOrderState.discount).toBeNull();
    expect(initialOrderState.discountAuthorizedByUserId).toBeNull();
  });

  it('starts with no bank destination and no reference (T150, FR-054)', () => {
    expect(initialOrderState.bankAccountId).toBeNull();
    expect(initialOrderState.referenceNo).toBe('');
  });
});

describe('ADD_ITEM (FR-021)', () => {
  it('appends a new line at quantity 1', () => {
    const s = run(add(shawarma));
    expect(s.lines).toHaveLength(1);
    expect(s.lines[0]).toMatchObject({
      itemId: 'sand-shawarma-lahm',
      name: 'ساندويتش شاورما لحم',
      unitPriceMinor: 1_800,
      categoryId: 'sandwiches',
      qty: 1,
    });
  });

  it('increments the existing line for the same item rather than adding a second', () => {
    const s = run(add(shawarma), add(shawarma), add(shawarma));
    expect(s.lines).toHaveLength(1);
    expect(s.lines[0]?.qty).toBe(3);
  });

  it('copies all three of Principle IV’s snapshots at add time (T028, FR-060)', () => {
    // Name, unit price, AND category name. The third is what the product
    // report groups on and what a receipt reprint reads a year later; deriving
    // it at commit time would read the category's name as it is *then*, which
    // is exactly the join Principle IV forbids (SC-015).
    const s = run(add(kabab));
    expect(s.lines[0]?.name).toBe(kabab.name);
    expect(s.lines[0]?.unitPriceMinor).toBe(kabab.priceMinor);
    expect(s.lines[0]?.categoryNameAtSale).toBe('مشويات');
  });

  it('snapshots the category NAME, not the category id', () => {
    // They are different fields for a reason: `categoryId` resolves the plate
    // colour and is a view concern; `categoryNameAtSale` is what gets stored.
    const s = run(add(tea));
    expect(s.lines[0]?.categoryId).toBe('hot-drinks');
    expect(s.lines[0]?.categoryNameAtSale).toBe('مشروبات ساخنة');
  });

  it('does not store a line total — it is derived', () => {
    const s = run(add(shawarma), add(shawarma));
    expect(s.lines[0]).not.toHaveProperty('lineTotalMinor');
  });

  it('keeps insertion order', () => {
    const s = run(add(shawarma), add(tea), add(kabab));
    expect(s.lines.map((l) => l.itemId)).toEqual([
      'sand-shawarma-lahm',
      'shai-naanaa',
      'kabab-hella',
    ]);
  });
});

describe('quantity edits', () => {
  let base: OrderState;
  beforeEach(() => {
    base = run(add(shawarma), add(tea), add(kabab));
  });

  it('INCREMENT raises quantity by one (FR-022)', () => {
    const s = orderReducer(base, { type: 'INCREMENT', itemId: 'shai-naanaa' });
    expect(s.lines[1]?.qty).toBe(2);
  });

  it('DECREMENT lowers quantity by one', () => {
    const s = [1, 2].reduce(
      (acc) => orderReducer(acc, { type: 'INCREMENT', itemId: 'shai-naanaa' }),
      base,
    );
    const t = orderReducer(s, { type: 'DECREMENT', itemId: 'shai-naanaa' });
    expect(t.lines[1]?.qty).toBe(2);
  });

  it('DECREMENT removes the line at zero (FR-023)', () => {
    const s = orderReducer(base, { type: 'DECREMENT', itemId: 'shai-naanaa' });
    expect(s.lines.map((l) => l.itemId)).toEqual(['sand-shawarma-lahm', 'kabab-hella']);
  });

  it('never holds a zero-quantity line', () => {
    const s = orderReducer(base, { type: 'DECREMENT', itemId: 'shai-naanaa' });
    for (const line of s.lines) expect(line.qty).toBeGreaterThan(0);
  });

  it('keeps line order stable across quantity edits (FR-015)', () => {
    // A line that jumps position when its quantity changes destroys the muscle
    // memory the whole screen is built around.
    const order = base.lines.map((l) => l.itemId);
    let s = base;
    s = orderReducer(s, { type: 'INCREMENT', itemId: 'sand-shawarma-lahm' });
    s = orderReducer(s, { type: 'INCREMENT', itemId: 'kabab-hella' });
    s = orderReducer(s, { type: 'DECREMENT', itemId: 'kabab-hella' });
    s = orderReducer(s, { type: 'INCREMENT', itemId: 'shai-naanaa' });
    expect(s.lines.map((l) => l.itemId)).toEqual(order);
  });

  it('ignores an edit for an item that is not in the order', () => {
    const s = orderReducer(base, { type: 'INCREMENT', itemId: 'not-a-real-item' });
    expect(s.lines).toEqual(base.lines);
  });
});

describe('REMOVE_LINE (Story 7, Ruling B)', () => {
  let base: OrderState;
  beforeEach(() => {
    base = run(add(shawarma), add(tea), add(kabab));
  });

  it('takes the whole line off whatever its quantity', () => {
    // The distinction from DECREMENT, and the only reason this action exists:
    // six units go in one press, not six.
    let s = base;
    for (let i = 0; i < 5; i++) {
      s = orderReducer(s, { type: 'INCREMENT', itemId: 'shai-naanaa' });
    }
    expect(s.lines[1]?.qty).toBe(6);

    s = orderReducer(s, { type: 'REMOVE_LINE', itemId: 'shai-naanaa' });
    expect(s.lines.map((l) => l.itemId)).toEqual(['sand-shawarma-lahm', 'kabab-hella']);
  });

  it('leaves the order of the surviving lines alone (FR-015)', () => {
    const s = orderReducer(base, { type: 'REMOVE_LINE', itemId: 'shai-naanaa' });
    expect(s.lines.map((l) => l.itemId)).toEqual(['sand-shawarma-lahm', 'kabab-hella']);
  });

  it('ignores an id that is not on the order', () => {
    // The panel cannot render a delete for a line it is not showing, so this
    // is a click that arrived after the state moved. It must not throw and it
    // must not clear anything.
    const s = orderReducer(base, { type: 'REMOVE_LINE', itemId: 'not-a-real-item' });
    expect(s.lines).toEqual(base.lines);
  });

  it('empties the order when the last line goes', () => {
    let s = base;
    for (const itemId of ['sand-shawarma-lahm', 'shai-naanaa', 'kabab-hella']) {
      s = orderReducer(s, { type: 'REMOVE_LINE', itemId });
    }
    expect(s.lines).toEqual([]);
    expect(subtotalMinor(s)).toBe(0);
    expect(totalMinor(s)).toBe(0);
  });

  it('drops the removed line out of the subtotal and the total', () => {
    const before = subtotalMinor(base);
    const teaLine = base.lines.find((l) => l.itemId === 'shai-naanaa')!;
    const s = orderReducer(base, { type: 'REMOVE_LINE', itemId: 'shai-naanaa' });
    expect(subtotalMinor(s)).toBe(before - teaLine.unitPriceMinor * teaLine.qty);
    expect(totalMinor(s)).toBe(subtotalMinor(s));
  });

  it('re-resolves a percentage discount against the smaller subtotal', () => {
    // "10% off" is a rule about the order, not a sum captured when it was
    // applied. A discount that stayed at its old value would grow, in
    // proportion, every time a line came off.
    const tenPercent: Discount = { kind: 'percent', value: 10 };
    let s = orderReducer(base, {
      type: 'SET_DISCOUNT',
      discount: tenPercent,
      authorizedByUserId: null,
    });
    const beforeDiscount = appliedDiscountMinor(s);

    s = orderReducer(s, { type: 'REMOVE_LINE', itemId: 'shai-naanaa' });
    expect(appliedDiscountMinor(s)).toBeLessThan(beforeDiscount);
    expect(appliedDiscountMinor(s)).toBe(Math.round(subtotalMinor(s) / 10));
  });

  it('never lets an amount discount outrun the shrinking subtotal', () => {
    // Deleting down to an order cheaper than a fixed discount must not produce
    // a negative total. `appliedDiscountMinor` caps it; this is the assertion
    // that the cap is load-bearing rather than incidental.
    let s = orderReducer(base, {
      type: 'SET_DISCOUNT',
      discount: { kind: 'amount', value: subtotalMinor(base) },
      authorizedByUserId: 'u-admin',
    });
    s = orderReducer(s, { type: 'REMOVE_LINE', itemId: 'sand-shawarma-lahm' });

    expect(appliedDiscountMinor(s)).toBe(subtotalMinor(s));
    expect(totalMinor(s)).toBe(0);
    expect(totalMinor(s)).toBeGreaterThanOrEqual(0);
  });

  it('keeps the cash already keyed, and grows the change instead', () => {
    // A cashier who has counted the notes in their hand and then removes a
    // line wants to see the change go up, not to key the amount again.
    let s = base;
    for (const key of ['9', '0', '0', '0']) {
      s = orderReducer(s, { type: 'KEYPAD', key });
    }
    const paid = receivedMinor(s);
    const before = changeDueMinor(s);

    s = orderReducer(s, { type: 'REMOVE_LINE', itemId: 'shai-naanaa' });
    expect(receivedMinor(s)).toBe(paid);
    expect(changeDueMinor(s)).toBeGreaterThan(before);
    expect(changeDueMinor(s)).toBe(paid - totalMinor(s));
  });
});

describe('derived figures', () => {
  it('subtotal is the sum of unit price x quantity', () => {
    const s = run(add(shawarma), add(shawarma), add(tea));
    expect(subtotalMinor(s)).toBe(1_800 * 2 + 400);
  });

  it('subtotal of an empty order is zero', () => {
    expect(subtotalMinor(initialOrderState)).toBe(0);
  });

  it('total is subtotal minus the applied discount', () => {
    const s = discounted(run(add(kabab)), { kind: 'amount', value: 500 });
    expect(totalMinor(s)).toBe(subtotalMinor(s) - 500);
  });

  it('total is floored at zero and never negative', () => {
    const s = discounted(initialOrderState, { kind: 'amount', value: 5_000 });
    expect(totalMinor(s)).toBe(0);
    const t = discounted(run(add(tea)), { kind: 'amount', value: 5_000 });
    expect(totalMinor(t)).toBe(0);
  });

  it('the applied discount never exceeds what the order can absorb', () => {
    // The footer renders the applied figure, so the three figures reconcile.
    // Showing the full entered discount let the empty order read 0 − 200 = 0.
    expect(appliedDiscountMinor(initialOrderState)).toBe(0);

    const over = discounted(run(add(tea)), { kind: 'amount', value: 5_000 });
    expect(appliedDiscountMinor(over)).toBe(subtotalMinor(over));

    const under = discounted(run(add(kabab)), { kind: 'amount', value: 500 });
    expect(appliedDiscountMinor(under)).toBe(500);
  });

  it('subtotal minus the applied discount equals the total, in every state', () => {
    const states: OrderState[] = [
      initialOrderState,
      run(add(tea)),
      run(add(kabab), add(kabab), add(shawarma)),
      discounted(run(add(tea)), { kind: 'amount', value: 5_000 }),
      discounted(run(add(kabab)), { kind: 'percent', value: 15 }),
    ];
    for (const s of states) {
      expect(subtotalMinor(s) - appliedDiscountMinor(s)).toBe(totalMinor(s));
    }
  });

  it('change due is received minus total and keeps its sign (FR-030)', () => {
    let s = run(add(kabab)); // 4,500 SDG
    s = [...'5000'].reduce((acc, d) => orderReducer(acc, key(d)), s);
    expect(receivedMinor(s)).toBe(5_000);
    expect(changeDueMinor(s)).toBe(5_000 - totalMinor(s));
    expect(changeDueMinor(s)).toBeGreaterThan(0);
  });

  it('change due goes negative on an underpayment', () => {
    let s = run(add(kabab));
    s = [...'1000'].reduce((acc, d) => orderReducer(acc, key(d)), s);
    expect(changeDueMinor(s)).toBeLessThan(0);
  });

  it('reaches a five-digit total and a five-digit change (FR-041, SC-010)', () => {
    // Five digits is >= 10,000 pounds — which is 10_000 minor units now that
    // one minor unit IS the pound (FR-093a).
    let s = initialOrderState;
    for (let i = 0; i < 4; i += 1) s = orderReducer(s, add(kabab)); // 18,000
    s = [...'99999'].reduce((acc, d) => orderReducer(acc, key(d)), s);
    expect(totalMinor(s)).toBeGreaterThanOrEqual(10_000);
    expect(changeDueMinor(s)).toBeGreaterThanOrEqual(10_000);
  });

  it('any total the keypad cap admits can be paid to exactly zero change', () => {
    // The invariant the five-digit cap broke: whatever is owed must be
    // enterable. 25 kababs at 4,500 is 112,300 SDG after the discount — past
    // the old 99,999 ceiling, and reachable in the real catalogue in 12 taps of
    // the dearest item (see tests/e2e/large-order-limits.spec.ts).
    let s = initialOrderState;
    for (let i = 0; i < 25; i += 1) s = orderReducer(s, add(kabab));
    expect(totalMinor(s)).toBeGreaterThan(99_999);

    // The entry is the amount, digit for digit. No `/ 100` any more, and that
    // is the whole point of the correction: what the cashier keys and what is
    // stored are the same number.
    const owed = String(totalMinor(s));
    s = [...owed].reduce((acc, d) => orderReducer(acc, key(d)), s);

    expect(receivedMinor(s)).toBe(totalMinor(s));
    expect(changeDueMinor(s)).toBe(0);
  });
});

describe('the received amount defaults to the exact payment', () => {
  let base: OrderState;
  beforeEach(() => {
    base = run(add(shawarma), add(tea), add(kabab));
  });

  it('reads as the order total before anything is keyed', () => {
    expect(base.receivedTouched).toBe(false);
    expect(receivedMinor(base)).toBe(totalMinor(base));
  });

  it('leaves no change to give, so the sale can be settled untouched', () => {
    expect(changeDueMinor(base)).toBe(0);
  });

  it('follows the total when a line is added afterwards', () => {
    // The reason this is a flag over a seeded entry: a seeded value would still
    // be the OLD total here, and the sale would commit short without anyone
    // seeing it.
    const s = orderReducer(base, { type: 'INCREMENT', itemId: 'shai-naanaa' });
    expect(receivedMinor(s)).toBe(totalMinor(s));
    expect(changeDueMinor(s)).toBe(0);
  });

  it('follows the total when a line is removed afterwards', () => {
    const s = orderReducer(base, { type: 'REMOVE_LINE', itemId: 'shai-naanaa' });
    expect(receivedMinor(s)).toBe(totalMinor(s));
    expect(changeDueMinor(s)).toBe(0);
  });

  it('follows the total when a discount is applied afterwards', () => {
    const s = orderReducer(base, {
      type: 'SET_DISCOUNT',
      discount: { kind: 'percent', value: 10 } as Discount,
      authorizedByUserId: null,
    });
    expect(receivedMinor(s)).toBe(totalMinor(s));
    expect(changeDueMinor(s)).toBe(0);
  });

  it('the first key REPLACES the default rather than appending to it', () => {
    // A cashier handed 10,000 for a 8,100 order presses 1-0-0-0-0 meaning ten
    // thousand. Appending would read it as eighty-one thousand and change.
    let s = base;
    for (const key of ['1', '0', '0', '0', '0']) {
      s = orderReducer(s, { type: 'KEYPAD', key });
    }
    expect(s.receivedEntry).toBe('10000');
    expect(receivedMinor(s)).toBe(10_000);
    expect(changeDueMinor(s)).toBe(10_000 - totalMinor(base));
  });

  it('stops following the total once it has been keyed', () => {
    let s = orderReducer(base, { type: 'KEYPAD', key: '9' });
    expect(s.receivedTouched).toBe(true);
    s = orderReducer(s, { type: 'INCREMENT', itemId: 'shai-naanaa' });
    // The entry is the cashier's now. It does not silently grow to cover a
    // line they added after counting the notes in their hand.
    expect(receivedMinor(s)).toBe(9);
    expect(changeDueMinor(s)).toBeLessThan(0);
  });

  it('accepts an amount that is short, and says so', () => {
    let s = base;
    for (const key of ['1', '0', '0']) {
      s = orderReducer(s, { type: 'KEYPAD', key });
    }
    expect(receivedMinor(s)).toBe(100);
    expect(changeDueMinor(s)).toBe(100 - totalMinor(base));
  });

  it('hands the field back to the default when it is cleared', () => {
    // Otherwise a cashier who pressed ⌫ once too many is staring at a
    // shortfall they did not create, with no way back but keying the total.
    let s = orderReducer(base, { type: 'KEYPAD', key: '9' });
    expect(s.receivedTouched).toBe(true);

    s = orderReducer(s, { type: 'KEYPAD', key: 'back' });
    expect(s.receivedEntry).toBe('');
    expect(s.receivedTouched).toBe(false);
    expect(receivedMinor(s)).toBe(totalMinor(base));
    expect(changeDueMinor(s)).toBe(0);
  });

  it('does not default a bank payment', () => {
    // A transfer hands over nothing. `received_minor` is null in the committed
    // payload for a bank sale, and this is the figure that would have to be
    // wrong for it not to be.
    const s = orderReducer(base, { type: 'SELECT_METHOD', method: 'bank' });
    expect(s.receivedTouched).toBe(false);
    expect(receivedMinor(s)).toBe(0);
  });

  it('restores the default when the method comes back to cash', () => {
    let s = orderReducer(base, { type: 'SELECT_METHOD', method: 'bank' });
    s = orderReducer(s, { type: 'SELECT_METHOD', method: 'cash' });
    expect(receivedMinor(s)).toBe(totalMinor(base));
  });

  it('is untouched again after a sale is committed', () => {
    let s = orderReducer(base, { type: 'KEYPAD', key: '9' });
    s = orderReducer(s, { type: 'RESET' });
    expect(s.receivedTouched).toBe(false);
    expect(s.receivedEntry).toBe('');
  });
});

describe('payment method (FR-027, Constitution Principle V)', () => {
  it('changes the selection', () => {
    const s = orderReducer(initialOrderState, { type: 'SELECT_METHOD', method: 'bank' });
    expect(s.method).toBe('bank');
  });

  it('records no payment — the order itself is untouched', () => {
    /*
     * T151 narrowed what this test claims, and the narrowing is the point.
     *
     * Feature 001 asserted that selecting a method changed *nothing at all*,
     * which was true while the action was inert. It now clears the other
     * method's fields, because the schema has two `CHECK`s enforcing FR-054's
     * shape — a bank payment names both an account and a reference, a cash
     * payment names neither — and carrying stale fields across a method
     * change builds a payload SQLite is guaranteed to reject.
     *
     * What Principle V actually protects is that **no payment is processed or
     * recorded** by this action; `commit_order` is the only thing that records
     * one. That is what is asserted here. The clearing itself is asserted in
     * `bank payment state` below, in both directions.
     */
    const base = run(add(shawarma), key('5'), key('00'));
    const s = orderReducer(base, { type: 'SELECT_METHOD', method: 'bank' });
    expect(s.lines).toEqual(base.lines);
    expect(s.discount).toEqual(base.discount);
    expect(subtotalMinor(s)).toBe(subtotalMinor(base));
    expect(totalMinor(s)).toBe(totalMinor(base));
  });

  it('is idempotent — reselecting the current method changes nothing', () => {
    // Otherwise a cashier who taps `كاش` twice on a cash order loses nothing,
    // but one who taps `بنك` twice mid-entry loses their reference.
    const base = run(add(shawarma), key('5'), key('00'));
    expect(orderReducer(base, { type: 'SELECT_METHOD', method: 'cash' })).toBe(base);
  });
});

/* ===========================================================================
 * T150 — discount state (FR-049 … FR-053)
 * ======================================================================== */

describe('discount state (T150, FR-049, FR-051, FR-052)', () => {
  it('records the discount as ENTERED, not as resolved', () => {
    // `discount_value` and `discount_amount_minor` are two columns on `orders`
    // for a reason: a receipt has to be able to say "10%" rather than only the
    // pounds it came to. Storing the resolved figure alone loses that, and it
    // cannot be recovered — 420 off could have been 10% or a flat 420.
    const s = discounted(run(add(kabab)), { kind: 'percent', value: 10 });
    expect(s.discount).toEqual({ kind: 'percent', value: 10 });
    expect(appliedDiscountMinor(s)).toBe(450); // 10% of 4,500
  });

  it('resolves a percentage against the CURRENT subtotal, not a frozen one', () => {
    // Adding an item after a percentage discount changes what the discount
    // comes to. Freezing the resolved figure at entry time would leave a
    // receipt whose own three lines do not reconcile.
    let s = discounted(run(add(kabab)), { kind: 'percent', value: 10 });
    expect(appliedDiscountMinor(s)).toBe(450);
    s = orderReducer(s, add(kabab)); // subtotal 9,000
    expect(appliedDiscountMinor(s)).toBe(900);
  });

  it('carries the authorizing administrator when one was needed (FR-052)', () => {
    const s = orderReducer(run(add(kabab)), {
      type: 'SET_DISCOUNT',
      discount: { kind: 'amount', value: 600 },
      authorizedByUserId: 'u-admin',
    });
    expect(s.discountAuthorizedByUserId).toBe('u-admin');
  });

  it('clears the authorizer when the discount is replaced by one below threshold', () => {
    // Otherwise a cashier authorizes a large discount once, cancels it, enters
    // a small one, and the order carries an authorization for a discount that
    // no longer exists — a record that is false rather than merely stale.
    let s = orderReducer(run(add(kabab)), {
      type: 'SET_DISCOUNT',
      discount: { kind: 'amount', value: 600 },
      authorizedByUserId: 'u-admin',
    });
    s = orderReducer(s, {
      type: 'SET_DISCOUNT',
      discount: { kind: 'amount', value: 100 },
      authorizedByUserId: null,
    });
    expect(s.discountAuthorizedByUserId).toBeNull();
  });

  it('CLEAR_DISCOUNT removes both the discount and its authorization', () => {
    let s = orderReducer(run(add(kabab)), {
      type: 'SET_DISCOUNT',
      discount: { kind: 'amount', value: 600 },
      authorizedByUserId: 'u-admin',
    });
    s = orderReducer(s, { type: 'CLEAR_DISCOUNT' });
    expect(s.discount).toBeNull();
    expect(s.discountAuthorizedByUserId).toBeNull();
    expect(totalMinor(s)).toBe(subtotalMinor(s));
  });

  it('leaves the lines and the received entry untouched', () => {
    const base = run(add(kabab), key('5'), key('00'));
    const s = discounted(base, { kind: 'amount', value: 500 });
    expect(s.lines).toEqual(base.lines);
    expect(receivedMinor(s)).toBe(receivedMinor(base));
  });
});

/* ===========================================================================
 * T150 — bank payment state (FR-054)
 * ======================================================================== */

describe('bank payment state (T150, FR-054)', () => {
  it('records the chosen account and the reference', () => {
    let s = orderReducer(initialOrderState, { type: 'SELECT_METHOD', method: 'bank' });
    s = orderReducer(s, { type: 'SELECT_BANK_ACCOUNT', bankAccountId: 'bank-khartoum' });
    s = orderReducer(s, { type: 'SET_REFERENCE', referenceNo: 'REF-4471' });
    expect(s.bankAccountId).toBe('bank-khartoum');
    expect(s.referenceNo).toBe('REF-4471');
  });

  it('drops the bank destination when the method returns to cash', () => {
    // A cash payment has no account or reference to carry, and the schema
    // refuses one: `CHECK (method = 'bank' OR (bank_account_id IS NULL AND
    // reference_no IS NULL))`. Leaving them here would build a payload the
    // database is guaranteed to reject, at the last possible moment.
    let s = orderReducer(initialOrderState, { type: 'SELECT_METHOD', method: 'bank' });
    s = orderReducer(s, { type: 'SELECT_BANK_ACCOUNT', bankAccountId: 'bank-khartoum' });
    s = orderReducer(s, { type: 'SET_REFERENCE', referenceNo: 'REF-4471' });
    s = orderReducer(s, { type: 'SELECT_METHOD', method: 'cash' });
    expect(s.bankAccountId).toBeNull();
    expect(s.referenceNo).toBe('');
  });

  it('keeps the received entry out of a bank payment', () => {
    // `received_minor` is cash only — it is what the cashier was handed, and a
    // transfer hands over nothing.
    let s = run(add(kabab), key('5'), key('0'), key('00'));
    s = orderReducer(s, { type: 'SELECT_METHOD', method: 'bank' });
    expect(receivedMinor(s)).toBe(0);
  });
});

/* ===========================================================================
 * T150 — RESET after a committed sale (FR-058)
 * ======================================================================== */

describe('RESET (T150, FR-058)', () => {
  it('returns the order to its initial state', () => {
    // The till has to be ready for the next customer the instant `commit_order`
    // returns. Anything surviving here is a line, a discount, or an
    // authorization silently carried into somebody else's order.
    let s = run(add(kabab), add(tea), key('9'), key('9'), key('9'));
    s = discounted(s, { kind: 'percent', value: 10 });
    s = orderReducer(s, { type: 'SELECT_METHOD', method: 'bank' });
    s = orderReducer(s, { type: 'SELECT_BANK_ACCOUNT', bankAccountId: 'bank-khartoum' });

    expect(orderReducer(s, { type: 'RESET' })).toEqual(initialOrderState);
  });
});

describe('keypad entry (SC-010)', () => {
  const entry = (...keys: string[]) =>
    keys.reduce((acc, k) => orderReducer(acc, key(k)), initialOrderState);

  it('appends digits as whole pounds, with no conversion (FR-093a)', () => {
    // T014 — the `* 100` is gone. `5` is five pounds, not five piastres.
    expect(receivedMinor(entry('5'))).toBe(5);
    expect(receivedMinor(entry('1', '2'))).toBe(12);
    expect(receivedMinor(entry('1', '2', '5'))).toBe(125);
  });

  it('appends two zeros for 00', () => {
    expect(receivedMinor(entry('5', '00'))).toBe(500);
    expect(receivedMinor(entry('1', '2', '00'))).toBe(1_200);
  });

  it('removes the last digit on back', () => {
    expect(receivedMinor(entry('1', '2', '5', 'back'))).toBe(12);
    expect(receivedMinor(entry('5', '00', 'back'))).toBe(50);
  });

  it('is a no-op on back with nothing entered', () => {
    expect(receivedMinor(entry('back'))).toBe(0);
    expect(receivedMinor(entry('back', 'back', 'back'))).toBe(0);
  });

  it('ignores a leading zero so an entry never reads 007', () => {
    expect(receivedMinor(entry('0'))).toBe(0);
    expect(receivedMinor(entry('00'))).toBe(0);
    expect(receivedMinor(entry('0', '0', '7'))).toBe(7);
  });

  it('offers no decimal key at all (FR-093b, SC-012a)', () => {
    // There is nothing below a pound to separate, so a separator is not
    // "unused" — it is meaningless, and the reducer ignores it like any other
    // unknown key rather than silently accepting a fractional amount.
    expect(receivedMinor(entry('1', '2', '.', '5'))).toBe(125);
    expect(receivedMinor(entry('1', '2', ',', '5'))).toBe(125);
  });

  it('caps entry at six digits (SC-010)', () => {
    // A keypad mash must not produce a figure that breaks the panel width.
    // Six, not five: see data-model.md's amendment — a cap below a reachable
    // total leaves the cashier unable to tender what is owed.
    const capped = entry('9', '8', '7', '6', '5', '4', '3', '2', '1');
    expect(receivedMinor(capped)).toBe(987_654);
  });

  it('caps 00 by appending only the zeros that fit', () => {
    expect(receivedMinor(entry('1', '2', '3', '4', '5', '00'))).toBe(123_450);
  });

  it('ignores an unknown key', () => {
    expect(receivedMinor(entry('5', 'x', '0'))).toBe(50);
  });
});
