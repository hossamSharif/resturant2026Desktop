import type { Page } from '@playwright/test';

import { defaultSeed, installMockIpc } from './mockIpc';
import { openKeypad, openTill, seedOrder } from './seed';
import type { MockSeed } from './mockIpc';

/*
 * Phase 10 — the one enumeration of every screen this feature added.
 *
 * T229–T234 are six cross-cutting checks, and each of them has to run across
 * *every* screen. Written six times over, that list would be six lists, and the
 * next screen added would be added to four of them. So it is written once, here,
 * and each spec iterates it.
 *
 * Each entry drives the real controls to reach its screen — the same rule
 * `helpers/seed.ts` states and for the same reason. A registry that mounted a
 * component directly would let a screen pass these six checks in a state the
 * application never actually puts it in, and the interruption screens
 * (`payout`, `admin-auth`, `shift-close-handover`) are exactly the ones where
 * the surrounding frame is the thing under test.
 *
 * `ready` is a selector that only exists once the screen has its data. Every
 * spec waits on it before measuring, so none of them measures a frame that is
 * still mid-fetch.
 */

export interface ScreenCase {
  /** Stable id, used in failure messages. */
  id: string;
  /** Waited for before any assertion — the screen with its data in place. */
  ready: string;
  /** Navigate from a blank page to this screen. */
  open: (page: Page) => Promise<void>;
  /**
   * True where the screen is reached before or instead of a session, so a spec
   * that needs a signed-in frame can skip it rather than assert against one.
   */
  preSession?: boolean;
}

/* ===========================================================================
 * Seeds
 * ======================================================================== */

/** First run not yet complete — the wizard's entry condition. */
function incompleteSeed(): MockSeed {
  const seed = defaultSeed();
  seed.settings.first_run_complete = '0';
  seed.settings.restaurant_name = null;
  return seed;
}

/**
 * A shift that has traded across both methods and two bank accounts.
 *
 * The densest state the shift screens reach, which is where a fit or a touch
 * floor fails if it is going to.
 */
function tradedSeed(): MockSeed {
  const seed = defaultSeed();
  const shiftId = seed.shifts[0]!.id;
  const order = (
    orderNumber: number,
    totalMinor: number,
    method: 'cash' | 'bank',
    bankAccountId: string | null,
  ) => ({
    id: `o${orderNumber}`,
    orderNumber,
    businessDate: '2026-08-16',
    shiftId,
    createdAt: '2026-08-16T12:00:00',
    lines: [],
    subtotalMinor: totalMinor,
    discountType: null,
    discountValue: null,
    discountAmountMinor: 0,
    totalMinor,
    method,
    bankAccountId,
    referenceNo: bankAccountId ? `REF-${orderNumber}` : null,
    receivedMinor: method === 'cash' ? totalMinor : null,
    isVoided: false,
    voidReason: null,
    voidedByUserId: null,
  });
  seed.orders = [
    order(1, 30_000, 'cash', null),
    order(2, 8_400, 'cash', null),
    order(3, 12_000, 'bank', 'bank-khartoum'),
    order(4, 4_500, 'bank', 'bank-omdurman'),
  ];
  return seed;
}

/* ===========================================================================
 * Small navigation steps, shared between entries
 * ======================================================================== */

const ITEM = 'shawaya-dani';

/**
 * A machine whose twenty free orders are gone (004).
 *
 * The trial is spent by setting the count, never by selling twenty times: a
 * registry entry that drove twenty sales to reach one screen would be twenty
 * chances to fail for a reason that has nothing to do with the screen.
 */
function spentTrialSeed(): MockSeed {
  const seed = defaultSeed();
  seed.licence = {
    ...seed.licence,
    status: 'trial',
    trialOrdersUsed: 20,
    ordersRemaining: 0,
  };
  return seed;
}

/** Sign in as an administrator and open a rail destination, with a tab. */
async function admin(page: Page, destination: string, tab?: string): Promise<void> {
  await openTill(page, 'admin');
  await page.locator(`[data-nav="${destination}"]`).click();
  if (tab) await page.locator(`[data-tab-admin="${tab}"]`).click();
}

/** Open the till's shift destination, from where the interruptions are reached. */
async function shiftMenu(page: Page): Promise<void> {
  await page.locator('[data-nav="shift"]').click();
}

/** Commit one cash sale, so order history and the reprint have a row. */
async function sellOne(page: Page): Promise<void> {
  await seedOrder(page, [ITEM]);
  await openKeypad(page);
  for (const digit of '9999') await page.locator(`[data-key="${digit}"]`).click();
  await page.locator('[data-action="commit-order"]').click();
  await page.locator('[data-line]').first().waitFor({ state: 'detached' });
}

/** The fixture day, loaded lazily — `seedDay` imports from `src/`. */
async function fixtures() {
  return import('../../fixtures/seedDay');
}

/* ===========================================================================
 * The registry
 * ======================================================================== */

export const SCREENS: ScreenCase[] = [
  /* --- Story 1: settings, first run ------------------------------------ */
  {
    id: 'first-run-name',
    ready: '[data-control="restaurant-name"]',
    preSession: true,
    open: async (page) => {
      await installMockIpc(page, {}, incompleteSeed());
      await page.goto('/');
    },
  },
  {
    id: 'first-run-admin',
    ready: '[data-control="admin-name"]',
    preSession: true,
    open: async (page) => {
      await installMockIpc(page, {}, incompleteSeed());
      await page.goto('/');
      await page.locator('[data-control="restaurant-name"]').fill('مطعم النيل');
      await page.locator('[data-action="next"]').click();
    },
  },
  {
    id: 'settings',
    ready: '[data-control="discount-threshold"]',
    open: async (page) => {
      await installMockIpc(page, {}, defaultSeed());
      await admin(page, 'settings');
    },
  },
  {
    id: 'settings-keypad',
    ready: '[data-region="keypad-float"]',
    open: async (page) => {
      await installMockIpc(page, {}, defaultSeed());
      await admin(page, 'settings');
      await page.locator('[data-control="discount-threshold"]').click();
    },
  },

  /* --- Story 2: the menu lists and a form ------------------------------ */
  {
    id: 'categories',
    ready: '[data-screen="categories"]',
    open: async (page) => {
      await installMockIpc(page, {}, defaultSeed());
      await admin(page, 'menu', 'categories');
    },
  },
  {
    id: 'items',
    ready: '[data-screen="items"]',
    open: async (page) => {
      await installMockIpc(page, {}, defaultSeed());
      await admin(page, 'menu', 'items');
    },
  },
  {
    id: 'item-form',
    ready: '[data-control="item-price"]',
    open: async (page) => {
      await installMockIpc(page, {}, defaultSeed());
      await admin(page, 'menu', 'items');
      await page.locator('[data-control="open-shai-naanaa"]').click();
    },
  },
  {
    id: 'category-form',
    ready: '[data-screen="category-form"]',
    open: async (page) => {
      await installMockIpc(page, {}, defaultSeed());
      await admin(page, 'menu', 'categories');
      await page.locator('[data-action="new-category"]').click();
    },
  },
  {
    id: 'bank-accounts',
    ready: '[data-screen="bank-accounts"]',
    open: async (page) => {
      await installMockIpc(page, {}, defaultSeed());
      await admin(page, 'menu', 'banks');
    },
  },
  {
    id: 'bank-account-form',
    ready: '[data-screen="bank-account-form"]',
    open: async (page) => {
      await installMockIpc(page, {}, defaultSeed());
      await admin(page, 'menu', 'banks');
      await page.locator('[data-action="new-account"]').click();
    },
  },

  /* --- Story 3: people and access -------------------------------------- */
  {
    id: 'users',
    ready: '[data-screen="users"]',
    open: async (page) => {
      await installMockIpc(page, {}, defaultSeed());
      await admin(page, 'staff');
    },
  },
  {
    id: 'user-form',
    ready: '[data-screen="user-form"]',
    open: async (page) => {
      await installMockIpc(page, {}, defaultSeed());
      await admin(page, 'staff');
      await page.locator('[data-action="new-user"]').click();
    },
  },
  {
    id: 'reset-pin',
    ready: '[data-screen="reset-pin"]',
    open: async (page) => {
      await installMockIpc(page, {}, defaultSeed());
      await admin(page, 'staff');
      await page.locator('[data-action="reset-u-cashier"]').click();
    },
  },
  {
    id: 'sign-in-names',
    ready: '[data-region="user-tiles"]',
    preSession: true,
    open: async (page) => {
      await installMockIpc(page, {}, defaultSeed());
      await page.goto('/');
    },
  },
  {
    id: 'sign-in-pin',
    ready: '[data-key="done"]',
    preSession: true,
    open: async (page) => {
      await installMockIpc(page, {}, defaultSeed());
      await page.goto('/');
      await page.locator('[data-user="u-admin"]').click();
      await page.locator('[data-action="confirm-user"]').click();
    },
  },

  /* --- Story 4: shifts and the drawer ---------------------------------- */
  {
    id: 'shift-open',
    ready: '[data-screen="shift-open"]',
    open: async (page) => {
      await installMockIpc(page, {}, { ...defaultSeed(), shifts: [] });
      await openTill(page, 'cashier');
    },
  },
  {
    id: 'payout',
    ready: '[data-control="payout-reason"]',
    open: async (page) => {
      await installMockIpc(page, {}, defaultSeed());
      await openTill(page, 'cashier');
      // Mid-order, because §B.1.0's claim is that the order stays readable
      // behind an interruption — on an empty till the claim is untested.
      await seedOrder(page, [ITEM, 'shai-naanaa']);
      await shiftMenu(page);
      await page.locator('[data-action="open-payout"]').click();
    },
  },
  {
    id: 'shift-close-count',
    ready: '[data-action="close-shift"]',
    open: async (page) => {
      await installMockIpc(page, {}, tradedSeed());
      await openTill(page, 'cashier');
      await shiftMenu(page);
      await page.locator('[data-action="open-close-shift"]').click();
    },
  },
  {
    id: 'shift-close-handover',
    ready: '[data-step="handover"]',
    open: async (page) => {
      await installMockIpc(page, {}, tradedSeed());
      await openTill(page, 'cashier');
      await shiftMenu(page);
      await page.locator('[data-action="open-close-shift"]').click();
      // Short by 300, so the variance line and its alert tone are on screen.
      for (const digit of '38600') await page.locator(`[data-key="${digit}"]`).click();
      await page.locator('[data-action="close-shift"]').click();
    },
  },

  {
    id: 'shift-actions',
    ready: '[data-screen="shift-actions"]',
    open: async (page) => {
      await installMockIpc(page, {}, defaultSeed());
      await openTill(page, 'cashier');
      await shiftMenu(page);
    },
  },

  /* --- Story 5: selling ------------------------------------------------ */

  /*
   * T005 — the till screen and the cash payment screen (FR-033, FR-033a).
   *
   * These two were absent from this registry through features 001 and 002, and
   * so were the only screens the six cross-cutting checks never ran against.
   * The till screen is the golden screen; the cash payment screen is the one a
   * cashier touches on every sale. That they were the gap is not a coincidence
   * — they were reached mid-flow rather than by a nav click, and every other
   * entry here was written from the nav.
   *
   * They are registered BEFORE their redesign, on purpose. What the checks
   * report against them now is the size of the gap (T006), and FR-033b puts
   * every one of those failures in scope rather than letting the redesign
   * absorb them.
   */
  {
    id: 'till',
    // An item card in the grid: the till frame paints before the catalogue
    // arrives, so waiting on the frame would measure a screen mid-fetch.
    ready: '[data-region="grid"] [data-item]',
    open: async (page) => {
      await installMockIpc(page, {}, defaultSeed());
      await openTill(page, 'cashier');
    },
  },
  {
    id: 'cash-payment',
    // The change window only exists once a tender has been keyed, which is the
    // state the payment screen is actually used in.
    ready: '[data-region="change-window"]',
    open: async (page) => {
      await installMockIpc(page, {}, defaultSeed());
      await openTill(page, 'cashier');
      await seedOrder(page, [ITEM, 'shai-naanaa']);
      await openKeypad(page);
      // Over the total, so the change figure is a real number rather than the
      // underpaid state — SC-015's claim is about the change due.
      for (const digit of '9999') await page.locator(`[data-key="${digit}"]`).click();
    },
  },
  {
    id: 'bank-payment',
    ready: '[data-screen="bank-payment"]',
    open: async (page) => {
      await installMockIpc(page, {}, defaultSeed());
      await openTill(page, 'cashier');
      await seedOrder(page, [ITEM]);
      await page.locator('[data-method="bank"]').click();
      // Selecting bank puts the destination in the received field's slot; the
      // entry slab is summoned by tapping it, exactly as the pad is.
      await page.locator('[data-control="bank-destination"]').click();
    },
  },
  {
    id: 'commit-refused',
    ready: '[data-screen="commit-refused"]',
    open: async (page) => {
      // The refusal is an interruption over an intact order, so it is reached
      // by actually being refused rather than by rendering the slab alone.
      const { refuses } = await import('./mockIpc');
      await installMockIpc(
        page,
        {
          commit_order: refuses({
            kind: 'Conflict',
            message: 'الوردية مقفولة. افتح وردية جديدة قبل البيع.',
          }),
        },
        defaultSeed(),
      );
      await openTill(page, 'cashier');
      await seedOrder(page, [ITEM]);
      await openKeypad(page);
      for (const digit of '9999') await page.locator(`[data-key="${digit}"]`).click();
      await page.locator('[data-action="commit-order"]').click();
    },
  },
  {
    id: 'void-order',
    ready: '[data-screen="void-order"]',
    open: async (page) => {
      await installMockIpc(page, {}, defaultSeed());
      await openTill(page, 'cashier');
      await sellOne(page);
      await shiftMenu(page);
      await page.locator('[data-action="open-history"]').click();
      await page.locator('[data-action="void-1"]').click();
    },
  },
  {
    id: 'discount',
    ready: '[data-screen="discount"]',
    open: async (page) => {
      await installMockIpc(page, {}, defaultSeed());
      await openTill(page, 'cashier');
      await seedOrder(page, [ITEM]);
      await page.locator('[data-action="open-discount"]').click();
      await page.locator('[data-discount-kind="percent"]').click();
      for (const digit of '15') await page.locator(`[data-key="${digit}"]`).click();
    },
  },
  {
    id: 'admin-auth',
    ready: '[data-region="admin-auth"]',
    open: async (page) => {
      await installMockIpc(page, {}, defaultSeed());
      await openTill(page, 'cashier');
      await seedOrder(page, [ITEM, 'shai-naanaa']);
      await page.locator('[data-action="open-discount"]').click();
      // Over the threshold, which is what summons the prompt.
      for (const digit of '600') await page.locator(`[data-key="${digit}"]`).click();
      await page.locator('[data-action="apply-discount"]').click();
    },
  },
  {
    id: 'order-history',
    ready: '[data-screen="order-history"]',
    open: async (page) => {
      await installMockIpc(page, {}, defaultSeed());
      await openTill(page, 'cashier');
      await sellOne(page);
      await shiftMenu(page);
      await page.locator('[data-action="open-history"]').click();
    },
  },

  /* --- Story 6: printing ----------------------------------------------- */
  {
    id: 'reprint',
    ready: '[data-region="receipt-preview"] canvas',
    open: async (page) => {
      await installMockIpc(page, {}, defaultSeed());
      await openTill(page, 'cashier');
      await sellOne(page);
      await shiftMenu(page);
      await page.locator('[data-action="open-history"]').click();
      await page.locator('[data-action="preview-1"]').click();
    },
  },

  /* --- Story 7: the three reports -------------------------------------- */
  {
    id: 'daily-sales-report',
    ready: '[data-group="orders"]',
    open: async (page) => {
      const { seedDay } = await fixtures();
      await installMockIpc(page, {}, seedDay());
      await admin(page, 'reports');
    },
  },
  {
    id: 'daily-sales-report-zero',
    ready: '[data-screen="daily-sales-report"]',
    open: async (page) => {
      // A period with no sales — FR-091's designed zero state, which is a
      // distinct layout and so a distinct fit and contrast case.
      await installMockIpc(page, {}, defaultSeed());
      await admin(page, 'reports');
    },
  },
  {
    id: 'product-report',
    ready: '[data-group="hourly"]',
    open: async (page) => {
      const { seedDay } = await fixtures();
      await installMockIpc(page, {}, seedDay());
      await admin(page, 'reports', 'products');
    },
  },
  {
    id: 'product-report-zero',
    ready: '[data-screen="product-report"]',
    open: async (page) => {
      /*
       * T081/T084 — the product report's designed zero state.
       *
       * Registered because the registry is the ONE enumeration every
       * cross-cutting spec iterates (FR-033): viewport fit, touch targets, text
       * labels, Western digits, focus and motion, and RTL all reach this screen
       * through this entry and nowhere else. Daily sales already had a zero
       * entry and the shift report has its all-voided one; the product report's
       * was the gap, and a zero state nothing is checked against is a zero state
       * that can be quietly broken.
       *
       * `defaultSeed()` has a catalogue and no trading, which is exactly the
       * empty period — both the products group and the hourly tally are empty
       * under it, so the entry covers both of this screen's zero blocks.
       */
      await installMockIpc(page, {}, defaultSeed());
      await admin(page, 'reports', 'products');
    },
  },
  {
    id: 'shift-picker',
    ready: '[data-screen="shift-picker"]',
    open: async (page) => {
      const { seedDay } = await fixtures();
      await installMockIpc(page, {}, seedDay());
      await admin(page, 'reports', 'shifts');
    },
  },
  {
    id: 'shift-report',
    ready: '[data-group="voids"]',
    open: async (page) => {
      const { closeFixtureShift, seedDay, FIXTURE_SHIFT, FIXTURE_FIGURES } =
        await fixtures();
      await installMockIpc(
        page,
        {},
        closeFixtureShift(seedDay(), FIXTURE_FIGURES.expectedCashMinor - 300),
      );
      await admin(page, 'reports', 'shifts');
      await page.locator(`[data-shift="${FIXTURE_SHIFT}"]`).click();
    },
  },
  {
    id: 'shift-report-all-voided',
    ready: '[data-group="voids"]',
    open: async (page) => {
      // SC-025 — every figure zero and the void count not zero. The state where
      // a zero-state layout and a populated one have to agree.
      const { seedAllVoided, FIXTURE_SHIFT } = await fixtures();
      await installMockIpc(page, {}, seedAllVoided());
      await admin(page, 'reports', 'shifts');
      await page.locator(`[data-shift="${FIXTURE_SHIFT}"]`).click();
    },
  },
  {
    id: 'day-picker',
    ready: '[data-screen="day-picker"]',
    open: async (page) => {
      const { seedDay } = await fixtures();
      await installMockIpc(page, {}, seedDay());
      await admin(page, 'reports');
      await page.locator('[data-action="range-pick"]').click();
    },
  },

  /* --- Story 8: the commercial gate (004) -------------------------------- */

  {
    /*
     * The block, reached the way a shop reaches it: by trying to sell.
     *
     * Not by mounting the component — the registry's header rule. A gate that
     * passed the six cross-cutting checks in a state the till never puts it in
     * would be checking nothing.
     */
    id: 'licence-blocked',
    ready: '[data-screen="licence-blocked"]',
    open: async (page) => {
      await installMockIpc(page, {}, spentTrialSeed());
      await openTill(page, 'cashier');
      await seedOrder(page, [ITEM]);
      await openKeypad(page);
      for (const digit of '90000') await page.locator(`[data-key="${digit}"]`).click();
      await page.locator('[data-action="commit-order"]').click();
    },
  },
  {
    id: 'licence-activate',
    ready: '[data-screen="licence-activate"]',
    open: async (page) => {
      await installMockIpc(page, {}, spentTrialSeed());
      await openTill(page, 'cashier');
      await seedOrder(page, [ITEM]);
      await openKeypad(page);
      for (const digit of '90000') await page.locator(`[data-key="${digit}"]`).click();
      await page.locator('[data-action="commit-order"]').click();
      await page.locator('[data-action="open-licence-entry"]').click();
      // FR-021: an administrator authorizes before any code may be typed.
      await page.locator('[data-admin="u-admin"]').click();
      for (const digit of '4271') await page.locator(`[data-key="${digit}"]`).click();
      await page.locator('[data-key="done"]').click();
    },
  },
  {
    /*
     * The renewal strip. `ready` waits on the strip itself rather than on the
     * till, so nothing is measured while the licence state is still in flight.
     */
    id: 'licence-warning',
    ready: '[data-region="licence-banner"]',
    open: async (page) => {
      const seed = defaultSeed();
      seed.licence = {
        ...seed.licence,
        status: 'expiring',
        trialOrdersUsed: 20,
        ordersRemaining: 0,
        expiresOn: '2026-09-13',
        daysRemaining: 18,
      };
      await installMockIpc(page, {}, seed);
      await openTill(page, 'cashier');
    },
  },
  {
    id: 'settings-licence',
    ready: '[data-region="licence-status"]',
    open: async (page) => {
      await installMockIpc(page, {}, spentTrialSeed());
      await admin(page, 'settings');
    },
  },
];

/** Reach a screen and wait for it to be ready to measure. */
export async function openScreen(page: Page, screen: ScreenCase): Promise<void> {
  await screen.open(page);
  await page.locator(screen.ready).first().waitFor({ state: 'visible' });
  // Fonts settle before anything is measured: a fallback face changes every box
  // on the screen, which would make a fit or a touch floor pass or fail by
  // timing rather than by layout.
  await page.evaluate(() => document.fonts.ready);
}
