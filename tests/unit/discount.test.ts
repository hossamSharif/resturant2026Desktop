import { describe, expect, it } from 'vitest';

import { resolveDiscountMinor, discountRefusal } from '../../src/lib/discount';

/*
 * T148 — discount resolution, written BEFORE its implementation
 * (Constitution XIV, FR-050, FR-053, SC-016).
 *
 * Two rules, and they are separate concerns deliberately:
 *
 *   resolveDiscountMinor  what a discount COMES TO, in whole pounds
 *   discountRefusal       whether it may be applied at all
 *
 * ---------------------------------------------------------------------------
 * HALF-UP, TO THE NEAREST WHOLE POUND (FR-050 under FR-093a)
 * ---------------------------------------------------------------------------
 * One minor unit is one whole pound, so a percentage discount almost always
 * lands on a fraction and something has to decide where it goes.
 *
 * **Half-up, not banker's rounding and not `Math.round`.** `Math.round` in
 * JavaScript rounds −0.5 toward zero (`Math.round(-0.5) === -0` but
 * `Math.round(-1.5) === -1`), which is half-up only for positive numbers —
 * true here today, and exactly the kind of assumption that stops being true
 * when refunds arrive. Half-up is written explicitly so it is a decision
 * rather than a property of the standard library.
 *
 * Half-up also rounds in the CUSTOMER's favour on a discount, which is the
 * direction a restaurant would choose if asked, and it is what the Rust copy
 * in `commit_order` does — the two are checked against the same figures.
 */

describe('resolveDiscountMinor — a percentage, half-up to the whole pound', () => {
  it('resolves a clean percentage exactly', () => {
    // 10% of 4,200 = 420. No rounding involved.
    expect(resolveDiscountMinor(4_200, { kind: 'percent', value: 10 })).toBe(420);
  });

  it('rounds a half up, not down and not to even', () => {
    // 10% of 4,205 = 420.5 → 421.
    expect(resolveDiscountMinor(4_205, { kind: 'percent', value: 10 })).toBe(421);
    // 10% of 4,215 = 421.5 → 422. Banker's rounding would give 422 here and
    // 420 above, so this pair distinguishes half-up from round-half-to-even.
    expect(resolveDiscountMinor(4_215, { kind: 'percent', value: 10 })).toBe(422);
  });

  it('rounds below a half down', () => {
    // 10% of 4,204 = 420.4 → 420.
    expect(resolveDiscountMinor(4_204, { kind: 'percent', value: 10 })).toBe(420);
  });

  it('never produces a fraction', () => {
    // Every percentage from 1 to 100 against an awkward subtotal.
    for (let percent = 1; percent <= 100; percent += 1) {
      const resolved = resolveDiscountMinor(3_337, { kind: 'percent', value: percent });
      expect(Number.isInteger(resolved)).toBe(true);
    }
  });

  it('resolves 100% to the whole subtotal', () => {
    // The boundary FR-053 permits: the total reaches exactly zero, not below.
    expect(resolveDiscountMinor(4_200, { kind: 'percent', value: 100 })).toBe(4_200);
  });

  it('resolves 0% to nothing', () => {
    expect(resolveDiscountMinor(4_200, { kind: 'percent', value: 0 })).toBe(0);
  });
});

describe('resolveDiscountMinor — a fixed amount', () => {
  it('is the amount itself, with no rounding to do', () => {
    // The entry is already whole pounds (FR-093b — the money keypad has no
    // decimal key), so there is nothing to round.
    expect(resolveDiscountMinor(4_200, { kind: 'amount', value: 600 })).toBe(600);
  });

  it('is not capped by the subtotal here', () => {
    // Resolution and permission are separate. `resolveDiscountMinor` says what
    // the discount COMES TO; `discountRefusal` decides whether it may be
    // applied. Clamping here would silently turn an 800 discount on a 600
    // order into a legitimate 600 one, and the refusal FR-053 requires would
    // never fire.
    expect(resolveDiscountMinor(600, { kind: 'amount', value: 800 })).toBe(800);
  });
});

describe('discountRefusal — FR-053, never past zero', () => {
  it('permits a discount equal to the subtotal', () => {
    // Exactly zero is allowed. `CHECK (total_minor >= 0)` in the schema.
    expect(discountRefusal(600, { kind: 'amount', value: 600 })).toBeUndefined();
  });

  it('refuses a discount larger than the subtotal', () => {
    const refusal = discountRefusal(600, { kind: 'amount', value: 800 });
    expect(refusal).toBeTypeOf('string');
    // FR-098: the message states what is wrong AND what to do. Asserted as a
    // property — it names the figure the cashier has to come down to — rather
    // than as an exact string, which is free to change.
    expect(refusal).toContain('600');
  });

  it('refuses a negative value in either kind', () => {
    // A negative discount is a surcharge, and there is no such capability.
    expect(discountRefusal(4_200, { kind: 'amount', value: -100 })).toBeTypeOf('string');
    expect(discountRefusal(4_200, { kind: 'percent', value: -5 })).toBeTypeOf('string');
  });

  it('refuses a percentage above 100', () => {
    expect(discountRefusal(4_200, { kind: 'percent', value: 101 })).toBeTypeOf('string');
  });

  it('refuses any discount on an empty order', () => {
    // Subtotal zero: every positive discount takes the total below zero, and
    // discounting nothing is not a thing a cashier means to do.
    expect(discountRefusal(0, { kind: 'amount', value: 1 })).toBeTypeOf('string');
    expect(discountRefusal(0, { kind: 'percent', value: 10 })).toBeTypeOf('string');
  });

  it('permits a rounded percentage that lands exactly on the subtotal', () => {
    // 100% of 4,205 resolves to 4,205 — the rounding must not push a
    // full discount one pound past the total and trip its own refusal.
    expect(discountRefusal(4_205, { kind: 'percent', value: 100 })).toBeUndefined();
  });
});
