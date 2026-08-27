/*
 * ===========================================================================
 * THE IPC BOUNDARY — the only module permitted to import `@tauri-apps/api`
 * ===========================================================================
 *
 * Held by an ESLint `no-restricted-imports` rule (eslint.config.js, layer 4),
 * beside the two `token-system` rules. A second importer is not a shortcut; it
 * is a second, undocumented contract, and it is how the mocked test suite and
 * the real application start disagreeing about what exists.
 *
 * Three things live here and nowhere else:
 *
 *   1. The `invoke` call itself.
 *   2. One typed function per command in `contracts/commands.md`.
 *   3. Every DTO those functions send and receive.
 *
 * Six rules from `contracts/commands.md` bind everything below:
 *
 *   - **Domain-level only.** Commands are named for what the business does.
 *     **No command takes an SQL string.** There is no `execute`, no `query`,
 *     no escape hatch. Adding one is a Principle I violation, not a shortcut.
 *   - **One transaction per command**, opened and closed inside it. The
 *     frontend never holds a transaction across an `invoke`.
 *   - **Money crosses as integer minor units**, and one minor unit is one
 *     whole pound (FR-093a). Formatting happens only in `<Amount>`.
 *   - **Errors are a typed shape**, `{ kind, message }`. Branch on `kind`;
 *     display `message`, which is Arabic and already says what to do.
 *   - **Every mutating command takes the acting `userId`** (FR-037, SC-010).
 *     Where authorization is required, the authorizer is a separate argument,
 *     so the two are never conflated.
 *   - This module is that whole surface. If a capability is not a function
 *     here, the frontend cannot reach it.
 *
 * ---------------------------------------------------------------------------
 * Naming: snake_case on the wire, camelCase in TypeScript
 * ---------------------------------------------------------------------------
 * Command names are the Rust function names verbatim. Argument keys and DTO
 * fields are camelCase — Tauri v2 converts command arguments, and every DTO
 * struct on the Rust side carries `#[serde(rename_all = "camelCase")]`. One
 * convention per language, converted at exactly one boundary: this one.
 */

import { convertFileSrc, invoke as tauriInvoke } from '@tauri-apps/api/core';

/* ===========================================================================
 * The mock seam (plan.md Deviation 2, research.md §4)
 * ======================================================================== */

/**
 * A handler table layer 1 installs via `page.addInitScript`.
 *
 * Layer 1 runs against `pnpm dev` in a plain browser, where there is no Tauri
 * runtime at all — `invoke` would not merely return the wrong thing, it would
 * throw. So the seam is a *preference*, checked per call: if a table is
 * present and knows the command, it answers; otherwise the real `invoke` does.
 *
 * Checked per call rather than captured once at module load, because
 * `addInitScript` and module evaluation order are not something a test should
 * have to reason about.
 *
 * A handler may throw a `PosError` to exercise a refusal path — which is how
 * the lockout, the discount threshold, and the double void get their layer 1
 * coverage without a database.
 */
type IpcHandler = (args: Record<string, unknown>) => unknown | Promise<unknown>;

declare global {
  interface Window {
    __POS_IPC__?: Record<string, IpcHandler>;
  }
}

/** True when the application is running inside Tauri rather than a browser. */
const inTauri = () =>
  typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

/**
 * The dev-server seed, loaded lazily and only when it is actually reachable —
 * so `src/fixtures/` and this table stay out of the production bundle.
 */
let devTable: Record<string, IpcHandler> | null = null;
async function devHandlers(): Promise<Record<string, IpcHandler>> {
  if (!devTable) {
    const { createDevIpc } = await import('./devIpc');
    devTable = createDevIpc();
  }
  return devTable;
}

/**
 * Resolve a command against, in strict precedence:
 *
 *   1. a spec's `window.__POS_IPC__` table (layer 1),
 *   2. the fixture-backed dev seed — **browser only, dev build only**,
 *   3. the real Rust command.
 *
 * The `inTauri()` guard on (2) is load-bearing: `import.meta.env.DEV` is also
 * true under `pnpm tauri dev`, so testing DEV alone would shadow the real
 * backend with fixtures in the one mode where the database is the whole point.
 */
async function call<T>(
  command: string,
  args: Record<string, unknown> = {},
): Promise<T> {
  const table = typeof window === 'undefined' ? undefined : window.__POS_IPC__;
  const handler = table?.[command];
  if (handler) return (await handler(args)) as T;

  if (import.meta.env.DEV && !inTauri()) {
    const seeded = (await devHandlers())[command];
    if (seeded) return (await seeded(args)) as T;
  }

  return tauriInvoke<T>(command, args);
}

/**
 * Turn an `items.image_filename` into something an `<img src>` can load.
 *
 * In the real application the stored value is a **filename** and nothing else
 * (Principle XII, SC-005); it resolves against `<data dir>/images/`, and Tauri's
 * `convertFileSrc` turns that into a URL the webview is allowed to fetch.
 *
 * On the dev server and under a spec's mock there is no data directory, and the
 * seeded value is already a bundled asset URL — so anything that is plainly a
 * URL or a path is passed through untouched. That check is the one place the
 * two worlds meet, and it is here rather than in a component so that no screen
 * has to know which world it is in.
 */
export function resolveImage(
  filename: string | null,
  dataDir: string,
): string | undefined {
  if (!filename) return undefined;
  if (/^(https?:|data:|blob:|\/)/.test(filename)) return filename;
  if (!inTauri()) return undefined;
  return convertFileSrc(`${dataDir}/images/${filename}`);
}

/* ===========================================================================
 * Errors
 * ======================================================================== */

/**
 * The nine kinds from 002 contracts/commands.md, plus `LicenceRequired` from
 * 004. Branch on this, never on prose.
 */
export type PosErrorKind =
  | 'NotFound'
  | 'Conflict'
  | 'Unauthorized'
  | 'LockedOut'
  | 'Validation'
  | 'IntegrityFailure'
  | 'PrinterUnreachable'
  | 'BackupUnavailable'
  | 'LicenceRequired'
  | 'Internal';

/**
 * `message` is Arabic and displayable. It already states what went wrong AND
 * what to do (FR-098) — a screen should show it rather than compose its own,
 * or the two will drift and only one of them will have been reviewed.
 */
export interface PosError {
  kind: PosErrorKind;
  message: string;
  /** `LockedOut` only. Seconds until the PIN may be tried again (FR-031). */
  seconds_remaining?: number;
  /** `IntegrityFailure` only. The orders with no payment (FR-045). */
  order_numbers?: number[];
}

/**
 * A rejected `invoke` arrives as an unknown value. This is the only sanctioned
 * way to decide what it is.
 */
export function isPosError(value: unknown): value is PosError {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as PosError).kind === 'string' &&
    typeof (value as PosError).message === 'string'
  );
}

/* ===========================================================================
 * Story 1 — persistence, settings, backup
 * ======================================================================== */

/** `applied` is empty on a second call. That emptiness is what SC-002 asserts. */
export interface MigrationReport {
  applied: number[];
  currentVersion: number;
}

export interface FirstRunState {
  complete: boolean;
  restaurantName: string | null;
}

/**
 * `run_backup` never rejects on an unwritable destination (FR-013). A missing
 * USB stick surfaces as `Unavailable` and the application carries on — it is
 * a dismissible warning, not a failure, and it must not be able to block the
 * launch sequence at step 2.
 */
export type BackupOutcome =
  | { outcome: 'Taken'; path: string }
  | { outcome: 'Skipped'; reason: string }
  | { outcome: 'Unavailable'; reason: string };

export interface BackupFile {
  /** `YYYY-MM-DD`, parsed from the filename. The filesystem is the record. */
  date: string;
  path: string;
  bytes: number;
}

/**
 * The whole settings map. Key-value: a new capability adds a key, never a
 * table. A `null` value is an unset setting, not a missing one.
 */
export type Settings = Record<string, string | null>;

/* ===========================================================================
 * Story 2 — menu and money destinations
 * ======================================================================== */

/**
 * A stored category row.
 *
 * Named `CategoryRecord` rather than the contract's `Category` because
 * `src/fixtures/types.ts` already exports a `Category` that is the *render*
 * shape. They are close but not the same, and two different things sharing one
 * name in the same import graph is how the wrong one gets used.
 */
export interface CategoryRecord {
  id: string;
  name: string;
  displayOrder: number;
  isActive: boolean;
}

/** `id: null` inserts; an id updates. There is no `delete_category` (FR-025). */
export interface CategoryInput {
  id: string | null;
  name: string;
  displayOrder: number;
}

/**
 * A stored item row. `imageFilename` is a **filename**, never bytes and never
 * a URL (Principle XII, SC-005) — it resolves against the data directory.
 * Contrast `Item` in `src/fixtures/types.ts`, which carries a resolved URL.
 */
export interface ItemRecord {
  id: string;
  name: string;
  /** Integer minor units. One minor unit is one whole pound (FR-093a). */
  priceMinor: number;
  categoryId: string;
  imageFilename: string | null;
  isAvailable: boolean;
  isActive: boolean;
}

export interface ItemInput {
  id: string | null;
  name: string;
  priceMinor: number;
  categoryId: string;
  imageFilename: string | null;
}

/** The logo goes through the same path and the same 400×400 rule as an item. */
export type ImagePurpose = 'Item' | 'Logo';

export interface BankAccount {
  id: string;
  displayName: string;
  accountIdentifier: string;
  isActive: boolean;
}

export interface BankAccountInput {
  id: string | null;
  displayName: string;
  accountIdentifier: string;
}

/* ===========================================================================
 * Story 3 — people and access
 * ======================================================================== */

/**
 * What the sign-in tiles render from.
 *
 * **No hash and no lockout state.** FR-030 fixes the order — pick your name,
 * *then* enter your PIN — and a PIN is never used to search for or select a
 * user (FR-030a). Shipping the lockout state here would also tell an attacker
 * at an unattended till which account is worth continuing on.
 */
export interface UserTile {
  id: string;
  name: string;
  role: UserRole;
}

export type UserRole = 'admin' | 'cashier';

export interface UserRecord {
  id: string;
  name: string;
  role: UserRole;
  isActive: boolean;
}

/** `pin` is present only on insert. `reset_pin` is the separate path (FR-027). */
export interface UserInput {
  id: string | null;
  name: string;
  role: UserRole;
  pin: string | null;
}

export interface Session {
  userId: string;
  name: string;
  role: UserRole;
}

/** Returned by `authorize_admin`, recorded under FR-052. */
export interface AuthorizedBy {
  userId: string;
}

/* ===========================================================================
 * Story 4 — shifts and the cash drawer
 * ======================================================================== */

export interface Shift {
  id: string;
  openingFloatMinor: number;
  openedByUserId: string;
  openedAt: string;
  countedCashMinor: number | null;
  closedByUserId: string | null;
  closedAt: string | null;
}

export interface BankByAccount {
  accountId: string;
  displayName: string;
  amountMinor: number;
}

/**
 * `expectedMinor` is computed inside the command from `v_active_orders`, never
 * read from a stored column — Principle VI defines it as a formula, and a
 * stored copy is a figure that can disagree with its inputs.
 *
 * `bankByAccount` is reported *alongside* the drawer figures and is never
 * summed into them (FR-046, FR-047, SC-012).
 */
export interface ShiftClosure {
  expectedMinor: number;
  countedMinor: number;
  varianceMinor: number;
  bankByAccount: BankByAccount[];
  voidCount: number;
}

export interface Payout {
  id: string;
  shiftId: string;
  amountMinor: number;
  reason: string;
  userId: string;
  createdAt: string;
}

/* ===========================================================================
 * Story 5 — selling
 * ======================================================================== */

/**
 * The caller supplies the snapshots rather than the command reading them from
 * `items`, so **the price cannot shift between building the order and settling
 * it** (Principle IV, FR-060). The receipt reflects exactly what was on screen
 * when the cashier tapped.
 */
export interface OrderLineInput {
  itemId: string;
  nameAtSale: string;
  unitPriceAtSaleMinor: number;
  categoryNameAtSale: string;
  qty: number;
}

/**
 * `value` is percent points or minor units, per `kind`. The threshold is
 * **re-checked in Rust** (FR-051, SC-016); sending `authorizedByUserId` is
 * what makes an over-threshold discount possible, not what makes it trusted.
 */
export interface DiscountInput {
  kind: 'percent' | 'amount';
  value: number;
  authorizedByUserId: string | null;
}

export interface PaymentInput {
  method: PaymentMethod;
  bankAccountId: string | null;
  referenceNo: string | null;
  /** Cash only. What the cashier keyed; change due is derived for display. */
  receivedMinor: number | null;
}

export type PaymentMethod = 'cash' | 'bank';

/** The entire sale, as one call and one transaction (FR-058). */
export interface OrderCommit {
  shiftId: string;
  lines: OrderLineInput[];
  discount: DiscountInput | null;
  payment: PaymentInput;
}

export interface CommittedOrder {
  orderId: string;
  orderNumber: number;
  businessDate: string;
  totalMinor: number;
}

/** `isVoided` comes from a join to `voids` — FR-063 shows them, never hides them. */
export interface OrderSummary {
  orderId: string;
  orderNumber: number;
  totalMinor: number;
  method: PaymentMethod;
  isVoided: boolean;
}

export interface OrderDetailLine {
  nameAtSale: string;
  unitPriceAtSaleMinor: number;
  categoryNameAtSale: string;
  qty: number;
  lineTotalMinor: number;
}

/**
 * Built entirely from the snapshot columns, **never joined to `items`** for a
 * name or a price (Principle IV). That is what makes SC-015 and SC-022 true.
 */
export interface OrderDetail {
  orderId: string;
  orderNumber: number;
  businessDate: string;
  createdAt: string;
  lines: OrderDetailLine[];
  subtotalMinor: number;
  discountType: 'percent' | 'amount' | null;
  discountValue: number | null;
  discountAmountMinor: number;
  totalMinor: number;
  method: PaymentMethod;
  bankAccountName: string | null;
  referenceNo: string | null;
  receivedMinor: number | null;
  isVoided: boolean;
}

export interface VoidRecord {
  id: string;
  orderId: string;
  reason: string;
  voidedByUserId: string;
  voidedAt: string;
}

/* ===========================================================================
 * Story 6 — printing
 * ======================================================================== */

export type JobKind = 'receipt' | 'kitchen' | 'shift_report';

export type JobState = 'queued' | 'sent' | 'failed' | 'discarded';

export interface PrintJob {
  id: string;
  kind: JobKind;
  orderId: string | null;
  shiftId: string | null;
  state: JobState;
  attempts: number;
  lastError: string | null;
  createdAt: string;
}

/**
 * The packed one-bit raster. **TypeScript makes these pixels** — FR-067 makes
 * one renderer the source of both preview and print and FR-069 puts Arabic
 * shaping in it, so the canvas lives where the text engine is.
 *
 * Bit order: MSB first, 8 horizontal pixels per byte, `ceil(width / 8)` bytes
 * per row, 1 = black. Rust validates
 * `bytes.length === ceil(widthDots / 8) * heightDots` and refuses a mismatch —
 * a wrong length here prints garbage metres of paper.
 */
export interface PrintRaster {
  bytes: Uint8Array;
  widthDots: number;
  heightDots: number;
}

/* ===========================================================================
 * Story 7 — reports
 * ======================================================================== */

export interface DiscountLine {
  orderNumber: number;
  amountMinor: number;
  authorizedBy: string | null;
}

export interface VoidLine {
  orderNumber: number;
  reason: string;
  voidedBy: string;
}

/**
 * `gross`, `discountTotal`, and `net` are three distinct figures on every
 * report, never two of three (FR-087). Cash and each bank account stay
 * separately identifiable and are never summed into a lone revenue number
 * without both components shown (FR-047, FR-088, SC-012).
 */
export interface ShiftReport {
  openedAt: string;
  closedAt: string | null;
  openedBy: string;
  closedBy: string | null;
  openingFloatMinor: number;
  cashSalesMinor: number;
  payoutsMinor: number;
  expectedCashMinor: number;
  countedCashMinor: number | null;
  varianceMinor: number | null;
  bankByAccount: BankByAccount[];
  grossMinor: number;
  discountTotalMinor: number;
  netMinor: number;
  discounts: DiscountLine[];
  voidCount: number;
  voids: VoidLine[];
}

export interface DailySalesReport {
  from: string;
  to: string;
  cashMinor: number;
  bankByAccount: BankByAccount[];
  grossMinor: number;
  discountTotalMinor: number;
  netMinor: number;
  orderCount: number;
  averageTicketMinor: number;
}

export interface ProductLine {
  itemId: string;
  nameAtSale: string;
  categoryNameAtSale: string;
  qty: number;
  revenueMinor: number;
}

/** `hour` is the **local** hour of `orders.created_at` (data-model decision 5). */
export interface HourlyLine {
  hour: number;
  orderCount: number;
  revenueMinor: number;
}

export interface ProductReport {
  from: string;
  to: string;
  products: ProductLine[];
  hourly: HourlyLine[];
}

export interface ShiftSummary {
  id: string;
  openedAt: string;
  closedAt: string | null;
  openedBy: string;
  closedBy: string | null;
  varianceMinor: number | null;
}

/* ===========================================================================
 * Commands
 * ---------------------------------------------------------------------------
 * One function per row in contracts/commands.md, added story by story. An
 * empty section below is a story not yet built, not a capability that was
 * forgotten.
 * ======================================================================== */

/* --- Story 1: persistence, settings, backup (T054) ----------------------- */

/**
 * Step 1 of the startup sequence, and it runs before anything else touches the
 * database. Idempotent: a second call returns an empty `applied`.
 */
export const runMigrations = () => call<MigrationReport>('run_migrations');

export const getFirstRunState = () =>
  call<FirstRunState>('get_first_run_state');

/**
 * Writes the restaurant name, the first administrator, and the completion flag
 * **in one transaction** (FR-004, FR-006). There is no seeded account and no
 * default PIN anywhere — this is the only path that creates the first one
 * (FR-005).
 */
export const completeFirstRun = (
  restaurantName: string,
  adminName: string,
  pin: string,
) =>
  call<UserRecord>('complete_first_run', { restaurantName, adminName, pin });

export const getSettings = () => call<Settings>('get_settings');

export const setSetting = (key: string, value: string | null, userId: string) =>
  call<void>('set_setting', { key, value, userId });

/**
 * Step 2 of the startup sequence. **Resolves even when the destination is
 * unwritable** — that case is `{ outcome: 'Unavailable' }`, not a rejection, so
 * it cannot block step 3 (FR-013).
 *
 * `force: false` is the day-boundary check; `force: true` is the
 * administrator's manual button.
 */
export const runBackup = (force: boolean) =>
  call<BackupOutcome>('run_backup', { force });

export const listBackups = () => call<BackupFile[]>('list_backups');

/**
 * The application data directory, for the settings screen.
 *
 * Step 2 of the restore procedure asks the operator to locate it
 * (quickstart.md, FR-012). Added to `contracts/commands.md` during Story 1 and
 * recorded there — the surface is 38 commands, not 37.
 */
export const getDataDirectory = () => call<string>('get_data_directory');

/**
 * The till's menu reads (FR-014). Filed under Story 2 in the contract but
 * implemented in Story 1, because the till has to render stored records rather
 * than fixtures.
 *
 * `includeInactive: false` still returns items with `isAvailable: false` —
 * FR-022 wants those dimmed and untappable, not hidden.
 */
export const listCategories = (includeInactive: boolean) =>
  call<CategoryRecord[]>('list_categories', { includeInactive });

export const listItems = (includeInactive: boolean) =>
  call<ItemRecord[]>('list_items', { includeInactive });

/* --- Story 2: menu and money destinations (T083) ------------------------- */

export const saveCategory = (category: CategoryInput, userId: string) =>
  call<CategoryRecord>('save_category', { category, userId });

/** FR-017. The whole order is rewritten in one transaction — all or nothing. */
export const reorderCategories = (orderedIds: string[], userId: string) =>
  call<void>('reorder_categories', { orderedIds, userId });

export const setCategoryActive = (id: string, active: boolean, userId: string) =>
  call<CategoryRecord>('set_category_active', { id, active, userId });

export const saveItem = (item: ItemInput, userId: string) =>
  call<ItemRecord>('save_item', { item, userId });

export const setItemActive = (id: string, active: boolean, userId: string) =>
  call<ItemRecord>('set_item_active', { id, active, userId });

/** FR-022 — sold out today. Not administrator-only: a cashier marks this. */
export const setItemAvailable = (id: string, available: boolean, userId: string) =>
  call<ItemRecord>('set_item_available', { id, available, userId });

/**
 * Resizes to at most 400×400, encodes WebP, writes to the data directory, and
 * returns **the filename only** (Principle XII, SC-005). Rejects oversized and
 * unsupported input rather than storing it raw.
 */
export const storeImage = (
  bytes: Uint8Array,
  purpose: ImagePurpose,
  userId: string,
) => call<string>('store_image', { bytes: Array.from(bytes), purpose, userId });

export const listBankAccounts = (includeInactive: boolean) =>
  call<BankAccount[]>('list_bank_accounts', { includeInactive });

export const saveBankAccount = (account: BankAccountInput, userId: string) =>
  call<BankAccount>('save_bank_account', { account, userId });

export const setBankAccountActive = (id: string, active: boolean, userId: string) =>
  call<BankAccount>('set_bank_account_active', { id, active, userId });

/* --- Story 3: people and access (T110) ----------------------------------- */

/**
 * The sign-in tiles. **Carries no hash and no lockout state** — FR-030 fixes
 * the order (pick your name, *then* enter your PIN), and shipping the lockout
 * would tell an attacker which account is worth continuing on.
 */
export const listActiveUsers = () => call<UserTile[]>('list_active_users');

export const listUsers = (includeInactive: boolean) =>
  call<UserRecord[]>('list_users', { includeInactive });

/** Refuses to demote the last active administrator (FR-036). */
export const saveUser = (user: UserInput, userId: string) =>
  call<UserRecord>('save_user', { user, userId });

export const resetPin = (targetUserId: string, newPin: string, userId: string) =>
  call<void>('reset_pin', { targetUserId, newPin, userId });

/** Refuses to deactivate the last active administrator (FR-036). */
export const setUserActive = (id: string, active: boolean, userId: string) =>
  call<UserRecord>('set_user_active', { id, active, userId });

/**
 * Rejects with `Unauthorized` on a wrong PIN and `LockedOut` once five
 * consecutive failures have accrued (FR-031). The counter is **persisted**, so
 * restarting the application does not clear a lockout, and it is **per user**,
 * so another cashier signs in immediately during the 60 seconds.
 */
export const signIn = (userId: string, pin: string) =>
  call<Session>('sign_in', { userId, pin });

/**
 * The single primitive behind FR-051 (over-threshold discount) and FR-064
 * (void), subject to the same lockout as `sign_in`.
 *
 * **This has exactly one frontend caller**: `AdminAuthPrompt`. Two call sites
 * for one primitive is how the discount flow and the void flow drift apart,
 * and FR-030 fixes the prompt's shape for both.
 */
export const authorizeAdmin = (adminUserId: string, pin: string) =>
  call<AuthorizedBy>('authorize_admin', { adminUserId, pin });

/* --- Story 4: shifts and the cash drawer (T133) -------------------------- */

/**
 * Step 6 of the startup sequence. `null` means **the till is unavailable** and
 * the only action on offer is to open a shift (FR-040) — not an error state
 * and not an empty till, but a different screen.
 */
export const getOpenShift = () => call<Shift | null>('get_open_shift');

/**
 * Rejects with `Conflict` when a shift is already open (FR-039).
 *
 * The refusal comes from the `one_open_shift` partial unique index rather than
 * from a prior read, so there is no window between checking and inserting
 * (data-model.md decision 4). A screen that saw `getOpenShift() === null` a
 * moment ago and still gets `Conflict` is seeing that guarantee work, not a bug.
 */
export const openShift = (openingFloatMinor: number, userId: string) =>
  call<Shift>('open_shift', { openingFloatMinor, userId });

/** FR-042. Both the amount and the reason are required, and Rust refuses either. */
export const recordPayout = (
  shiftId: string,
  amountMinor: number,
  reason: string,
  userId: string,
) => call<Payout>('record_payout', { shiftId, amountMinor, reason, userId });

/**
 * FR-044, FR-045, and the second of FR-009a's three backup opportunities —
 * `close_shift` triggers `run_backup(false)` after its transaction commits.
 *
 * `expectedMinor` in the returned closure is **computed in Rust** from
 * `v_active_orders`, not sent from here: `src/lib/shiftMath.ts` exists so the
 * screen can show the variance updating as the cashier keys, and what comes
 * back from this call is the figure of record (Principle VI).
 *
 * Rejects with `IntegrityFailure { order_numbers }` when any order on the
 * shift has no payment (FR-045). That is a corruption guard, not a workflow —
 * no path in the application can produce it.
 */
export const closeShift = (
  shiftId: string,
  countedCashMinor: number,
  userId: string,
) => call<ShiftClosure>('close_shift', { shiftId, countedCashMinor, userId });

/* --- Story 5: selling (T162) --------------------------------------------- */

/**
 * The entire sale, as one call and one transaction (FR-058).
 *
 * **Printing is not part of this.** This resolves, and only then does the
 * caller enqueue and send a print job (FR-075, Principle IX). A printer that
 * is unreachable cannot affect a sale that has already been committed by a
 * different command.
 *
 * Three refusals a screen must be ready for, all of them re-decided in Rust
 * rather than trusted from here:
 *
 *   `Unauthorized` — the discount is over threshold and either carries no
 *                    authorizer or names one who is not an active
 *                    administrator (FR-051, SC-016). **The threshold check
 *                    here in the frontend decides whether to SHOW the prompt;
 *                    it is not the control** — a check on the side being
 *                    authorized is not a control.
 *   `Validation`   — a discount past zero (FR-053), a cash payment below the
 *                    total (FR-057), or a bank payment missing its account or
 *                    reference (FR-054).
 *   `Conflict`     — the shift is not open (FR-041).
 *
 * On any failure **no partial order exists and no order number was consumed**
 * (SC-018): the number is assigned inside the transaction and nothing reserves
 * it outside.
 */
export const commitOrder = (order: OrderCommit, userId: string) =>
  call<CommittedOrder>('commit_order', { order, userId });

/**
 * The current shift's orders, newest first (FR-063).
 *
 * Voided orders are **included and marked**, never hidden — this is one of
 * only two readers of `orders` rather than `v_active_orders`, and that is the
 * reason. A screen that filters `isVoided` here would undo the whole point.
 */
export const listShiftOrders = (shiftId: string) =>
  call<OrderSummary[]>('list_shift_orders', { shiftId });

/**
 * One order, built entirely from its snapshot columns (FR-061, FR-078).
 *
 * Never joined to `items` for a name or a price, which is what makes a reprint
 * a year later byte-identical to the original (Principle IV, SC-015, SC-022).
 */
export const getOrder = (orderId: string) =>
  call<OrderDetail>('get_order', { orderId });

/**
 * FR-064, FR-065, FR-066.
 *
 * Inserts a row into `voids` and touches nothing else — the order, its lines
 * and its payment are never modified (Principle III). A second void rejects
 * with `Conflict` from `UNIQUE(order_id)`, and the original stands.
 *
 * `authorizedByUserId` comes from `AdminAuthPrompt`; `userId` is the cashier
 * performing the void. They are separate arguments so the two are never
 * conflated (contracts/commands.md rule 5), and Rust verifies the authorizer
 * is an active administrator regardless of what was sent.
 */
export const voidOrder = (
  orderId: string,
  reason: string,
  authorizedByUserId: string,
  userId: string,
) => call<VoidRecord>('void_order', { orderId, reason, authorizedByUserId, userId });

/* --- Story 6: printing (T194) -------------------------------------------- */

/**
 * Put a document in the queue (FR-075, FR-077).
 *
 * **Called only after `commit_order` has returned.** Printing is decoupled
 * from and after the sale (Principle IX); a job enqueued as part of settling
 * would put a printer in the transaction's path.
 *
 * The queue is a table, so a job survives a restart — `enqueue` then `send` is
 * two calls rather than one precisely so the record exists before anything is
 * attempted.
 */
export const enqueuePrintJob = (
  kind: JobKind,
  orderId: string | null,
  shiftId: string | null,
) => call<PrintJob>('enqueue_print_job', { kind, orderId, shiftId });

/**
 * Encode and transmit (FR-068, FR-070, FR-074).
 *
 * **TypeScript made these pixels** — `src/lib/receipt/` renders, thresholds,
 * and packs — and Rust prepends `GS v 0` and sends. Rust validates
 * `bytes.length === ceil(widthDots / 8) * heightDots` and rejects a mismatch
 * with `Validation`, because a wrong length prints garbage metres of paper.
 *
 * `kickDrawer` is set for a **cash payment only** (FR-074).
 *
 * Rejects with `PrinterUnreachable` when the transport fails. That sets the
 * job to `failed` and **changes nothing else** (FR-076): the sale was
 * committed by a different command that has already returned, so the caller
 * shows a retry banner and the till stays fully usable (SC-021).
 *
 * `bytes` is sent as a plain array — a `Uint8Array` does not survive Tauri's
 * JSON boundary, and Rust deserialises `Vec<u8>` from the array.
 */
export const sendPrintJob = (
  jobId: string,
  raster: PrintRaster,
  kickDrawer: boolean,
) =>
  call<PrintJob>('send_print_job', {
    jobId,
    raster: {
      bytes: Array.from(raster.bytes),
      widthDots: raster.widthDots,
      heightDots: raster.heightDots,
    },
    kickDrawer,
  });

/** FR-077. An empty `states` returns every job. */
export const listPrintJobs = (states: JobState[]) =>
  call<PrintJob[]>('list_print_jobs', { states });

/**
 * FR-077 — `تجاهل` on the retry banner.
 *
 * **Dismissing the banner is not this.** Dismissing hides a notice; this is
 * the separate, deliberate act of saying the document will not be printed. It
 * is still not a delete: the row moves to `discarded` and stays.
 */
export const discardPrintJob = (jobId: string) =>
  call<PrintJob>('discard_print_job', { jobId });

/**
 * FR-070 — the settings screen's `اطبع صفحة تجربة`.
 *
 * The only way to know the printer works without selling something, and it
 * goes through the configured transport rather than a simplified path.
 */
export const testPrinter = () => call<void>('test_printer');

/* --- Story 7: reports (T214) --------------------------------------------- */

/*
 * All four are READ-ONLY (FR-089). None writes a row, none is permitted to,
 * and `cargo test` asserts it against row counts rather than against
 * inspection. A screen may call any of them as often as it likes.
 *
 * All four read `v_active_orders`, so a voided order contributes zero to every
 * figure without any caller remembering to filter (FR-086, SC-024). The one
 * exception is `ShiftReport.voidCount` and `voids`, which read `voids`
 * directly — FR-086 requires the count to still be reported.
 *
 * **Scope is enforced in Rust, not here** (FR-090a, SC-009a). The interface
 * offers a cashier no shift picker and no date selection, but the absence of a
 * picker is not a control and the IPC surface is an alternative route.
 */

/**
 * FR-081. A cashier may read **their own open shift, or the shift they just
 * closed**, and nothing else; anything further rejects with `Unauthorized`.
 * An administrator may read any.
 *
 * `countedCashMinor` and `varianceMinor` are `null` on an open shift: nothing
 * has been counted, and a zero variance against an uncounted drawer would read
 * as a till that balances.
 */
export const shiftReport = (shiftId: string, userId: string) =>
  call<ShiftReport>('shift_report', { shiftId, userId });

/**
 * FR-083, FR-085. **Administrator only** — a cashier gets `Unauthorized`.
 *
 * `from` and `to` are inclusive `YYYY-MM-DD` business dates. An empty period
 * returns zeroed figures and empty vectors rather than an error (FR-091): the
 * zero state is a designed screen, not a failure.
 */
export const dailySalesReport = (from: string, to: string, userId: string) =>
  call<DailySalesReport>('daily_sales_report', { from, to, userId });

/** FR-084, FR-085. Administrator only. Its quantities are not money. */
export const productReport = (from: string, to: string, userId: string) =>
  call<ProductReport>('product_report', { from, to, userId });

/**
 * FR-085, FR-090a. Administrator only — this is the shift picker, and a
 * cashier is offered none.
 */
export const listShifts = (from: string, to: string, userId: string) =>
  call<ShiftSummary[]>('list_shifts', { from, to, userId });

/* ===========================================================================
 * Story 8 — the commercial gate (004)
 * ======================================================================== */

/**
 * FR-006 … FR-032. Everything the interface needs to decide what to show.
 *
 * **`status` arrives decided.** Do not recompute entitlement here from
 * `ordersRemaining` and `expiresOn` — the authority is the guard on the commit
 * path in Rust, and a second opinion in the frontend is a second opinion that
 * can disagree with it.
 */
export type LicenceStatus = 'trial' | 'active' | 'expiring' | 'expired';

export interface LicenceState {
  status: LicenceStatus;
  trialOrdersUsed: number;
  trialOrdersLimit: number;
  ordersRemaining: number;
  /** Twelve digits as `1234-5678-9012`. Render inside `<Ltr>`. */
  requestCode: string;
  /** `YYYY-MM-DD`, or null while on trial. */
  expiresOn: string | null;
  daysRemaining: number | null;
  /** Non-null only while wrong-code entry is locked (FR-028). */
  lockedSeconds: number | null;
  /** FR-008. True for the one-time notice near the end of the trial. */
  shouldWarn: boolean;
}

/**
 * A machine may sell when it is inside a term, or still has free orders left.
 *
 * A convenience for deciding what to *show* — the control is `LicenceRequired`
 * coming back from `commitOrder`, which is the only thing that actually stops a
 * sale. Treat this the way `canCommit` treats the payment rules: the courtesy,
 * not the control.
 */
export const maySell = (licence: LicenceState) =>
  licence.status === 'active' ||
  licence.status === 'expiring' ||
  (licence.status === 'trial' && licence.ordersRemaining > 0);

/**
 * FR-030. Safe to call as often as needed; it writes nothing the caller asked
 * for, and never fails on account of a clock or a missing registry value.
 */
export const getLicenceState = () => call<LicenceState>('get_licence_state');

/**
 * FR-020 … FR-029. `adminUserId` comes from `authorizeAdmin`; `userId` is
 * whoever is at the till. Rust re-checks the authorizer regardless.
 *
 * Refusals: `Validation` for a code that does not verify, `LockedOut` after
 * five wrong codes (carrying `seconds_remaining`), `Unauthorized` if the
 * authorizer is not an active administrator. Show `message` verbatim.
 */
export const activateLicence = (code: string, adminUserId: string, userId: string) =>
  call<LicenceState>('activate_licence', { code, adminUserId, userId });

/** FR-008. Records that the one-time notice has been shown, so it is not shown again. */
export const markLicenceWarned = () => call<void>('mark_licence_warned');

/*
 * `call` is deliberately **not exported**.
 *
 * A generic `invoke(name, args)` re-exported from this module would recreate
 * exactly the untyped surface the module exists to remove — and it would be an
 * escape hatch of the same kind Principle I bans on the Rust side. Every caller
 * goes through a named, typed function above, which is also what makes this
 * file readable as the whole contract.
 */
