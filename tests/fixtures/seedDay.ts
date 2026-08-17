import { defaultSeed } from '../e2e/helpers/mockIpc';
import type { MockSeed } from '../e2e/helpers/mockIpc';

/*
 * T212 — the seeded fixture day (quickstart.md *The seeded fixture day*).
 *
 * ---------------------------------------------------------------------------
 * ONE DAY, THREE SUCCESS CRITERIA, AND ONE HAND CALCULATION
 * ---------------------------------------------------------------------------
 * SC-011, SC-014, and SC-023 all reconcile figures against a known day. Three
 * days invented independently would be three chances for a spec to assert the
 * figure its own arithmetic produced — which is a test that passes whatever
 * the application does. This is the one day, and its figures are written out
 * below **by hand** so an assertion can quote them rather than derive them.
 *
 * Its Rust counterpart is `seeded_day` in `src-tauri/src/domain/reports.rs`,
 * order for order and figure for figure. Both exist because the two test
 * layers cannot share a fixture: layer 1 runs in a browser against the mocked
 * command surface and layer 2 runs against a real SQLite file. What they can
 * share is the arithmetic, and the table below is it.
 *
 *   | # | at    | lines                    | subtotal | discount  |  total | paid    |
 *   |---|-------|--------------------------|---------:|----------:|-------:|---------|
 *   | 1 | 12:05 | 2× شواية                  |   10,000 |         0 | 10,000 | نقدًا    |
 *   | 2 | 12:40 | 1× شواية + 3× عصير         |    8,000 |         0 |  8,000 | الخرطوم |
 *   | 3 | 13:10 | 2× دجاج                   |    6,000 | 600 (10%) |  5,400 | نقدًا    |
 *   | 4 | 13:50 | 1× عصير                   |    1,000 |         0 |  1,000 | أم درمان|
 *   | 5 | 14:20 | 4× دجاج                   |   12,000 | 2,000 مبلغ| 10,000 | نقدًا    |
 *   | 6 | 14:45 | 1× شواية                  |    5,000 |         0 |  5,000 | نقدًا    | ملغي
 *
 *   opening float           2,000
 *   payout                  1,500  (غاز)
 *   cash sales             25,400  = 10,000 + 5,400 + 10,000
 *   expected cash          25,900  = 2,000 + 25,400 − 1,500
 *   bank الخرطوم            8,000     ┐ never summed into the drawer, and never
 *   bank أم درمان           1,000     ┘ summed into each other (FR-047, SC-012)
 *   gross                  37,000
 *   discounts               2,600
 *   net                    34,400
 *   active orders               5   average ticket 6,880
 *   voids                       1   order 6, and its figures are in none of the above
 *
 * Order 6 is the whole point of the day: it is a cash sale of 5,000 that
 * contributes to **nothing**, and a void count of 1 that contributes to the
 * report anyway (FR-086, SC-024).
 */

/*
 * The business date every order on the fixture day is filed under.
 *
 * **Today's local date, computed — not a constant.** The reports default to
 * `اليوم`, which is whatever day the suite happens to run on, and a hardcoded
 * date makes every figure in this file correct on exactly one day and zero after
 * it. Local arithmetic rather than `toISOString()`, for the same reason
 * `DateRangeSelect` uses local arithmetic: `orders.business_date` is a local
 * date stored explicitly (data-model.md decisions 1 and 5), and going through
 * UTC would file a late-evening day under tomorrow.
 *
 * Duplicated here as three lines rather than imported from
 * `src/components/DateRangeSelect.tsx`, so a Playwright fixture does not pull a
 * React module into the test process to get a date.
 */
export const FIXTURE_DAY = ((): string => {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
})();

/** The shift the fixture day's orders belong to. */
export const FIXTURE_SHIFT = 'shift-open';

/**
 * The hand-calculated figures, exported so a spec quotes them rather than
 * recomputing them. A spec that recomputes is asserting its own arithmetic.
 */
export const FIXTURE_FIGURES = {
  openingFloatMinor: 2_000,
  payoutsMinor: 1_500,
  cashSalesMinor: 25_400,
  expectedCashMinor: 25_900,
  bankKhartoumMinor: 8_000,
  bankOmdurmanMinor: 1_000,
  grossMinor: 37_000,
  discountTotalMinor: 2_600,
  netMinor: 34_400,
  orderCount: 5,
  averageTicketMinor: 6_880,
  voidCount: 1,
} as const;

type SeedOrder = MockSeed['orders'][number];

interface Line {
  itemId: string;
  nameAtSale: string;
  unitPriceAtSaleMinor: number;
  categoryNameAtSale: string;
  qty: number;
}

const GRILL = (qty: number): Line => ({
  itemId: 'i-grill',
  nameAtSale: 'شواية',
  unitPriceAtSaleMinor: 5_000,
  categoryNameAtSale: 'مشويات',
  qty,
});

const CHICKEN = (qty: number): Line => ({
  itemId: 'i-chicken',
  nameAtSale: 'دجاج',
  unitPriceAtSaleMinor: 3_000,
  categoryNameAtSale: 'مشويات',
  qty,
});

const JUICE = (qty: number): Line => ({
  itemId: 'i-juice',
  nameAtSale: 'عصير',
  unitPriceAtSaleMinor: 1_000,
  categoryNameAtSale: 'مشروبات',
  qty,
});

function order(
  orderNumber: number,
  at: string,
  lines: Line[],
  settlement: {
    discountType?: 'percent' | 'amount';
    discountValue?: number;
    discountAmountMinor?: number;
    discountAuthorizedByUserId?: string | null;
    method: 'cash' | 'bank';
    bankAccountId?: string;
    isVoided?: boolean;
  },
): SeedOrder {
  const subtotalMinor = lines.reduce(
    (sum, line) => sum + line.unitPriceAtSaleMinor * line.qty,
    0,
  );
  const discountAmountMinor = settlement.discountAmountMinor ?? 0;
  const totalMinor = subtotalMinor - discountAmountMinor;

  return {
    id: `order-${orderNumber}`,
    orderNumber,
    businessDate: FIXTURE_DAY,
    shiftId: FIXTURE_SHIFT,
    createdAt: `${FIXTURE_DAY}T${at}:00`,
    lines,
    subtotalMinor,
    discountType: settlement.discountType ?? null,
    discountValue: settlement.discountValue ?? null,
    discountAmountMinor,
    discountAuthorizedByUserId: settlement.discountAuthorizedByUserId ?? null,
    totalMinor,
    method: settlement.method,
    bankAccountId: settlement.bankAccountId ?? null,
    referenceNo: settlement.bankAccountId ? `REF-${orderNumber}` : null,
    // Cash sales are settled exactly, so change due is zero and the figure the
    // reports read is the total either way.
    receivedMinor: settlement.method === 'cash' ? totalMinor : null,
    isVoided: settlement.isVoided ?? false,
    voidReason: settlement.isVoided ? 'طلب خاطئ' : null,
    voidedByUserId: settlement.isVoided ? 'u-admin' : null,
  };
}

/**
 * The default seed with the fixture day's trading written onto it.
 *
 * The shift is left **open**, because that is the state most specs need. A
 * spec that wants the closed shift — the handover, the variance — calls
 * `closeFixtureShift` on the result, or drives `close_shift` through the
 * screen, which is what `us7-shift-report.spec.ts` does.
 */
export function seedDay(): MockSeed {
  const seed = defaultSeed();

  // The default seed's shift opens on a fixed date, which `list_shifts` filters
  // on. It has to sit inside the fixture day or the administrator's shift
  // picker would be empty on the very day the orders were filed under.
  const shift = seed.shifts.find((s) => s.id === FIXTURE_SHIFT);
  if (!shift) throw new Error(`the fixture shift ${FIXTURE_SHIFT} is not in this seed`);
  shift.openedAt = `${FIXTURE_DAY}T08:00:00`;

  seed.orders = [
    order(1, '12:05', [GRILL(2)], { method: 'cash' }),
    order(2, '12:40', [GRILL(1), JUICE(3)], {
      method: 'bank',
      bankAccountId: 'bank-khartoum',
    }),
    /*
     * 10% of 6,000, half-up to the whole pound (FR-093a) — 600 exactly, and it
     * carries **no authorizer** while order 5's 2,000 does.
     *
     * That asymmetry is deliberate and it is what the shift report's discount
     * list has to render correctly (FR-052): a discount at or below the
     * threshold needed nobody, and printing an authorizer beside it would
     * attribute an approval that never happened.
     */
    order(3, '13:10', [CHICKEN(2)], {
      method: 'cash',
      discountType: 'percent',
      discountValue: 10,
      discountAmountMinor: 600,
    }),
    order(4, '13:50', [JUICE(1)], {
      method: 'bank',
      bankAccountId: 'bank-omdurman',
    }),
    order(5, '14:20', [CHICKEN(4)], {
      method: 'cash',
      discountType: 'amount',
      discountValue: 2_000,
      discountAmountMinor: 2_000,
      discountAuthorizedByUserId: 'u-admin',
    }),
    // The void. A 5,000 cash sale that contributes to nothing.
    order(6, '14:45', [GRILL(1)], { method: 'cash', isVoided: true }),
  ];

  seed.payouts = [
    {
      id: 'payout-1',
      shiftId: FIXTURE_SHIFT,
      amountMinor: FIXTURE_FIGURES.payoutsMinor,
      reason: 'غاز',
      userId: 'u-cashier',
      createdAt: `${FIXTURE_DAY}T15:00:00`,
    },
  ];

  return seed;
}

/**
 * Close the fixture shift at a counted figure, for the reports that need a
 * variance. `countedCashMinor` defaults to the expected figure, so the
 * variance is zero unless a spec deliberately makes it otherwise.
 */
export function closeFixtureShift(
  seed: MockSeed,
  countedCashMinor: number = FIXTURE_FIGURES.expectedCashMinor,
): MockSeed {
  const shift = seed.shifts.find((s) => s.id === FIXTURE_SHIFT);
  if (!shift) throw new Error(`the fixture shift ${FIXTURE_SHIFT} is not in this seed`);
  shift.countedCashMinor = countedCashMinor;
  shift.closedByUserId = 'u-cashier';
  shift.closedAt = `${FIXTURE_DAY}T22:00:00`;
  return seed;
}

/**
 * A shift where **every** order was voided (SC-025, the harder zero state).
 *
 * Every money figure reads zero and the void count does not, which is the one
 * case a screen showing only zeros would report wrongly.
 */
export function seedAllVoided(): MockSeed {
  const seed = seedDay();
  for (const order_ of seed.orders) {
    order_.isVoided = true;
    order_.voidReason = 'طلب خاطئ';
    order_.voidedByUserId = 'u-admin';
  }
  seed.payouts = [];
  return seed;
}
