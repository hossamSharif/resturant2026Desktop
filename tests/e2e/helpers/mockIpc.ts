import type { Page } from '@playwright/test';

import { catalogItems, categories } from '../../../src/fixtures/catalog';

/*
 * Layer 1's IPC mock (research.md §4, plan.md Deviation 2, FR-015).
 *
 * Layer 1 runs against `pnpm dev` in a plain chromium — there is no Tauri
 * runtime, so `invoke` would throw rather than merely return the wrong thing.
 * `src/lib/ipc.ts` therefore prefers a `window.__POS_IPC__` handler table when
 * one is present, and this module installs it.
 *
 * ---------------------------------------------------------------------------
 * THE FIXTURES ARE RETAINED, NEVER DELETED (FR-015)
 * ---------------------------------------------------------------------------
 * Feature 002 replaces the fixture *imports* in the till components with real
 * `list_items` / `list_categories` calls (T060). The fixture *data* stays, and
 * becomes this layer's seed. That is what keeps layer 1 hermetic: no database,
 * no build step, no ordering between specs, and a known menu every assertion
 * can derive its expectations from.
 *
 * Imports come from `catalog.ts`, never `menu.ts` — the latter resolves images
 * through `import.meta.glob` and does not load outside Vite.
 *
 * ---------------------------------------------------------------------------
 * How it works, and the one constraint that shapes it
 * ---------------------------------------------------------------------------
 * `page.addInitScript(fn, arg)` runs `fn` in the PAGE, before any application
 * script. It serialises the function source and structured-clones `arg`, which
 * means:
 *
 *   - the seed must be plain data — no closures over module scope, and nothing
 *     from `menu.ts`;
 *   - a spec that wants a command to behave differently supplies that as DATA
 *     (`overrides` below), not as a function.
 *
 * That constraint is why refusals are expressed as `{ __throw: PosError }`
 * rather than as a handler that throws: an error a spec wants raised has to
 * survive being cloned into the page.
 */

/** Mirrors the `PosError` shape in `src/lib/ipc.ts`. */
export interface MockPosError {
  kind: string;
  message: string;
  seconds_remaining?: number;
  order_numbers?: number[];
}

/**
 * What a mocked command returns.
 *
 * A plain value is resolved. `{ __throw }` is rejected with that `PosError` —
 * which is how the lockout (SC-007), the discount threshold (SC-016), and the
 * double void (FR-066) get layer 1 coverage with no database behind them.
 */
export type MockResult = unknown | { __throw: MockPosError };

/** Command name → the value that command returns for this spec. */
export type MockOverrides = Record<string, MockResult>;

/** The seed, as plain structured-cloneable data. */
export interface MockSeed {
  categories: { id: string; name: string; displayOrder: number; isActive: boolean }[];
  items: {
    id: string;
    name: string;
    priceMinor: number;
    categoryId: string;
    imageFilename: string | null;
    isAvailable: boolean;
    isActive: boolean;
  }[];
  bankAccounts: {
    id: string;
    displayName: string;
    accountIdentifier: string;
    isActive: boolean;
  }[];
  /**
   * `pin` exists ONLY in the mock, as a plaintext comparison target. There is
   * no plaintext PIN anywhere in the real system (SC-008) — Argon2id and the
   * persisted lockout are `cargo test`'s to prove, and this layer proves what
   * the screen does with the answer.
   */
  users: {
    id: string;
    name: string;
    role: 'admin' | 'cashier';
    isActive: boolean;
    pin: string;
  }[];
  settings: Record<string, string | null>;

  /* --- Story 4 (T134) ---------------------------------------------------- */

  /**
   * At most one row with `closedAt: null`, mirroring the `one_open_shift`
   * partial unique index. `open_shift` below enforces that rather than trusting
   * the seed, because the refusal is what `us4-till-unavailable.spec.ts` tests.
   */
  shifts: {
    id: string;
    openingFloatMinor: number;
    openedByUserId: string;
    openedAt: string;
    countedCashMinor: number | null;
    closedByUserId: string | null;
    closedAt: string | null;
  }[];
  payouts: {
    id: string;
    shiftId: string;
    amountMinor: number;
    reason: string;
    userId: string;
    createdAt: string;
  }[];
  /**
   * Committed sales. Seeded empty; `commit_order` (T163) appends.
   *
   * `isVoided` is a flag here where the database derives it from a `voids`
   * row — the mock is not reproducing the schema, it is reproducing the
   * command surface. What it must reproduce faithfully is the *consequence*:
   * every figure below filters voided orders out, and only `list_shift_orders`
   * shows them (FR-063).
   */
  /* --- Story 6 (T195) ---------------------------------------------------- */

  /**
   * The print queue, as a table would hold it (FR-077).
   *
   * Seeded empty; `enqueue_print_job` appends. A spec that needs the retry
   * banner makes `send_print_job` reject with `PrinterUnreachable` via
   * `refuses()`, which is the only way to reach that path without a printer.
   */
  printJobs: {
    id: string;
    kind: 'receipt' | 'kitchen' | 'shift_report';
    orderId: string | null;
    shiftId: string | null;
    state: 'queued' | 'sent' | 'failed' | 'discarded';
    attempts: number;
    lastError: string | null;
    createdAt: string;
  }[];

  orders: {
    id: string;
    orderNumber: number;
    businessDate: string;
    shiftId: string;
    createdAt: string;
    lines: {
      itemId: string;
      nameAtSale: string;
      unitPriceAtSaleMinor: number;
      categoryNameAtSale: string;
      qty: number;
    }[];
    subtotalMinor: number;
    discountType: 'percent' | 'amount' | null;
    discountValue: number | null;
    discountAmountMinor: number;
    /**
     * FR-052 — who authorized an over-threshold discount, for the shift
     * report's discount list.
     *
     * Optional, because absent and `null` mean the same thing here — no
     * authorization was needed — and every seed written before Story 7 says so
     * by omission. `commit_order` sets it explicitly.
     */
    discountAuthorizedByUserId?: string | null;
    totalMinor: number;
    method: 'cash' | 'bank';
    bankAccountId: string | null;
    referenceNo: string | null;
    receivedMinor: number | null;
    isVoided: boolean;
    voidReason: string | null;
    voidedByUserId: string | null;
  }[];

  /* --- Story 8 (004) ------------------------------------------------------ */

  /**
   * The licence, exactly as `get_licence_state` returns it.
   *
   * Seeded on a full trial, so every spec written before this feature keeps
   * selling. A spec that wants the block, the warning chip, the one-time notice
   * or the expiry banner overrides this object — the states are reachable by
   * setting fields, never by selling twenty times.
   *
   * `activate_licence` in the handler table below accepts one fixed code, and
   * that is the only place in the test suite a code is "correct". Verifying a
   * real one needs the vendor key, which is `cargo test`'s to prove — this
   * layer proves what the SCREEN does with the answer.
   */
  licence: {
    status: 'trial' | 'active' | 'expiring' | 'expired';
    trialOrdersUsed: number;
    trialOrdersLimit: number;
    ordersRemaining: number;
    requestCode: string;
    expiresOn: string | null;
    daysRemaining: number | null;
    lockedSeconds: number | null;
    shouldWarn: boolean;
  };

  /**
   * The one activation code this mock accepts (004).
   *
   * **Seed data, not a module constant.** The handler table is installed with
   * `addInitScript`, which structured-clones its argument into the page — a
   * module-level identifier referenced inside a handler is a `ReferenceError`
   * at run time, and it surfaces as the screen's catch-all message rather than
   * as anything that names the cause.
   *
   * Top level rather than inside `licence`, so `get_licence_state` never hands
   * the correct answer to the application. That the real system never stores
   * one is the whole point of the design (FR-022), and a mock that broke the
   * property in passing would make it easy to stop noticing.
   */
  activationCode: string;
}

/**
 * The one code the mock accepts (004). Twelve digits, like a real one.
 *
 * Not derived from anything: the derivation needs the vendor key and a machine
 * identity, neither of which exists in a browser. `cargo test` proves the
 * derivation against committed vectors; this proves the screen.
 */
export const MOCK_ACTIVATION_CODE = '1111-2222-3333';

/**
 * The default seed: feature 001's fixture menu, in the shape the Rust commands
 * return.
 *
 * `imageFilename` carries the slug rather than a resolved URL, because that is
 * what `items.image_filename` holds — a filename, never bytes and never a URL
 * (Principle XII). The component under test is responsible for resolving it,
 * and mocking a URL here would let a broken resolution pass.
 */
export function defaultSeed(): MockSeed {
  return {
    categories: categories.map((category) => ({
      id: category.id,
      name: category.name,
      displayOrder: category.order,
      isActive: true,
    })),
    items: catalogItems.map((item) => ({
      id: item.id,
      name: item.name,
      priceMinor: item.priceMinor,
      categoryId: item.categoryId,
      imageFilename: item.imageSlug ?? null,
      isAvailable: item.isAvailable ?? true,
      isActive: item.isActive ?? true,
    })),
    bankAccounts: [
      {
        id: 'bank-khartoum',
        displayName: 'بنك الخرطوم',
        accountIdentifier: '4471',
        isActive: true,
      },
      {
        id: 'bank-omdurman',
        displayName: 'بنك أم درمان',
        accountIdentifier: '9903',
        isActive: true,
      },
    ],
    users: [
      { id: 'u-admin', name: 'حسن', role: 'admin', isActive: true, pin: '4271' },
      { id: 'u-cashier', name: 'فاطمة', role: 'cashier', isActive: true, pin: '1122' },
    ],
    settings: {
      restaurant_name: 'مطعم النيل',
      logo_filename: null,
      // Seeded high enough that an ordinary discount needs no authorization,
      // so the SC-016 spec has to raise the discount deliberately to reach the
      // prompt rather than tripping it by accident on every other test.
      discount_threshold_minor: '500',
      paper_dot_width: '576',
      printer_connection: 'network',
      printer_address: '192.168.1.50:9100',
      backup_path: null,
      backup_nightly_time: '23:30',
      first_run_complete: '1',
    },

    /*
     * T134 — the default seed carries ONE OPEN SHIFT.
     *
     * Deliberate, and it is the ordinary state of a trading restaurant rather
     * than a convenience: FR-040 makes the till unavailable without one, so a
     * seed with no shift would land every Story 1–3 spec on the shift-open
     * screen instead of the till they are testing.
     *
     * `us4-till-unavailable.spec.ts` seeds `shifts: []` to reach the other
     * state, which is the case that actually needs asserting.
     */
    shifts: [
      {
        id: 'shift-open',
        openingFloatMinor: 2_000,
        openedByUserId: 'u-cashier',
        openedAt: '2026-08-16T08:00:00',
        countedCashMinor: null,
        closedByUserId: null,
        closedAt: null,
      },
    ],
    payouts: [],
    orders: [],
    printJobs: [],

    // A full trial, so every spec that predates 004 still sells.
    licence: {
      status: 'trial',
      trialOrdersUsed: 0,
      trialOrdersLimit: 20,
      ordersRemaining: 20,
      requestCode: '4821-9077-3164',
      expiresOn: null,
      daysRemaining: null,
      lockedSeconds: null,
      shouldWarn: false,
    },
    activationCode: MOCK_ACTIVATION_CODE,
  };
}

/**
 * Install the handler table on `page`, before any application script runs.
 *
 * Call this **before** `page.goto`. `addInitScript` applies to subsequent
 * navigations, so installing it afterwards leaves the first load unmocked —
 * which surfaces as a screen that renders empty exactly once and then works,
 * the most confusing shape a test failure can take.
 *
 * @param overrides Per-spec command results, merged over the defaults. A
 *                  `{ __throw }` value makes that command reject.
 */
export async function installMockIpc(
  page: Page,
  overrides: MockOverrides = {},
  seed: MockSeed = defaultSeed(),
): Promise<void> {
  await page.addInitScript(
    ({ seed, overrides }: { seed: MockSeed; overrides: MockOverrides }) => {
      const isThrow = (value: unknown): value is { __throw: MockPosError } =>
        typeof value === 'object' &&
        value !== null &&
        '__throw' in (value as Record<string, unknown>);

      /*
       * T215 — the three period reports are administrator-only, OUTRIGHT
       * (FR-090a). Not "a cashier sees a narrower range": a cashier reaches
       * none of them, by any route, and the mock has to refuse exactly what
       * Rust refuses or `us7-cashier-scope.spec.ts` would be asserting that a
       * hidden control is a control.
       */
      const requireAdmin = (userId: unknown) => {
        const caller = seed.users.find((u) => u.id === userId && u.isActive);
        if (!caller || caller.role !== 'admin') {
          throw {
            kind: 'Unauthorized',
            message: 'الرقم السري غير صحيح، أو لا تملك صلاحية هذه العملية. راجع المدير.',
          };
        }
      };

      /*
       * The default handler table.
       *
       * Story-by-story handlers are added here as their commands land:
       *   Story 1 — T061 (below)   Story 2 — T084   Story 3 — T111
       *   Story 4 — T134   Story 5 — T163   Story 6 — T195   Story 7 — T215
       *
       * A command with no entry and no override is deliberately left absent
       * rather than given a permissive stub. `src/lib/ipc.ts` then falls
       * through to the real `invoke`, which fails loudly in a browser — so a
       * screen calling a command nobody mocked fails the spec instead of
       * silently rendering against `undefined`.
       */
      const defaults: Record<string, (args: Record<string, unknown>) => unknown> = {
        /* --- Story 1 (T061) ------------------------------------------- */

        // Already migrated: `applied` is empty, which is what a second call
        // returns on a real database (SC-002).
        run_migrations: () => ({ applied: [], currentVersion: 1 }),

        /*
         * Stateful against the seed, deliberately.
         *
         * `first_run_complete` defaults to '1', so ordinary specs land on the
         * till. A spec that seeds it '0' gets the wizard — and because
         * `complete_first_run` below flips it, finishing the wizard actually
         * reaches the till.
         *
         * A fixed `complete: true` here would make the wizard's whole reason
         * for existing untestable: the spec could drive the two steps and then
         * assert nothing about what happened, which is a test that passes
         * whatever the screen does.
         */
        get_first_run_state: () => ({
          complete: seed.settings.first_run_complete === '1',
          restaurantName: seed.settings.restaurant_name ?? null,
        }),

        complete_first_run: (args) => {
          seed.settings.restaurant_name = String(args.restaurantName ?? '');
          seed.settings.first_run_complete = '1';
          return {
            id: 'u-admin',
            name: String(args.adminName ?? ''),
            role: 'admin',
            isActive: true,
          };
        },

        get_settings: () => ({ ...seed.settings }),

        // Writes into the in-page seed, so a spec that changes a setting and
        // re-reads it sees its own change — the mock has to be consistent
        // within a spec or the settings screen cannot be tested at all.
        set_setting: (args) => {
          const key = String(args.key ?? '');
          seed.settings[key] = (args.value as string | null) ?? null;
          return undefined;
        },

        // Skipped, not Taken: the ordinary case is a backup already existing
        // for today. FR-013's Unavailable path is reached by override, since
        // that is what `us1-settings.spec.ts` needs to render the banner.
        run_backup: () => ({
          outcome: 'Skipped',
          reason: 'توجد نسخة احتياطية لليوم بالفعل.',
        }),

        list_backups: () => [],

        get_data_directory: () => 'C:\\ProgramData\\com.resturant2026.till',

        list_categories: (args) =>
          [...seed.categories]
            .filter((c) => args.includeInactive || c.isActive)
            .sort((a, b) => a.displayOrder - b.displayOrder),

        /*
         * NOTE the asymmetry, and it is the real rule rather than an oversight:
         * `includeInactive` filters on `isActive` only. An item with
         * `isAvailable: false` is still returned, because FR-022 wants it
         * dimmed and untappable on the till, not hidden.
         *
         * An item in a DEACTIVATED CATEGORY is excluded, matching
         * `list_items_in` — deactivating a category takes its items off the
         * till with it, or the grid would hold cards the band cannot reach.
         */
        list_items: (args) =>
          seed.items.filter((i) => {
            if (args.includeInactive) return true;
            const category = seed.categories.find((c) => c.id === i.categoryId);
            return i.isActive && category?.isActive !== false;
          }),

        /* --- Story 2 (T084) ------------------------------------------- */

        save_category: (args) => {
          const input = args.category as {
            id: string | null;
            name: string;
            displayOrder: number;
          };
          if (input.id) {
            const existing = seed.categories.find((c) => c.id === input.id)!;
            existing.name = input.name;
            existing.displayOrder = input.displayOrder;
            return existing;
          }
          const created = {
            id: `cat-${seed.categories.length + 1}`,
            name: input.name,
            displayOrder: input.displayOrder,
            isActive: true,
          };
          seed.categories.push(created);
          return created;
        },

        reorder_categories: (args) => {
          (args.orderedIds as string[]).forEach((id, index) => {
            const category = seed.categories.find((c) => c.id === id);
            if (category) category.displayOrder = index + 1;
          });
          return undefined;
        },

        set_category_active: (args) => {
          const category = seed.categories.find((c) => c.id === args.id)!;
          category.isActive = Boolean(args.active);
          return category;
        },

        save_item: (args) => {
          const input = args.item as {
            id: string | null;
            name: string;
            priceMinor: number;
            categoryId: string;
            imageFilename: string | null;
          };
          if (input.id) {
            const existing = seed.items.find((i) => i.id === input.id)!;
            Object.assign(existing, input);
            return existing;
          }
          const created = {
            ...input,
            id: `item-${seed.items.length + 1}`,
            isAvailable: true,
            isActive: true,
          };
          seed.items.push(created);
          return created;
        },

        set_item_active: (args) => {
          const item = seed.items.find((i) => i.id === args.id)!;
          item.isActive = Boolean(args.active);
          return item;
        },

        set_item_available: (args) => {
          const item = seed.items.find((i) => i.id === args.id)!;
          item.isAvailable = Boolean(args.available);
          return item;
        },

        // The real command resizes, encodes WebP, and returns a FILENAME. The
        // mock returns a filename too — never a data: URL — so a screen that
        // wrongly treats the value as a src fails here rather than in Tauri.
        store_image: () => `item-${Date.now()}.webp`,

        list_bank_accounts: (args) =>
          seed.bankAccounts.filter((a) => args.includeInactive || a.isActive),

        save_bank_account: (args) => {
          const input = args.account as {
            id: string | null;
            displayName: string;
            accountIdentifier: string;
          };
          // Mirrors `save_in` in domain/banking.rs. The mock has to refuse what
          // the command refuses, or the screen's refusal path is untestable —
          // and a screen that shows no refusal would pass here and fail on the
          // client's machine.
          if (input.displayName.trim() === '') {
            throw { kind: 'Validation', message: 'اكتب اسم الحساب.' };
          }
          if (input.accountIdentifier.trim() === '') {
            throw { kind: 'Validation', message: 'اكتب رقم الحساب.' };
          }
          if (input.id) {
            const existing = seed.bankAccounts.find((a) => a.id === input.id)!;
            Object.assign(existing, input);
            return existing;
          }
          const created = {
            ...input,
            id: `bank-${seed.bankAccounts.length + 1}`,
            isActive: true,
          };
          seed.bankAccounts.push(created);
          return created;
        },

        set_bank_account_active: (args) => {
          const account = seed.bankAccounts.find((a) => a.id === args.id)!;
          account.isActive = Boolean(args.active);
          return account;
        },

        /* --- Story 3 (T111) ------------------------------------------- */

        list_active_users: () =>
          seed.users
            .filter((u) => u.isActive)
            .map(({ id, name, role }) => ({ id, name, role })),

        list_users: (args) =>
          seed.users.filter((u) => args.includeInactive || u.isActive),

        save_user: (args) => {
          const input = args.user as {
            id: string | null;
            name: string;
            role: 'admin' | 'cashier';
          };
          if (input.id) {
            const existing = seed.users.find((u) => u.id === input.id)!;
            // FR-036, demotion half — the mock enforces it because the SCREEN's
            // behaviour on refusal is what the spec is testing.
            const others = seed.users.filter(
              (u) => u.id !== input.id && u.role === 'admin' && u.isActive,
            ).length;
            if (existing.role === 'admin' && input.role === 'cashier' && others === 0) {
              throw {
                kind: 'Validation',
                message: 'لا يمكن إيقاف آخر مدير أو تغيير صلاحيته. عيّن مديرًا آخر أولًا.',
              };
            }
            existing.name = input.name;
            existing.role = input.role;
            return existing;
          }
          const created = {
            id: `user-${seed.users.length + 1}`,
            name: input.name,
            role: input.role,
            isActive: true,
            pin: String((args.user as { pin?: string }).pin ?? ''),
          };
          seed.users.push(created);
          return created;
        },

        reset_pin: (args) => {
          const user = seed.users.find((u) => u.id === args.targetUserId)!;
          user.pin = String(args.newPin ?? '');
          return undefined;
        },

        set_user_active: (args) => {
          const user = seed.users.find((u) => u.id === args.id)!;
          if (!args.active) {
            const others = seed.users.filter(
              (u) => u.id !== args.id && u.role === 'admin' && u.isActive,
            ).length;
            if (user.role === 'admin' && others === 0) {
              throw {
                kind: 'Validation',
                message: 'لا يمكن إيقاف آخر مدير أو تغيير صلاحيته. عيّن مديرًا آخر أولًا.',
              };
            }
          }
          user.isActive = Boolean(args.active);
          return user;
        },

        /*
         * PIN checks in the mock are plaintext comparisons against the seed.
         *
         * That is not a weakening of anything: Argon2id and the persisted
         * lockout are `cargo test`'s to prove (SC-007, SC-008), and this layer
         * exists to prove what the SCREEN does with the answer. A spec that
         * needs the lockout path uses `refuses({ kind: 'LockedOut', ... })`.
         */
        sign_in: (args) => {
          const user = seed.users.find((u) => u.id === args.userId);
          if (!user || !user.isActive || user.pin !== String(args.pin)) {
            throw {
              kind: 'Unauthorized',
              message: 'الرقم السري غير صحيح، أو لا تملك صلاحية هذه العملية. راجع المدير.',
            };
          }
          return { userId: user.id, name: user.name, role: user.role };
        },

        authorize_admin: (args) => {
          const user = seed.users.find((u) => u.id === args.adminUserId);
          if (!user || !user.isActive || user.role !== 'admin' || user.pin !== String(args.pin)) {
            throw {
              kind: 'Unauthorized',
              message: 'الرقم السري غير صحيح، أو لا تملك صلاحية هذه العملية. راجع المدير.',
            };
          }
          return { userId: user.id };
        },

        /* --- Story 4 (T134) ------------------------------------------- */

        /*
         * The drawer figures, computed the way Rust computes them, because
         * the SEPARATION is what the specs assert and a mock that summed
         * bank into cash would let a broken screen pass (SC-012).
         *
         * `.filter((o) => !o.isVoided)` is this layer's `v_active_orders`.
         */
        get_open_shift: () => seed.shifts.find((s) => s.closedAt === null) ?? null,

        /* --- Story 8 (004) --------------------------------------------- */

        get_licence_state: () => seed.licence,

        mark_licence_warned: () => {
          // FR-008. Once per term: the flag is cleared here so a refetch does
          // not re-open the notice, which is what the real command does.
          seed.licence.shouldWarn = false;
          return undefined;
        },

        /*
         * One fixed correct code (`MOCK_ACTIVATION_CODE`), because verifying a
         * real one needs the vendor key and a machine identity, and neither
         * exists in a browser. What this layer asserts is what the SCREEN does
         * with each answer; `cargo test` asserts the derivations.
         *
         * A spec wanting the lockout overrides this with `refuses()`.
         */
        activate_licence: (args) => {
          const code = String(args.code ?? '').replace(/\D/g, '');
          if (code !== seed.activationCode.replace(/\D/g, '')) {
            throw {
              kind: 'Validation',
              message: 'رمز التفعيل غير صحيح. تأكّد من الأرقام مع المورّد وأعد المحاولة.',
            };
          }
          seed.licence = {
            ...seed.licence,
            status: 'active',
            expiresOn: '2027-08-26',
            daysRemaining: 365,
            lockedSeconds: null,
            shouldWarn: false,
          };
          return seed.licence;
        },

        open_shift: (args) => {
          // Mirrors the `one_open_shift` partial unique index. The refusal is
          // the point of `us4-till-unavailable.spec.ts`.
          if (seed.shifts.some((s) => s.closedAt === null)) {
            throw {
              kind: 'Conflict',
              message: 'توجد وردية مفتوحة بالفعل. أقفلها قبل فتح وردية جديدة.',
            };
          }
          const created = {
            id: `shift-${seed.shifts.length + 1}`,
            openingFloatMinor: Number(args.openingFloatMinor ?? 0),
            openedByUserId: String(args.userId ?? ''),
            openedAt: '2026-08-16T08:00:00',
            countedCashMinor: null,
            closedByUserId: null,
            closedAt: null,
          };
          seed.shifts.push(created);
          return created;
        },

        record_payout: (args) => {
          const amountMinor = Number(args.amountMinor ?? 0);
          const reason = String(args.reason ?? '').trim();
          // Both refusals mirror `record_payout_in`. The screen's refusal path
          // is what the spec tests, so the mock has to refuse what Rust refuses.
          if (amountMinor <= 0) {
            throw { kind: 'Validation', message: 'أدخل مبلغ الصرف — أكبر من صفر.' };
          }
          if (reason === '') {
            throw { kind: 'Validation', message: 'اكتب سبب الصرف.' };
          }
          const created = {
            id: `payout-${seed.payouts.length + 1}`,
            shiftId: String(args.shiftId ?? ''),
            amountMinor,
            reason,
            userId: String(args.userId ?? ''),
            createdAt: '2026-08-16T12:00:00',
          };
          seed.payouts.push(created);
          return created;
        },

        close_shift: (args) => {
          const shiftId = String(args.shiftId ?? '');
          const shift = seed.shifts.find((s) => s.id === shiftId);
          if (!shift) {
            throw { kind: 'NotFound', message: 'الوردية غير موجودة. حدّث الشاشة.' };
          }
          const countedMinor = Number(args.countedCashMinor ?? 0);
          const active = seed.orders.filter((o) => o.shiftId === shiftId && !o.isVoided);

          const cashSales = active
            .filter((o) => o.method === 'cash')
            .reduce((sum, o) => sum + o.totalMinor, 0);
          const payouts = seed.payouts
            .filter((p) => p.shiftId === shiftId)
            .reduce((sum, p) => sum + p.amountMinor, 0);

          // FR-043. No bank term anywhere in this expression, exactly as
          // `expected_cash_minor` in Rust has no bank input.
          const expectedMinor = shift.openingFloatMinor + cashSales - payouts;

          const byAccount = new Map<string, number>();
          for (const order of active) {
            if (order.method !== 'bank' || !order.bankAccountId) continue;
            byAccount.set(
              order.bankAccountId,
              (byAccount.get(order.bankAccountId) ?? 0) + order.totalMinor,
            );
          }

          shift.countedCashMinor = countedMinor;
          shift.closedByUserId = String(args.userId ?? '');
          shift.closedAt = '2026-08-16T22:00:00';

          return {
            expectedMinor,
            countedMinor,
            varianceMinor: countedMinor - expectedMinor,
            bankByAccount: [...byAccount.entries()]
              .map(([accountId, amountMinor]) => ({
                accountId,
                displayName:
                  seed.bankAccounts.find((a) => a.id === accountId)?.displayName ?? accountId,
                amountMinor,
              }))
              .sort((a, b) => a.displayName.localeCompare(b.displayName)),
            voidCount: seed.orders.filter((o) => o.shiftId === shiftId && o.isVoided)
              .length,
          };
        },

        /* --- Story 5 (T163) ------------------------------------------- */

        /*
         * The mock reproduces the COMMAND SURFACE, not the schema — but it
         * has to refuse everything Rust refuses, because the screen's
         * behaviour on refusal is what these specs test. A permissive mock
         * would let a till that silently applies an unauthorized discount
         * pass here and fail on the client's machine.
         */
        commit_order: (args) => {
          const input = args.order as {
            shiftId: string;
            lines: {
              itemId: string;
              nameAtSale: string;
              unitPriceAtSaleMinor: number;
              categoryNameAtSale: string;
              qty: number;
            }[];
            discount: {
              kind: 'percent' | 'amount';
              value: number;
              authorizedByUserId: string | null;
            } | null;
            payment: {
              method: 'cash' | 'bank';
              bankAccountId: string | null;
              referenceNo: string | null;
              receivedMinor: number | null;
            };
          };

          const shift = seed.shifts.find(
            (s) => s.id === input.shiftId && s.closedAt === null,
          );
          if (!shift) {
            throw {
              kind: 'Conflict',
              message: 'الوردية غير مفتوحة. افتح وردية قبل تسجيل البيع.',
            };
          }
          if (input.lines.length === 0) {
            throw {
              kind: 'Validation',
              message: 'أضف صنفًا واحدًا على الأقل قبل إتمام الطلب.',
            };
          }

          /*
           * 004 FR-010, FR-011. AFTER the shift check, exactly as `commit_in`
           * orders it — a closed shift on a blocked machine is still reported
           * as a closed shift.
           */
          const maySell =
            seed.licence.status === 'active' ||
            seed.licence.status === 'expiring' ||
            (seed.licence.status === 'trial' && seed.licence.ordersRemaining > 0);
          if (!maySell) {
            throw {
              kind: 'LicenceRequired',
              message:
                seed.licence.status === 'expired'
                  ? 'انتهت مدة ترخيص البرنامج. لم يُحفظ الطلب ولم يتغيّر شيء — الأصناف كما هي. افتح شاشة التفعيل لإتمام تفعيل البرنامج.'
                  : 'انتهت النسخة التجريبية المجانية. لم يُحفظ الطلب ولم يتغيّر شيء — الأصناف كما هي. افتح شاشة التفعيل لإتمام تفعيل البرنامج.',
            };
          }

          const subtotalMinor = input.lines.reduce(
            (sum, l) => sum + l.unitPriceAtSaleMinor * l.qty,
            0,
          );

          // Half-up, matching `resolve_discount_minor` in domain/orders.rs.
          let discountAmountMinor = 0;
          if (input.discount) {
            discountAmountMinor =
              input.discount.kind === 'amount'
                ? input.discount.value
                : Math.floor((subtotalMinor * input.discount.value + 50) / 100);

            if (discountAmountMinor > subtotalMinor) {
              throw {
                kind: 'Validation',
                message: `الخصم أكبر من مجموع الطلب. أكبر خصم ممكن هو ${subtotalMinor}.`,
              };
            }

            // SC-016 — the threshold is re-checked HERE too, and the
            // authorizer must be an active administrator. An id that merely
            // arrived in the payload proves nothing.
            const threshold = Number(seed.settings.discount_threshold_minor ?? '0');
            if (discountAmountMinor > threshold) {
              const authorizer = seed.users.find(
                (u) => u.id === input.discount?.authorizedByUserId,
              );
              if (!authorizer || authorizer.role !== 'admin' || !authorizer.isActive) {
                throw {
                  kind: 'Unauthorized',
                  message:
                    'الرقم السري غير صحيح، أو لا تملك صلاحية هذه العملية. راجع المدير.',
                };
              }
            }
          }

          const totalMinor = subtotalMinor - discountAmountMinor;

          if (input.payment.method === 'cash') {
            if ((input.payment.receivedMinor ?? 0) < totalMinor) {
              throw {
                kind: 'Validation',
                message: `المبلغ المستلم أقل من الإجمالي. المطلوب ${totalMinor}.`,
              };
            }
          } else if (
            !input.payment.bankAccountId ||
            !String(input.payment.referenceNo ?? '').trim()
          ) {
            throw {
              kind: 'Validation',
              message: 'اختر الحساب البنكي واكتب رقم الحوالة.',
            };
          }

          // FR-059 — numbering is per business date and resets with it.
          const businessDate = '2026-08-16';
          const orderNumber =
            seed.orders
              .filter((o) => o.businessDate === businessDate)
              .reduce((max, o) => Math.max(max, o.orderNumber), 0) + 1;

          const created = {
            id: `order-${seed.orders.length + 1}`,
            orderNumber,
            businessDate,
            shiftId: input.shiftId,
            createdAt: '2026-08-16T12:00:00',
            lines: input.lines,
            subtotalMinor,
            discountType: input.discount?.kind ?? null,
            discountValue: input.discount?.value ?? null,
            discountAmountMinor,
            discountAuthorizedByUserId: input.discount?.authorizedByUserId ?? null,
            totalMinor,
            method: input.payment.method,
            bankAccountId: input.payment.bankAccountId,
            referenceNo: input.payment.referenceNo,
            receivedMinor:
              input.payment.method === 'cash' ? input.payment.receivedMinor : null,
            isVoided: false,
            voidReason: null,
            voidedByUserId: null,
          };
          seed.orders.push(created);

          return {
            orderId: created.id,
            orderNumber,
            businessDate,
            totalMinor,
          };
        },

        // Newest first, and voided orders are INCLUDED and marked (FR-063).
        list_shift_orders: (args) =>
          seed.orders
            .filter((o) => o.shiftId === args.shiftId)
            .sort((a, b) => b.orderNumber - a.orderNumber)
            .map((o) => ({
              orderId: o.id,
              orderNumber: o.orderNumber,
              totalMinor: o.totalMinor,
              method: o.method,
              isVoided: o.isVoided,
            })),

        get_order: (args) => {
          const order = seed.orders.find((o) => o.id === args.orderId);
          if (!order) {
            throw { kind: 'NotFound', message: 'الطلب غير موجود. حدّث الشاشة.' };
          }
          return {
            orderId: order.id,
            orderNumber: order.orderNumber,
            businessDate: order.businessDate,
            createdAt: order.createdAt,
            lines: order.lines.map((l) => ({
              nameAtSale: l.nameAtSale,
              unitPriceAtSaleMinor: l.unitPriceAtSaleMinor,
              categoryNameAtSale: l.categoryNameAtSale,
              qty: l.qty,
              lineTotalMinor: l.unitPriceAtSaleMinor * l.qty,
            })),
            subtotalMinor: order.subtotalMinor,
            discountType: order.discountType,
            discountValue: order.discountValue,
            discountAmountMinor: order.discountAmountMinor,
            totalMinor: order.totalMinor,
            method: order.method,
            bankAccountName:
              seed.bankAccounts.find((a) => a.id === order.bankAccountId)?.displayName ??
              null,
            referenceNo: order.referenceNo,
            receivedMinor: order.receivedMinor,
            isVoided: order.isVoided,
          };
        },

        void_order: (args) => {
          const order = seed.orders.find((o) => o.id === args.orderId);
          if (!order) {
            throw { kind: 'NotFound', message: 'الطلب غير موجود. حدّث الشاشة.' };
          }
          if (!String(args.reason ?? '').trim()) {
            throw {
              kind: 'Validation',
              message: 'اكتب سبب الإلغاء — يظهر في تقرير الوردية.',
            };
          }
          // FR-064 — a cashier cannot self-authorize.
          const authorizer = seed.users.find((u) => u.id === args.authorizedByUserId);
          if (!authorizer || authorizer.role !== 'admin' || !authorizer.isActive) {
            throw {
              kind: 'Unauthorized',
              message: 'الرقم السري غير صحيح، أو لا تملك صلاحية هذه العملية. راجع المدير.',
            };
          }
          // FR-066 — UNIQUE(order_id). The original stands.
          if (order.isVoided) {
            throw {
              kind: 'Conflict',
              message: 'هذا الطلب ملغي بالفعل. لا يمكن إلغاؤه مرتين.',
            };
          }

          order.isVoided = true;
          order.voidReason = String(args.reason);
          order.voidedByUserId = authorizer.id;
          return {
            id: `void-${order.id}`,
            orderId: order.id,
            reason: order.voidReason,
            voidedByUserId: authorizer.id,
            voidedAt: '2026-08-16T12:30:00',
          };
        },

        /* --- Story 6 (T195) ------------------------------------------- */

        enqueue_print_job: (args) => {
          const created = {
            id: `job-${seed.printJobs.length + 1}`,
            kind: args.kind as 'receipt' | 'kitchen' | 'shift_report',
            orderId: (args.orderId as string | null) ?? null,
            shiftId: (args.shiftId as string | null) ?? null,
            state: 'queued' as const,
            attempts: 0,
            lastError: null,
            createdAt: '2026-08-16T12:00:00',
          };
          seed.printJobs.push(created);
          return created;
        },

        /*
         * The happy path only.
         *
         * There is no printer behind layer 1 and there cannot be, so a mock
         * that "succeeded" for real would be asserting nothing. What this
         * proves is that the till CALLS it and moves on; the failure path —
         * the whole of SC-021 — is reached by a spec overriding this with
         * `refuses({ kind: 'PrinterUnreachable', ... })`, which is exactly the
         * shape Rust returns when the transport fails.
         *
         * The byte encoding, the `GS v 0` header, the length check and the
         * drawer kick are `cargo test`'s, against a fixture.
         */
        send_print_job: (args) => {
          const job = seed.printJobs.find((j) => j.id === args.jobId);
          if (!job) {
            throw { kind: 'NotFound', message: 'مهمة الطباعة غير موجودة.' };
          }
          job.attempts += 1;
          job.state = 'sent';
          job.lastError = null;
          return job;
        },

        list_print_jobs: (args) => {
          const states = (args.states as string[]) ?? [];
          return states.length === 0
            ? [...seed.printJobs]
            : seed.printJobs.filter((j) => states.includes(j.state));
        },

        discard_print_job: (args) => {
          const job = seed.printJobs.find((j) => j.id === args.jobId);
          if (!job) {
            throw { kind: 'NotFound', message: 'مهمة الطباعة غير موجودة.' };
          }
          // Not a delete — the row stays, in `discarded` (FR-025, SC-006).
          job.state = 'discarded';
          return job;
        },

        test_printer: () => undefined,

        /* --- Story 7 (T215) ------------------------------------------- */

        /*
         * The four report commands.
         *
         * `.filter((o) => !o.isVoided)` is this layer's `v_active_orders`, and
         * it is applied to EVERY figure below — the mock reproduces the
         * consequence of the view rather than the view itself.
         *
         * The scope refusals are reproduced faithfully (FR-090a, SC-009a). A
         * permissive mock here would let `us7-cashier-scope.spec.ts` pass
         * against an interface that merely hides the picker, which is the exact
         * failure the requirement names — the absence of a control is not one.
         */
        shift_report: (args) => {
          const shiftId = String(args.shiftId ?? '');
          const caller = seed.users.find((u) => u.id === args.userId && u.isActive);
          const shift = seed.shifts.find((s) => s.id === shiftId);
          if (!caller) {
            throw {
              kind: 'Unauthorized',
              message: 'الرقم السري غير صحيح، أو لا تملك صلاحية هذه العملية. راجع المدير.',
            };
          }
          if (!shift) {
            throw { kind: 'NotFound', message: 'الوردية غير موجودة. حدّث الشاشة.' };
          }
          if (caller.role !== 'admin') {
            // Their own open shift, or the one they just closed.
            const justClosed = seed.shifts
              .filter((s) => s.closedAt !== null)
              .sort((a, b) => String(a.closedAt).localeCompare(String(b.closedAt)))
              .at(-1);
            const permitted =
              (shift.closedAt === null && shift.openedByUserId === caller.id) ||
              (shift.closedByUserId === caller.id && shift.id === justClosed?.id);
            if (!permitted) {
              throw {
                kind: 'Unauthorized',
                message:
                  'الرقم السري غير صحيح، أو لا تملك صلاحية هذه العملية. راجع المدير.',
              };
            }
          }

          const active = seed.orders.filter((o) => o.shiftId === shiftId && !o.isVoided);
          const voided = seed.orders.filter((o) => o.shiftId === shiftId && o.isVoided);

          const cashSalesMinor = active
            .filter((o) => o.method === 'cash')
            .reduce((sum, o) => sum + o.totalMinor, 0);
          const payoutsMinor = seed.payouts
            .filter((p) => p.shiftId === shiftId)
            .reduce((sum, p) => sum + p.amountMinor, 0);
          // FR-043. No bank term, exactly as `expected_cash_minor` has none.
          const expectedCashMinor =
            shift.openingFloatMinor + cashSalesMinor - payoutsMinor;

          const byAccount = new Map<string, number>();
          for (const order of active) {
            if (order.method !== 'bank' || !order.bankAccountId) continue;
            byAccount.set(
              order.bankAccountId,
              (byAccount.get(order.bankAccountId) ?? 0) + order.totalMinor,
            );
          }

          const userName = (id: string | null) =>
            seed.users.find((u) => u.id === id)?.name ?? '';

          return {
            openedAt: shift.openedAt,
            closedAt: shift.closedAt,
            openedBy: userName(shift.openedByUserId),
            closedBy: shift.closedByUserId ? userName(shift.closedByUserId) : null,
            openingFloatMinor: shift.openingFloatMinor,
            cashSalesMinor,
            payoutsMinor,
            expectedCashMinor,
            countedCashMinor: shift.countedCashMinor,
            varianceMinor:
              shift.countedCashMinor === null
                ? null
                : shift.countedCashMinor - expectedCashMinor,
            bankByAccount: [...byAccount.entries()]
              .map(([accountId, amountMinor]) => ({
                accountId,
                displayName:
                  seed.bankAccounts.find((a) => a.id === accountId)?.displayName ??
                  accountId,
                amountMinor,
              }))
              .sort((a, b) => a.displayName.localeCompare(b.displayName)),
            grossMinor: active.reduce((sum, o) => sum + o.subtotalMinor, 0),
            discountTotalMinor: active.reduce(
              (sum, o) => sum + o.discountAmountMinor,
              0,
            ),
            netMinor: active.reduce((sum, o) => sum + o.totalMinor, 0),
            discounts: active
              .filter((o) => o.discountAmountMinor > 0)
              .sort((a, b) => a.orderNumber - b.orderNumber)
              .map((o) => ({
                orderNumber: o.orderNumber,
                amountMinor: o.discountAmountMinor,
                authorizedBy: o.discountAuthorizedByUserId
                  ? userName(o.discountAuthorizedByUserId)
                  : null,
              })),
            // FR-086 — the count reads the voided orders directly, and is the
            // one figure that is not zero on an all-voided shift.
            voidCount: voided.length,
            voids: voided
              .sort((a, b) => a.orderNumber - b.orderNumber)
              .map((o) => ({
                orderNumber: o.orderNumber,
                reason: o.voidReason ?? '',
                voidedBy: userName(o.voidedByUserId),
              })),
          };
        },

        daily_sales_report: (args) => {
          requireAdmin(args.userId);
          const from = String(args.from ?? '');
          const to = String(args.to ?? '');
          const active = seed.orders.filter(
            (o) => !o.isVoided && o.businessDate >= from && o.businessDate <= to,
          );

          const byAccount = new Map<string, number>();
          for (const order of active) {
            if (order.method !== 'bank' || !order.bankAccountId) continue;
            byAccount.set(
              order.bankAccountId,
              (byAccount.get(order.bankAccountId) ?? 0) + order.totalMinor,
            );
          }

          const netMinor = active.reduce((sum, o) => sum + o.totalMinor, 0);
          const orderCount = active.length;

          return {
            from,
            to,
            cashMinor: active
              .filter((o) => o.method === 'cash')
              .reduce((sum, o) => sum + o.totalMinor, 0),
            bankByAccount: [...byAccount.entries()]
              .map(([accountId, amountMinor]) => ({
                accountId,
                displayName:
                  seed.bankAccounts.find((a) => a.id === accountId)?.displayName ??
                  accountId,
                amountMinor,
              }))
              .sort((a, b) => a.displayName.localeCompare(b.displayName)),
            grossMinor: active.reduce((sum, o) => sum + o.subtotalMinor, 0),
            discountTotalMinor: active.reduce(
              (sum, o) => sum + o.discountAmountMinor,
              0,
            ),
            netMinor,
            orderCount,
            // Half-up to the whole pound, matching `average_ticket` in Rust.
            averageTicketMinor:
              orderCount === 0
                ? 0
                : Math.floor((netMinor * 2 + orderCount) / (orderCount * 2)),
          };
        },

        product_report: (args) => {
          requireAdmin(args.userId);
          const from = String(args.from ?? '');
          const to = String(args.to ?? '');
          const active = seed.orders.filter(
            (o) => !o.isVoided && o.businessDate >= from && o.businessDate <= to,
          );

          // Grouped by item and category, never by the snapshot NAME — a
          // renamed item must stay one line, which is the only reason
          // `order_items.item_id` exists (Principle IV).
          const products = new Map<
            string,
            {
              itemId: string;
              nameAtSale: string;
              categoryNameAtSale: string;
              qty: number;
              revenueMinor: number;
            }
          >();
          for (const order of active) {
            for (const line of order.lines) {
              const key = `${line.itemId} ${line.categoryNameAtSale}`;
              const current = products.get(key);
              const revenue = line.unitPriceAtSaleMinor * line.qty;
              if (current) {
                current.qty += line.qty;
                current.revenueMinor += revenue;
                // The most recent name wins, as `MAX(rowid)` does in SQLite.
                current.nameAtSale = line.nameAtSale;
              } else {
                products.set(key, {
                  itemId: line.itemId,
                  nameAtSale: line.nameAtSale,
                  categoryNameAtSale: line.categoryNameAtSale,
                  qty: line.qty,
                  revenueMinor: revenue,
                });
              }
            }
          }

          const hourly = new Map<number, { orderCount: number; revenueMinor: number }>();
          for (const order of active) {
            // The LOCAL hour of `created_at` (data-model decision 5) — the
            // timestamp is stored local precisely so this needs no conversion.
            const hour = Number(order.createdAt.slice(11, 13));
            const current = hourly.get(hour) ?? { orderCount: 0, revenueMinor: 0 };
            current.orderCount += 1;
            current.revenueMinor += order.totalMinor;
            hourly.set(hour, current);
          }

          return {
            from,
            to,
            products: [...products.values()].sort(
              (a, b) => b.qty - a.qty || a.nameAtSale.localeCompare(b.nameAtSale),
            ),
            hourly: [...hourly.entries()]
              .map(([hour, figures]) => ({ hour, ...figures }))
              .sort((a, b) => a.hour - b.hour),
          };
        },

        list_shifts: (args) => {
          requireAdmin(args.userId);
          const from = String(args.from ?? '');
          const to = String(args.to ?? '');
          return seed.shifts
            .filter((s) => s.openedAt.slice(0, 10) >= from && s.openedAt.slice(0, 10) <= to)
            .sort((a, b) => b.openedAt.localeCompare(a.openedAt))
            .map((shift) => {
              const active = seed.orders.filter(
                (o) => o.shiftId === shift.id && !o.isVoided,
              );
              const expected =
                shift.openingFloatMinor +
                active
                  .filter((o) => o.method === 'cash')
                  .reduce((sum, o) => sum + o.totalMinor, 0) -
                seed.payouts
                  .filter((p) => p.shiftId === shift.id)
                  .reduce((sum, p) => sum + p.amountMinor, 0);
              return {
                id: shift.id,
                openedAt: shift.openedAt,
                closedAt: shift.closedAt,
                openedBy: seed.users.find((u) => u.id === shift.openedByUserId)?.name ?? '',
                closedBy:
                  seed.users.find((u) => u.id === shift.closedByUserId)?.name ?? null,
                // Computed, never stored (Principle VI).
                varianceMinor:
                  shift.countedCashMinor === null
                    ? null
                    : shift.countedCashMinor - expected,
              };
            });
        },
      };

      const table: Record<string, (args: Record<string, unknown>) => unknown> = {};

      for (const [command, handler] of Object.entries(defaults)) {
        table[command] = handler;
      }

      for (const [command, result] of Object.entries(overrides)) {
        table[command] = () => {
          if (isThrow(result)) throw result.__throw;
          return result;
        };
      }

      // Exposed so a handler added later can reach the seed, and so a spec can
      // assert against exactly what was seeded rather than re-deriving it.
      (window as unknown as { __POS_SEED__: MockSeed }).__POS_SEED__ = seed;
      window.__POS_IPC__ = table;
    },
    { seed, overrides },
  );
}

/**
 * Build a `{ __throw }` override.
 *
 * `mockIpc(page, { sign_in: refuses({ kind: 'LockedOut', message: '…',
 * seconds_remaining: 60 }) })`
 */
export function refuses(error: MockPosError): { __throw: MockPosError } {
  return { __throw: error };
}
