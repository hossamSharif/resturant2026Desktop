import { categories, items } from '../fixtures/menu';
import type { CategoryRecord, ItemRecord, LicenceState, Settings } from './ipc';

/*
 * The dev-server IPC seed (FR-015, quickstart.md *Run*).
 *
 * `pnpm dev` is the primary loop and it has **no database** — quickstart.md
 * states this plainly: *"Vite on http://localhost:1420 — no database, IPC
 * mocked"*. Without a seed, every screen that renders from an `await invoke`
 * would show its zero state on the one command developers use most.
 *
 * So the retained fixtures (FR-015) back a handler table here, and `ipc.ts`
 * reaches for it ONLY when both of these are true:
 *
 *   - Tauri is absent  (`__TAURI_INTERNALS__` not on window), and
 *   - a spec has not installed its own `window.__POS_IPC__` table.
 *
 * **The Tauri check comes first and is not optional.** `import.meta.env.DEV` is
 * also true under `pnpm tauri dev`, so guarding on DEV alone would shadow the
 * real Rust backend with fixtures in the one mode where the database is the
 * whole point — and it would do so silently, which is the worst version of
 * that bug.
 *
 * This module is loaded by dynamic import behind the same guard, so it and the
 * fixtures it pulls in stay out of the production bundle.
 *
 * ---------------------------------------------------------------------------
 * Layering, so this does not quietly become a second backend
 * ---------------------------------------------------------------------------
 * Three tables now answer commands, in strict precedence:
 *
 *   1. `tests/e2e/helpers/mockIpc.ts` — per-spec, explicit, controls refusals.
 *   2. this file — dev server only, read-mostly, fixture-backed.
 *   3. the real Rust commands.
 *
 * Only (3) is authoritative. Nothing here implements business rules: there is
 * no discount resolution, no order numbering, no lockout. Commands that decide
 * something are deliberately absent, so a screen that needs one fails loudly on
 * the dev server rather than being developed against a fiction.
 */

type Handler = (args: Record<string, unknown>) => unknown;

/**
 * The licence the dev server starts on (004).
 *
 * **Edit this to reach a state without selling twenty times.** The three worth
 * knowing:
 *
 *   - the block:    `trialOrdersUsed: 20, ordersRemaining: 0`
 *   - the notice:   `trialOrdersUsed: 17, ordersRemaining: 3, shouldWarn: true`
 *   - near expiry:  `status: 'expiring', expiresOn: '<soon>', daysRemaining: 12`
 *
 * The request code is a fixed, obviously-fake number. A real one is derived
 * from a machine identity that does not exist on the dev server, and a
 * plausible-looking one here would eventually be read to a vendor down a phone.
 */
const DEV_LICENCE: LicenceState = {
  status: 'trial',
  trialOrdersUsed: 0,
  trialOrdersLimit: 20,
  ordersRemaining: 20,
  requestCode: '0000-1111-2222',
  expiresOn: null,
  daysRemaining: null,
  lockedSeconds: null,
  shouldWarn: false,
};



/**
 * In dev there is no data directory and no `convertFileSrc`, so an item's
 * "filename" is the bundled asset URL Vite produced. `resolveImage` in `ipc.ts`
 * passes a value like this through untouched.
 *
 * That is a deliberate small lie, confined to the dev seed and named here: in
 * the real application `items.image_filename` is a filename and nothing else
 * (Principle XII, SC-005).
 */
function seedItems(): ItemRecord[] {
  return items.map((item) => ({
    id: item.id,
    name: item.name,
    priceMinor: item.priceMinor,
    categoryId: item.categoryId,
    imageFilename: item.image ?? null,
    isAvailable: item.isAvailable,
    isActive: item.isActive,
  }));
}

function seedCategories(): CategoryRecord[] {
  return categories.map((category) => ({
    id: category.id,
    name: category.name,
    displayOrder: category.order,
    isActive: true,
  }));
}

/*
 * A dev administrator and a dev cashier.
 *
 * The dev server has no database, so sign-in needs someone to sign in as. Both
 * PINs are compared in plaintext HERE and nowhere else — there is no plaintext
 * PIN anywhere in the real system (SC-008), and this module never reaches the
 * production bundle.
 */
const DEV_USERS = [
  { id: 'dev-admin', name: 'حسن', role: 'admin' as const, isActive: true, pin: '4271' },
  { id: 'dev-cashier', name: 'فاطمة', role: 'cashier' as const, isActive: true, pin: '1122' },
];

export function createDevIpc(): Record<string, Handler> {
  const settings: Settings = {
    restaurant_name: 'مطعم النيل',
    logo_filename: null,
    discount_threshold_minor: '500',
    paper_dot_width: '576',
    printer_connection: 'network',
    printer_address: '192.168.1.50:9100',
    backup_path: null,
    backup_nightly_time: '23:30',
    first_run_complete: '1',
  };

  return {
    run_migrations: () => ({ applied: [], currentVersion: 1 }),

    get_first_run_state: () => ({
      complete: settings.first_run_complete === '1',
      restaurantName: settings.restaurant_name ?? null,
    }),

    complete_first_run: (args) => {
      settings.restaurant_name = String(args.restaurantName ?? '');
      settings.first_run_complete = '1';
      return {
        id: 'dev-admin',
        name: String(args.adminName ?? ''),
        role: 'admin',
        isActive: true,
      };
    },

    get_settings: () => ({ ...settings }),

    set_setting: (args) => {
      settings[String(args.key ?? '')] = (args.value as string | null) ?? null;
      return undefined;
    },

    // Skipped rather than Taken: there is nothing to back up, and pretending
    // otherwise would make the banner untestable on the dev server.
    run_backup: () => ({ outcome: 'Skipped', reason: 'لا توجد قاعدة بيانات في وضع التطوير.' }),
    list_backups: () => [],
    get_data_directory: () => 'C:\\ProgramData\\com.resturant2026.till',

    list_categories: (args) =>
      seedCategories().filter((c) => args.includeInactive || c.isActive),

    // `isAvailable: false` items are still returned — FR-022 wants them dimmed
    // and untappable, not hidden. Only `isActive` filters.
    list_items: (args) => seedItems().filter((i) => args.includeInactive || i.isActive),

    list_active_users: () =>
      DEV_USERS.filter((u) => u.isActive).map(({ id, name, role }) => ({ id, name, role })),

    list_users: () => DEV_USERS.map(({ id, name, role, isActive }) => ({ id, name, role, isActive })),

    sign_in: (args) => {
      const user = DEV_USERS.find((u) => u.id === args.userId);
      if (!user || user.pin !== String(args.pin)) {
        throw {
          kind: 'Unauthorized',
          message: 'الرقم السري غير صحيح، أو لا تملك صلاحية هذه العملية. راجع المدير.',
        };
      }
      return { userId: user.id, name: user.name, role: user.role };
    },

    authorize_admin: (args) => {
      const user = DEV_USERS.find((u) => u.id === args.adminUserId);
      if (!user || user.role !== 'admin' || user.pin !== String(args.pin)) {
        throw {
          kind: 'Unauthorized',
          message: 'الرقم السري غير صحيح، أو لا تملك صلاحية هذه العملية. راجع المدير.',
        };
      }
      return { userId: user.id };
    },

    list_bank_accounts: () => [],

    /*
     * Story 4 — enough to reach the till, and no more.
     *
     * An open shift is seeded because FR-040 makes the till unavailable
     * without one, and a dev server that opened on the shift-open screen
     * would put a step in front of the loop developers run most.
     *
     * `open_shift`, `record_payout` and `close_shift` are deliberately
     * ABSENT: each of them decides something — the one-open-shift rule, the
     * required reason, the expected-cash formula — and per this module's
     * layering note, commands that decide are not implemented here. A screen
     * that needs one fails loudly on the dev server rather than being
     * developed against a fiction. The layer 1 mock and Rust both have them.
     */
    get_open_shift: () => ({
      id: 'dev-shift',
      openingFloatMinor: 2_000,
      openedByUserId: 'dev-cashier',
      openedAt: '2026-08-16T08:00:00',
      countedCashMinor: null,
      closedByUserId: null,
      closedAt: null,
    }),

    /*
     * Story 8 — enough to render every licence surface, and no more.
     *
     * `activate_licence` is deliberately ABSENT, for the same reason
     * `open_shift` is: it decides something. Verifying a code needs the vendor
     * key, and a dev stub that accepted any twelve digits would let the
     * activation screen be developed against a fiction — the one screen where
     * "it worked on my machine" is least acceptable. Drive it from the layer 1
     * mock, which controls refusals explicitly, or from a real build.
     */
    get_licence_state: () => DEV_LICENCE,
    mark_licence_warned: () => undefined,
  };
}
