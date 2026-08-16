/*
 * Order-level discount resolution (FR-049 … FR-053, Constitution Principle
 * VIII).
 *
 * ---------------------------------------------------------------------------
 * ORDER LEVEL ONLY, AND THAT IS STRUCTURAL
 * ---------------------------------------------------------------------------
 * The discount columns live on `orders`. `order_items` has none, so a
 * line-level discount is **unrepresentable in the schema** rather than merely
 * unimplemented (Principle XVI). Nothing in this module takes a line.
 *
 * ---------------------------------------------------------------------------
 * THIS IS THE PRESENTATION COPY. RUST RE-CHECKS EVERYTHING.
 * ---------------------------------------------------------------------------
 * `commit_order` resolves the discount again in Rust and refuses an
 * over-threshold one whose `authorized_by_user_id` is absent (FR-051,
 * SC-016). That is not belt and braces — **the authorization would be
 * advisory otherwise**, because the frontend is the thing being authorized.
 *
 * What lives here is what the cashier needs to see before they commit: the
 * figure the discount comes to, and whether it will be refused. Both are
 * arithmetic over values already on screen. Neither is a decision.
 */

export type DiscountKind = 'percent' | 'amount';

export interface Discount {
  kind: DiscountKind;
  /** Percent points, or minor units — per `kind`. Always a whole number. */
  value: number;
}

/**
 * Round half away from zero, to an integer.
 *
 * **Not `Math.round`.** `Math.round(-0.5)` is `-0` and `Math.round(-1.5)` is
 * `-1`, so the standard library is half-up only for positive numbers. Every
 * value here is positive today, which is exactly what makes that a quiet
 * assumption rather than a safe one — refunds (Principle XVI, out of v1)
 * would bring negatives, and the rounding would change meaning without a
 * single line being edited.
 *
 * Written explicitly so half-up is a decision this module made, and so it can
 * be checked line-for-line against the Rust copy in `commit_order`.
 */
const roundHalfUp = (value: number): number =>
  value < 0 ? -Math.floor(-value + 0.5) : Math.floor(value + 0.5);

/**
 * What the discount comes to, in whole pounds (FR-050).
 *
 * **Resolution only — it does not decide whether the discount is permitted**,
 * and in particular it does not clamp to the subtotal. Clamping here would
 * turn an 800 discount on a 600 order into a legitimate 600 one, and FR-053's
 * refusal would never fire. `discountRefusal` is the other half.
 *
 * Half-up rounds in the customer's favour, which is the direction a
 * restaurant would choose if asked.
 */
export function resolveDiscountMinor(
  subtotalMinor: number,
  discount: Discount,
): number {
  if (discount.kind === 'amount') return discount.value;
  return roundHalfUp((subtotalMinor * discount.value) / 100);
}

/**
 * Why this discount cannot be applied, or `undefined` if it can (FR-053).
 *
 * A string rather than a boolean because FR-098 requires the interface to say
 * what went wrong **and what to do**, and the only place that knows the figure
 * to come down to is here. Returning `false` would push the sentence to every
 * call site, where the two would drift.
 *
 * A discount equal to the subtotal is permitted: the total reaches exactly
 * zero, which `CHECK (total_minor >= 0)` allows. Only past zero is refused.
 */
export function discountRefusal(
  subtotalMinor: number,
  discount: Discount,
): string | undefined {
  if (discount.value < 0) {
    // A negative discount is a surcharge, and there is no such capability.
    return 'الخصم لا يمكن أن يكون بالسالب. أدخل قيمة أكبر من صفر.';
  }
  if (discount.kind === 'percent' && discount.value > 100) {
    return 'النسبة لا يمكن أن تتجاوز 100%. أدخل نسبة أقل.';
  }
  if (subtotalMinor <= 0) {
    return 'أضف أصنافًا إلى الطلب قبل إدخال الخصم.';
  }

  const resolved = resolveDiscountMinor(subtotalMinor, discount);
  if (resolved > subtotalMinor) {
    return `الخصم أكبر من مجموع الطلب. أكبر خصم ممكن هو ${subtotalMinor}.`;
  }

  return undefined;
}

/**
 * Does this discount need an administrator's PIN? (FR-051)
 *
 * The threshold is `discount_threshold_minor` from settings, and it is seeded
 * at `0` — the conservative direction for a control, so every discount is
 * authorized until an administrator raises it, rather than an invented
 * threshold quietly permitting unauthorized ones on day one.
 *
 * **Advisory here, enforced in Rust.** This decides whether to SHOW the
 * authorization prompt. `commit_order` re-checks and refuses regardless of
 * what the frontend concluded (SC-016) — a check on the side being authorized
 * is not a control.
 */
export function needsAuthorization(
  subtotalMinor: number,
  discount: Discount,
  thresholdMinor: number,
): boolean {
  return resolveDiscountMinor(subtotalMinor, discount) > thresholdMinor;
}
