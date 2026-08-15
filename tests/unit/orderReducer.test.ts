import { beforeEach, describe, expect, it } from 'vitest';

import type { Item } from '../../src/fixtures/types';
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

  it('carries a display-only discount', () => {
    // Constitution Principle VIII and the spec's Assumptions: no entry, no
    // calculation, no authorization until Story 5.
    expect(typeof initialOrderState.discountMinor).toBe('number');
    expect(initialOrderState.discountMinor).toBeGreaterThanOrEqual(0);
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

describe('derived figures', () => {
  it('subtotal is the sum of unit price x quantity', () => {
    const s = run(add(shawarma), add(shawarma), add(tea));
    expect(subtotalMinor(s)).toBe(1_800 * 2 + 400);
  });

  it('subtotal of an empty order is zero', () => {
    expect(subtotalMinor(initialOrderState)).toBe(0);
  });

  it('total is subtotal minus discount', () => {
    const s = run(add(kabab));
    expect(totalMinor(s)).toBe(subtotalMinor(s) - s.discountMinor);
  });

  it('total is floored at zero and never negative', () => {
    const s: OrderState = { ...initialOrderState, discountMinor: 5_000 };
    expect(totalMinor(s)).toBe(0);
    const t: OrderState = { ...run(add(tea)), discountMinor: 5_000 };
    expect(totalMinor(t)).toBe(0);
  });

  it('the applied discount never exceeds what the order can absorb', () => {
    // The footer renders the applied figure, so the three figures reconcile.
    // Showing the full discountMinor let the empty order read 0 − 200 = 0.
    expect(appliedDiscountMinor(initialOrderState)).toBe(0);

    const over: OrderState = { ...run(add(tea)), discountMinor: 5_000 };
    expect(appliedDiscountMinor(over)).toBe(subtotalMinor(over));

    const under = run(add(kabab));
    expect(appliedDiscountMinor(under)).toBe(under.discountMinor);
  });

  it('subtotal minus the applied discount equals the total, in every state', () => {
    const states: OrderState[] = [
      initialOrderState,
      run(add(tea)),
      run(add(kabab), add(kabab), add(shawarma)),
      { ...run(add(tea)), discountMinor: 5_000 },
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

describe('payment method (FR-027, Constitution Principle V)', () => {
  it('changes the selection', () => {
    const s = orderReducer(initialOrderState, { type: 'SELECT_METHOD', method: 'bank' });
    expect(s.method).toBe('bank');
  });

  it('changes nothing else — no payment is processed or recorded', () => {
    const base = run(add(shawarma), key('5'), key('00'));
    const s = orderReducer(base, { type: 'SELECT_METHOD', method: 'bank' });
    expect(s.lines).toEqual(base.lines);
    expect(receivedMinor(s)).toBe(receivedMinor(base));
    expect(s.discountMinor).toBe(base.discountMinor);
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
