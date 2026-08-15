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
}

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
