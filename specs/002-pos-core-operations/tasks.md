# Tasks: POS Core Operations

**Input**: Design documents from `/specs/002-pos-core-operations/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/commands.md, design-plan-002.md, quickstart.md
**Branch**: `002-pos-core-operations`

**Tests**: Test tasks are included. Constitution XIV makes them non-negotiable for money
arithmetic, shift reconciliation, and the order state machine — those unit tests are
written *before* their implementation task and are marked as such. The spec's Success
Criteria (SC-001 … SC-030) additionally name behaviour that only Playwright or `cargo test`
can pin, so those tasks exist per story rather than being deferred to Polish.

**Constitution gates** (`.specify/memory/constitution.md` v1.1.0) carried into every phase:

- UI work is preceded by its `frontend-design` pass gate (XIII) and followed by a
  Playwright screenshot critique (XIV).
- Schema work produces a forward-only versioned migration file, never an edit (XV).
- Data access lives in a Rust domain-level command with the whole transaction inside it.
  SQL from the frontend, or a command taking an SQL string, is a Principle I violation (I).
- Every task ends with `pnpm build` and `cargo build` passing (XIV). Explicit build-gate
  tasks close each phase; they are the checkpoint, not a substitute for the per-task rule.

---

## ⚠️ Three corrections to `design-plan-002.md` that this task list applies

Recorded here rather than applied silently. **The status table in `design-plan-002.md`
should be updated to match before Pass A or Pass B is started.**

1. **Pass A gates User Story 1, not User Story 2.** Pass A covers the *settings* screen,
   and FR-008 puts the settings screen in Story 1. Pass A's gate therefore lands at the top
   of Phase 3, not Phase 4.
2. **Pass B also gates User Story 1.** Pass B covers the *first-run wizard*, which FR-004
   puts in Story 1. Its gate is likewise at the top of Phase 3.
3. **Pass C gates User Story 5, not only User Story 7.** `design-plan-002.md` §C already
   says "and order history in Story 5"; FR-063 puts order history in Story 5, so the gate
   moves to the top of Phase 7.

Consequence: **both Pass A and Pass B must be planned, critiqued, revised, and approved
before any Story 1 component code is written.** That front-loads more design work than the
document's table implies, and it is the honest reading of Principle XIII against FR-004 and
FR-008.

## ⚠️ Two contract reassignments this list makes, and why

1. **`list_categories` and `list_items` (read-only) are implemented in Story 1**, though
   `contracts/commands.md` lists them under Story 2. US1 acceptance scenario 8 and FR-014
   require the till to render database records, which needs the reads. The **write** commands
   (`save_*`, `set_*_active`, `reorder_*`) stay in Story 2.
2. **`auth.rs` PIN *hashing* is implemented in Story 1**, though `sign_in` and
   `authorize_admin` stay in Story 3. `complete_first_run` creates the first administrator
   with a PIN (FR-004), so Argon2id hashing cannot wait for Story 3. The **lockout** —
   which research.md §1 names as the real control — stays in Story 3 with `sign_in`.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on an incomplete task)
- **[Story]**: US1 … US7. Setup, Foundational, and Polish tasks carry no story label.

## Path Conventions

Per plan.md *Project Structure*: `src/` React, `src-tauri/` Rust, `tests/unit` Vitest,
`tests/e2e` Playwright layer 1, `tests/e2e-app` Playwright layer 2, `scripts/` check scripts.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Bring in the dependencies, the check scripts, and the module skeleton the whole
feature needs. Nothing here writes business logic.

- [X] T001 Add Rust dependencies to `src-tauri/Cargo.toml`: `rusqlite` (features `bundled`, `backup`), `argon2`, `serde`/`serde_json`, `chrono`, `thiserror`, `uuid`, `image` (for `store_image`), and `windows` with `Win32_Graphics_Printing` behind `[target.'cfg(windows)'.dependencies]` per research.md §2
- [X] T002 Add `@tauri-apps/api` to `package.json` dependencies — the only new TS dependency in this feature (plan.md Technical Context)
- [X] T003 [P] Create `scripts/check-no-delete.mjs` failing on `DELETE FROM` in any `.sql` or `.rs` file under `src-tauri/`, with the backup-retention filesystem exception documented in the script header (data-model.md decision 6, SC-006)
- [X] T004 [P] Add the `no-restricted-imports` rule for `@tauri-apps/api` to `eslint.config.js`, allowing `src/lib/ipc.ts` only, beside the two existing `token-system` rules (plan.md Deviation 2)
- [X] T005 Add `check:no-delete`, `test:e2e:app`, and the extended `build` chain (`check:tokens && check:no-delete && eslint && tsc -b && vite build`) to `package.json` scripts (quickstart.md *The check scripts*)
- [X] T006 [P] Create `playwright.app.config.ts` for test layer 2 — `chromium.connectOverCDP('http://127.0.0.1:9222')`, `testDir: tests/e2e-app`, excluded from the default `test:e2e` run (research.md §4)
- [X] T007 Create the Rust module skeleton: thin `src-tauri/src/main.rs` delegating to a new `src-tauri/src/lib.rs`, plus empty `error.rs`, `auth.rs`, `db/mod.rs`, `domain/mod.rs`, `print/mod.rs` (plan.md Project Structure)
- [X] T008 [P] Implement the data directory resolver in `src-tauri/src/db/paths.rs`, preferring the `POS_DATA_DIR` environment variable over the platform app-data path (research.md §4, quickstart.md *Where the data lives*)
- [X] T009 [P] Confirm `withGlobalTauri` stays `false` and register the capability set for the new commands in `src-tauri/tauri.conf.json`
- [X] T010 Establish the green baseline: `pnpm build` and `cargo build --manifest-path src-tauri/Cargo.toml` both pass with the new dependencies and skeleton in place

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: The minor-unit correction, the database, the migration runner, and the IPC
boundary. **No user story work can begin until this phase is complete.**

**⚠️ T011–T016 are plan.md Deviation 1 and must land before any price reaches SQLite.**
Left undone, the database stores piastres while every requirement, report, and
hand-calculated reconciliation figure reasons in whole pounds (FR-093a, SC-023).

### Money minor-unit correction — tests first (Constitution XIV)

- [X] T011 [P] Rewrite the expectations in `tests/unit/money.test.ts` for one minor unit = one whole pound (`formatSDG(500) === '500 ج.س'`), and confirm they FAIL against the current implementation
- [X] T012 [P] Rewrite the price expectations in `tests/unit/fixtures.test.ts` for whole-pound values, and confirm they FAIL
- [X] T013 Remove `MINOR_UNITS_PER_POUND` and the division at line 40 from `src/lib/money.ts` so the stored integer is the pound (FR-093a)
- [X] T014 Remove the `× 100` from `receivedMinor` in `src/lib/orderReducer.ts` so a keypad entry is already minor units (FR-093a, FR-093b)
- [X] T015 Divide every `priceMinor` by 100 in `src/fixtures/catalog.ts` (`380_000` → `3_800`)
- [X] T016 Update the seeded amounts in `tests/e2e/helpers/seed.ts` to the corrected scale, then confirm T011 and T012 pass

### Database and migrations

- [X] T017 [P] Define the typed error enum in `src-tauri/src/error.rs` with the nine kinds from contracts/commands.md, serialising as `{ kind, message }` with Arabic messages, and `LockedOut` carrying `seconds_remaining`
- [X] T018 Implement the connection in `src-tauri/src/db/mod.rs`: open at the resolved data path, `PRAGMA journal_mode = WAL`, `PRAGMA synchronous = FULL`, `PRAGMA foreign_keys = ON` set once at open (data-model.md Conventions, Constitution I)
- [X] T019 Write the complete schema in `src-tauri/migrations/001_initial.sql` — all 13 tables (`schema_migrations`, `settings`, `categories`, `items`, `bank_accounts`, `users`, `shifts`, `payouts`, `orders`, `order_items`, `payments`, `voids`, `print_jobs`), the `v_active_orders` view, every index including `one_open_shift` and `UNIQUE(business_date, order_number)`, every `CHECK`, and the seeded `settings` keys (data-model.md *Tables*, decisions 1–5)
- [X] T020 Implement the forward-only migration runner in `src-tauri/src/db/migrations.rs`: `include_str!` each `NNN_name.sql`, apply in ascending numeric order one transaction each, record in `schema_migrations`, skip already-applied versions (FR-001, FR-002, FR-003)
- [X] T021 [P] Add `cargo test` coverage in `src-tauri/src/db/migrations.rs` for ordering, idempotency (a second run applies nothing), and advancing from an older recorded version (SC-002)

### The IPC boundary

- [X] T022 Create `src/lib/ipc.ts` as the sole importer of `@tauri-apps/api`, exporting one typed function per command and preferring a `window.__POS_IPC__` handler table when present (plan.md Deviation 2, research.md §4)
- [X] T023 Declare every DTO from contracts/commands.md in `src/lib/ipc.ts` and nowhere else — money as `number` minor units, errors as `{ kind, message }` (contracts/commands.md rule 6)
- [X] T024 Create `tests/e2e/helpers/mockIpc.ts` installing the `window.__POS_IPC__` handler table via `page.addInitScript`, seeded from `src/fixtures/` — the fixtures are retained, never deleted (FR-015)
- [X] T025 Wire the builder, managed connection state, and command registration in `src-tauri/src/lib.rs`, with `src-tauri/src/domain/mod.rs` as the module root every command group hangs from

### Frontend runtime shapes

- [X] T026 [P] Widen `CategoryId` to `string` in `src/fixtures/types.ts` and add `isAvailable` / `isActive` to `Item` (data-model.md *Frontend runtime shapes*)
- [X] T027 [P] Add a fallback for an unmapped category id to `src/lib/categoryStyle.ts`, so an administrator-created category outside the seeded eight still renders (data-model.md `categories`)
- [X] T028 Add `categoryNameAtSale` to `OrderLine` in `src/lib/orderReducer.ts`, completing Principle IV's snapshot triple
- [X] T029 Verify `pnpm build`, `pnpm test`, and `cargo build` all pass

**Checkpoint**: Schema, migration runner, IPC boundary, and the corrected money scale are in
place. User story work can begin.

---

## Phase 3: User Story 1 - Data foundation (Priority: P1) 🎯 MVP

**Goal**: An empty machine reaches a working till — database created, migrations applied,
first-run wizard completed, settings editable, backups taken, and the till reading stored
categories and items instead of fixtures.

**Independent Test**: Delete the database file, launch, complete the wizard, and confirm the
till loads from the database with an empty menu and a working administrator account.

> ### ✅ Rust toolchain resolved — 2026-08-15
>
> The blocker recorded here earlier is cleared. rustup, MSVC Build Tools, and the
> Windows SDK are installed; `cargo build` and `cargo test` both pass.
>
> **`cargo test`: 79 passed, 0 failed.** One real defect was caught by it and
> fixed — the `one_open_shift` partial unique index enforced nothing, because
> SQLite treats NULLs as distinct. See data-model.md decision 4.
>
> Two gaps outside this task list were also closed: `src-tauri/icons/` did not
> exist (tauri-build cannot produce a Windows binary without `icon.ico`), and
> `rand_core/getrandom` was missing, which gates `OsRng`.
>
> **Still blocked, and not by tooling**: T055–T060 and T062–T071 are component
> code and its tests, behind the Pass A / Pass B gates at T033 and T037. Those
> need the repository owner's approval of `design-plan-002.md`.

### ⛔ Design gates — Pass A and Pass B (Constitution XIII)

**No component code in this phase may be written until T033 and T037 both read APPROVED.**

- [X] T030 [US1] Load the `frontend-design` skill, then write the Pass A plan into `specs/002-pos-core-operations/design-plan-002.md` §A.1 — the list pattern, the form pattern, reorder by touch, the image slot, the category-colour decision, and settings (design-plan-002.md §A.1)
- [X] T031 [US1] Write the Pass A genericness critique into `design-plan-002.md` §A.2, including the §4 checklist and the explicit admin-CRUD/SaaS-dashboard risk
- [X] T032 [US1] Write the Pass A revision into `design-plan-002.md` §A.3, stating what changed and why
- [X] T033 [US1] ⛔ **STOP.** Obtain repository owner approval and flip the Pass A status line in the `design-plan-002.md` gate table to APPROVED with a date
- [X] T034 [US1] Load the `frontend-design` skill, then write the Pass B plan into `design-plan-002.md` §B.1 — the interruption pattern, the two shared components of §3, the register question, shift close density, sign-in, the print retry banner, and the first-run wizard
- [X] T035 [US1] Write the Pass B genericness critique into `design-plan-002.md` §B.2, including the §4 checklist and the centred-card-modal risk
- [X] T036 [US1] Write the Pass B revision into `design-plan-002.md` §B.3
- [X] T037 [US1] ⛔ **STOP.** Obtain repository owner approval and flip the Pass B status line in the `design-plan-002.md` gate table to APPROVED with a date

### Rust — auth hashing, startup, settings, backup

- [X] T038 [P] [US1] Implement `hash_pin` and `verify_pin` in `src-tauri/src/auth.rs` using Argon2id v19, m=19456 KiB, t=2, p=1, 16-byte `OsRng` salt, stored as a PHC string (research.md §1, FR-029)
- [X] T039 [P] [US1] Add `cargo test` coverage in `src-tauri/src/auth.rs` for hash round-trip, PHC-string shape, and that no plaintext PIN is returned or logged (SC-008)
- [X] T040 [US1] Implement the `run_migrations` command in `src-tauri/src/domain/system.rs` returning `MigrationReport { applied, current_version }`, idempotent on a second call (FR-001, FR-003, SC-002)
- [X] T041 [US1] Implement `get_first_run_state` in `src-tauri/src/domain/system.rs` returning `FirstRunState { complete, restaurant_name }` (FR-004, FR-006)
- [X] T042 [US1] Implement `complete_first_run` in `src-tauri/src/domain/system.rs` writing the restaurant name, the first administrator with a hashed PIN, and `first_run_complete = 1` **in one transaction** (FR-004, FR-005, FR-006)
- [X] T043 [US1] Add a `cargo test` in `src-tauri/src/domain/system.rs` proving an interrupted `complete_first_run` leaves zero administrators and an incomplete flag, never a configured restaurant with no administrator (FR-006)
- [X] T044 [P] [US1] Implement `get_settings` and `set_setting` in `src-tauri/src/domain/settings.rs` over the key-value `settings` table (FR-007, FR-008)
- [X] T045 [US1] Implement the online backup in `src-tauri/src/db/backup.rs` using `rusqlite::backup::Backup` with `run_to_completion(100, 50ms, None)`, writing `pos-YYYY-MM-DD.db` (research.md §3, FR-009)
- [X] T046 [US1] Implement the day-boundary check in `src-tauri/src/db/backup.rs` — *is there a backup for today?* — replacing rather than accumulating for a day that already has one (FR-009a, FR-009b, SC-002a)
- [X] T047 [US1] Implement 30-day retention in `src-tauri/src/db/backup.rs` by parsing the date from each `pos-*.db` filename and unlinking older files via `std::fs` — the one documented exception to the no-`DELETE` rule (FR-010, data-model.md decision 6)
- [X] T048 [US1] Implement the `run_backup` command in `src-tauri/src/domain/system.rs` returning `BackupOutcome::Taken | Skipped | Unavailable` and **never `Err`** on an unwritable destination (FR-011, FR-013)
- [X] T049 [P] [US1] Implement `list_backups` in `src-tauri/src/domain/system.rs` returning `Vec<BackupFile { date, path, bytes }>` (FR-011, FR-012)
- [X] T050 [US1] Wire the three FR-009a trigger points in `src-tauri/src/lib.rs`: launch, the nightly-time timer, and (hooked in Story 4) shift close
- [X] T051 [US1] Add `cargo test` coverage in `src-tauri/src/db/backup.rs` for the backup/restore round-trip against a temp SQLite file, retention pruning, and the soft failure on an unwritable path (SC-003, FR-013)
- [X] T052 [P] [US1] Implement read-only `list_categories(include_inactive)` in `src-tauri/src/domain/menu.rs`, ordered by `display_order` (FR-014, FR-017)
- [X] T053 [P] [US1] Implement read-only `list_items(include_inactive)` in `src-tauri/src/domain/menu.rs` (FR-014, FR-018)

### Frontend — startup, wizard, settings, till from data

- [X] T054 [US1] Add the Story 1 command functions and their DTOs to `src/lib/ipc.ts`
- [X] T055 [US1] Implement the fixed startup sequence in `src/App.tsx` — `run_migrations` → `run_backup(false)` → `get_first_run_state` → `get_settings` → sign-in → `get_open_shift` — with step 2 unable to block step 3 (contracts/commands.md *Startup sequence*)
- [X] T056 [US1] Build the first-run wizard in `src/screens/FirstRunScreen.tsx` to the approved Pass B pattern: restaurant name, then administrator name and PIN on the PIN keypad, reaching a working till in under 2 minutes (FR-004, SC-001)
- [X] T057 [US1] Implement wizard resume-on-interrupt in `src/screens/FirstRunScreen.tsx`, driven by `get_first_run_state` rather than local state (FR-006)
- [X] T058 [US1] Build the settings screen in `src/screens/SettingsScreen.tsx` to the approved Pass A form pattern, covering restaurant name, logo, discount threshold, paper width, printer connection type and address, backup path, and nightly time (FR-007, FR-008)
- [X] T059 [US1] Build the backup warning banner and the administrator manual-backup action in `src/components/BackupBanner.tsx`, dismissible and never blocking (FR-011, FR-013)
- [X] T060 [US1] Replace the fixture imports in `src/components/ItemGrid.tsx` and `src/components/CategoryRail.tsx` with `list_items` / `list_categories` calls from `src/screens/TillScreen.tsx`, with a loading state occupying the **same bounding box** as the loaded state (FR-014, FR-099)
- [X] T061 [US1] Add the Story 1 handlers to `tests/e2e/helpers/mockIpc.ts`, seeded from `src/fixtures/`

### Tests for User Story 1

- [X] T062 [P] [US1] Layer 1 spec `tests/e2e/us1-first-run.spec.ts` — wizard flow, no seeded PIN anywhere, wizard never shown after completion (FR-004, FR-005, SC-001)
- [X] T063 [P] [US1] Layer 1 spec `tests/e2e/us1-settings.spec.ts` — every setting viewable and changeable, keypad on every numeric field (FR-008, FR-096)
- [X] T064 [P] [US1] Layer 1 spec `tests/e2e/us1-till-from-data.spec.ts` — till renders stored records and no fixture content, with zero layout shift as data loads (FR-014, FR-099)
- [ ] T065 [P] [US1] Layer 2 spec `tests/e2e-app/migrations.spec.ts` — an older-schema fixture database advances to the current version and no applied migration re-runs (SC-002)
- [ ] T066 [P] [US1] Layer 2 spec `tests/e2e-app/first-run.spec.ts` — first run against a throwaway `POS_DATA_DIR`, including the interrupted-resume case
- [ ] T067 [P] [US1] Layer 2 spec `tests/e2e-app/backup-restore.spec.ts` — a backup taken while running reopens and contains every record committed before it (SC-003)
- [X] T068 [US1] Screenshot critique of the settings screen at 1366×768 and 1920×1080, written into `design-plan-002.md` §A.4 against `design-brief.md`
- [X] T069 [US1] Screenshot critique of the first-run wizard at both viewports, written into `design-plan-002.md` §B.4
- [ ] T070 [US1] Rehearse the documented restore procedure against a real backup and record the result in `specs/002-pos-core-operations/quickstart.md` (FR-012, SC-003)
- [X] T071 [US1] Verify `pnpm build`, `pnpm test`, `pnpm test:e2e`, and `cargo build` all pass

**Checkpoint**: The application persists, backs up, restores, and the till reads real data.
This is the MVP.

---

## Phase 4: User Story 2 - Menu and money destinations (Priority: P2)

**Goal**: An administrator creates categories, items with Arabic names and optional
photographs, and the bank accounts that can receive transfers.

**Independent Test**: Create categories, items with and without images, and bank accounts;
confirm they appear correctly on the till screen and each category carries its own visual
identity.

**Design gate**: Pass A is already APPROVED (T033). Screens here instantiate that pattern.

### Rust — menu and bank account commands

- [X] T072 [P] [US2] Implement `save_category` (upsert on `Option<id>`) in `src-tauri/src/domain/menu.rs` (FR-016)
- [X] T073 [P] [US2] Implement `reorder_categories(ordered_ids, user_id)` in `src-tauri/src/domain/menu.rs`, rewriting `display_order` in one transaction (FR-017)
- [X] T074 [P] [US2] Implement `set_category_active` in `src-tauri/src/domain/menu.rs` — deactivation, never deletion (FR-025)
- [X] T075 [US2] Implement `save_item` (upsert) in `src-tauri/src/domain/menu.rs` with `price_minor` as an integer whole pound (FR-018, FR-019)
- [X] T076 [P] [US2] Implement `set_item_active` in `src-tauri/src/domain/menu.rs` (FR-025)
- [X] T077 [P] [US2] Implement `set_item_available` in `src-tauri/src/domain/menu.rs` (FR-022)
- [X] T078 [US2] Implement `store_image(bytes, purpose)` in `src-tauri/src/domain/images.rs` — resize to at most 400×400, encode WebP, write to the data directory, return **the filename only** (FR-020, SC-005, Principle XII)
- [X] T079 [P] [US2] Add `cargo test` coverage in `src-tauri/src/domain/images.rs` proving oversized and unsupported input is rejected or resized rather than stored raw, and that zero image bytes reach the database (SC-005)
- [X] T080 [P] [US2] Implement `list_bank_accounts(include_inactive)` in `src-tauri/src/domain/banking.rs` (FR-023, FR-024)
- [X] T081 [P] [US2] Implement `save_bank_account` (upsert) in `src-tauri/src/domain/banking.rs` (FR-023)
- [X] T082 [P] [US2] Implement `set_bank_account_active` in `src-tauri/src/domain/banking.rs`, leaving historical payments resolvable (FR-024, FR-025)
- [X] T083 [US2] Add the Story 2 command functions and DTOs to `src/lib/ipc.ts`
- [X] T084 [US2] Add the Story 2 handlers to `tests/e2e/helpers/mockIpc.ts`

### Frontend — the three administrative screens

- [X] T085 [US2] Build the categories screen in `src/screens/CategoriesScreen.tsx` to the approved Pass A list-and-form pattern, with deactivated rows as a designed state (FR-016, FR-025)
- [X] T086 [US2] Implement reorder by explicit text-labelled move controls in `src/screens/CategoriesScreen.tsx` — not drag, per design-plan-002.md §A.1 (FR-017, FR-098)
- [X] T087 [US2] Build the items screen in `src/screens/ItemsScreen.tsx` — Arabic name, price on the money keypad with no decimal key, category, availability toggle (FR-018, FR-093b)
- [X] T088 [US2] Build the image slot in `src/components/ImageSlot.tsx` — upload, the 400×400 result, and the no-image state as a first-class designed state (FR-020, FR-021)
- [X] T089 [US2] Wire the approved category-colour decision from `design-plan-002.md` §A.3 into `src/lib/categoryStyle.ts` and the category form (data-model.md `categories`)
- [X] T090 [US2] Build the bank accounts screen in `src/screens/BankAccountsScreen.tsx` — display name, account identifier, active flag (FR-023)
- [X] T091 [US2] Add the administrative destinations to `src/components/NavRail.tsx`, replacing the hard-disabled entries (design-plan-002.md §0)
- [X] T092 [US2] Render an unavailable item visibly dimmed and non-tappable in `src/components/ItemCard.tsx` (FR-022)

### Tests for User Story 2

- [X] T093 [P] [US2] Layer 1 spec `tests/e2e/us2-categories.spec.ts` — create, rename, reorder, deactivate, and the till band reflecting each change (FR-016, FR-017)
- [X] T094 [P] [US2] Layer 1 spec `tests/e2e/us2-items.spec.ts` — item with an image, item without an image falling back to the category tile, unavailable item dimmed and untappable (FR-021, FR-022)
- [X] T095 [P] [US2] Layer 1 spec `tests/e2e/us2-bank-accounts.spec.ts` — creation, deactivation, and that a deactivated account stops being selectable while remaining resolvable (FR-024)
- [X] T096 [P] [US2] Layer 1 spec `tests/e2e/us2-deactivation.spec.ts` — a deactivated item leaves the till while its historical order keeps its original name and price (FR-025, SC-006)
- [X] T097 [US2] Screenshot critique of all three screens at both viewports, appended to `design-plan-002.md` §A.4
- [X] T098 [US2] Verify `pnpm build`, `pnpm test:e2e`, and `cargo build` all pass

**Checkpoint**: The restaurant's menu and money destinations exist and drive the till.

---

## Phase 5: User Story 3 - People and access (Priority: P3)

**Goal**: Staff exist, sign in by PIN, and the application knows who performed every action.

**Independent Test**: Create a cashier, sign in as them by PIN, confirm they can reach the
till but not the administrative sections, and confirm a wrong PIN is rejected and
rate-limited.

**Design gate**: Pass A (users screen) and Pass B (sign-in, authorization prompt) are both
already APPROVED (T033, T037).

### Rust — authentication, lockout, role enforcement

- [X] T099 [US3] Implement the persisted per-user lockout in `src-tauri/src/auth.rs` using `users.failed_attempts` and `users.locked_until`, zeroed on success — the real control, per research.md §1 (FR-031)
- [X] T100 [P] [US3] Add `cargo test` coverage in `src-tauri/src/auth.rs`: the sixth consecutive wrong PIN locks that user for 60 seconds, a restart does not clear it, and another user signs in throughout (SC-007)
- [X] T101 [US3] Implement the role guard helper in `src-tauri/src/domain/mod.rs` returning `Unauthorized` when a cashier calls an administrative command, and apply it across every administrative command already written (FR-035, SC-009)
- [X] T102 [P] [US3] Implement `list_active_users` in `src-tauri/src/domain/users.rs` returning `UserTile { id, name, role }` with **no hash and no lockout state** (FR-030)
- [X] T103 [P] [US3] Implement `list_users(include_inactive)` in `src-tauri/src/domain/users.rs` (FR-027)
- [X] T104 [US3] Implement `save_user` (upsert) in `src-tauri/src/domain/users.rs`, refusing to demote the last active administrator with a `Validation` error naming why (FR-027, FR-028, FR-036)
- [X] T105 [P] [US3] Implement `reset_pin` in `src-tauri/src/domain/users.rs`, enforcing 4–6 digits and storing only the Argon2id PHC string (FR-027, FR-029)
- [X] T106 [US3] Implement `set_user_active` in `src-tauri/src/domain/users.rs`, refusing to deactivate the last active administrator (FR-025, FR-036)
- [X] T107 [US3] Implement `sign_in(user_id, pin)` in `src-tauri/src/domain/users.rs` returning `Session { user_id, name, role }`, `Unauthorized` on a wrong PIN, and `LockedOut { seconds_remaining }` after five failures (FR-030, FR-031)
- [X] T108 [US3] Implement `authorize_admin(admin_user_id, pin)` in `src-tauri/src/domain/users.rs` — verifies an active administrator, subject to the same lockout, returns the id for recording (FR-051, FR-064)
- [X] T109 [P] [US3] Add `cargo test` coverage in `src-tauri/src/domain/users.rs` for FR-036 in both directions, and for a shared PIN across two users signing neither in as the other (FR-030a)
- [X] T110 [US3] Add the Story 3 command functions and DTOs to `src/lib/ipc.ts`
- [X] T111 [US3] Add the Story 3 handlers to `tests/e2e/helpers/mockIpc.ts`

### Frontend — the shared components, sign-in, users

- [X] T112 [US3] Extract the shared keypad from `src/components/Keypad.tsx` and `src/components/FloatingKeypad.tsx`, adding a PIN mode (digits and `حذف` only, no `00`, masked, 4–6 digits) while preserving the existing `data-key` attributes and `dir="ltr"` island that the layer 1 suite depends on (design-plan-002.md §3.2, FR-029, FR-032)
- [X] T113 [US3] Build the administrator authorization prompt in `src/components/AdminAuthPrompt.tsx` — administrator chosen from a list first, then PIN — as the **single** frontend caller of `authorize_admin` (design-plan-002.md §3.1, FR-030, FR-051, FR-064)
- [X] T114 [US3] Build the sign-in screen in `src/screens/SignInScreen.tsx` — active-user name tiles, then the PIN keypad, with a lockout state stating how long remains and not reading as an accusation (FR-030, FR-031)
- [X] T115 [US3] Implement the session context and sign-out in `src/lib/session.tsx`, making the till unreachable until someone signs in (FR-030)
- [X] T116 [US3] Build the users screen in `src/screens/UsersScreen.tsx` to the Pass A pattern — create, edit, deactivate, reset PIN (FR-027, FR-028)
- [X] T117 [US3] Gate the `src/components/NavRail.tsx` destinations and the route table in `src/App.tsx` by role, so a restricted section is unreachable rather than visible-but-failing (FR-033, FR-034, FR-035)

### Tests for User Story 3

- [X] T118 [P] [US3] Layer 1 spec `tests/e2e/us3-sign-in.spec.ts` — name-then-PIN order, wrong PIN rejected, sixth attempt locked with the remaining time shown, another user unaffected (FR-030, FR-031, SC-007)
- [X] T119 [P] [US3] Layer 1 spec `tests/e2e/us3-role-access.spec.ts` — a cashier reaches zero administrative sections by any route, an administrator reaches all of them (SC-009)
- [X] T120 [P] [US3] Layer 1 spec `tests/e2e/us3-users.spec.ts` — user CRUD, PIN reset, and the last-administrator refusal (FR-036)
- [X] T121 [P] [US3] Layer 1 spec `tests/e2e/us3-pin-keypad.spec.ts` — PIN entry by touch alone, masked display, no `00` key (FR-032, SC-028)
- [X] T122 [US3] Screenshot critique of the users screen (§A.4) and the sign-in screen plus authorization prompt (§B.4) at both viewports
- [X] T123 [US3] Verify `pnpm build`, `pnpm test:e2e`, and `cargo build` all pass

**Checkpoint**: Every action from here on names its acting user.

---

## Phase 6: User Story 4 - Shifts and the cash drawer (Priority: P4)

**Goal**: A cashier opens a shift with a counted float, records payouts, and closes with a
counted amount against the application's expected figure.

**Independent Test**: Open a shift with a float, record a payout, close with a counted
amount, and confirm the expected figure and the variance are calculated correctly.

**Design gate**: Pass B is already APPROVED (T037).

### Tests first — shift arithmetic (Constitution XIV, non-negotiable)

- [X] T124 [US4] Write `tests/unit/shiftMath.test.ts` for `expected = opening_float + cash_sales − cash_refunds − payouts` and `variance = counted − expected` against hand-calculated figures, and confirm it FAILS (FR-043, SC-011)
- [X] T125 [US4] Implement the arithmetic in `src/lib/shiftMath.ts` so T124 passes — presentation-side only; the authoritative figure is computed in Rust

### Rust — shift commands

- [X] T126 [P] [US4] Implement `get_open_shift` in `src-tauri/src/domain/shifts.rs` returning `Option<Shift>` (FR-040)
- [X] T127 [US4] Implement `open_shift(opening_float_minor, user_id)` in `src-tauri/src/domain/shifts.rs`, letting the `one_open_shift` partial unique index produce the `Conflict` rather than a prior `SELECT` (FR-038, FR-039)
- [X] T128 [P] [US4] Implement `record_payout(shift_id, amount_minor, reason, user_id)` in `src-tauri/src/domain/shifts.rs` (FR-042, FR-037)
- [X] T129 [US4] Implement `close_shift` in `src-tauri/src/domain/shifts.rs` returning `ShiftClosure { expected_minor, counted_minor, variance_minor, bank_by_account, void_count }`, computing expected cash from `v_active_orders` and **never** reading a stored column (FR-044, FR-046, Principle VI)
- [X] T130 [US4] Add the FR-045 integrity guard to `close_shift` in `src-tauri/src/domain/shifts.rs`, returning `IntegrityFailure { order_numbers }` naming any order with no payment
- [X] T131 [US4] Call `run_backup(force: false)` from `close_shift` in `src-tauri/src/domain/shifts.rs` — the second FR-009a opportunity (FR-009a, SC-002a)
- [X] T132 [P] [US4] Add `cargo test` coverage in `src-tauri/src/domain/shifts.rs` for the expected-cash formula against hand-calculated figures, the second-open-shift `Conflict`, and bank payments contributing zero to the drawer figure (SC-011, SC-012)
- [X] T133 [US4] Add the Story 4 command functions and DTOs to `src/lib/ipc.ts`
- [X] T134 [US4] Add the Story 4 handlers to `tests/e2e/helpers/mockIpc.ts`

### Frontend — the shift screens

- [X] T135 [US4] Build the shift-open screen in `src/screens/ShiftOpenScreen.tsx` to the approved Pass B pattern, with the money keypad for the counted float (FR-038, FR-093b)
- [X] T136 [US4] Build the payout screen in `src/screens/PayoutScreen.tsx` — amount and reason, both required (FR-042)
- [X] T137 [US4] Build the shift-close screen in `src/screens/ShiftCloseScreen.tsx` showing expected, counted, and variance, with cash and per-account bank as visibly separate figures never summed into one revenue number (FR-044, FR-047, SC-012)
- [X] T138 [US4] Implement the no-open-shift state in `src/screens/TillScreen.tsx` — the till unavailable, the only offered action being to open a shift (FR-040)

### Tests for User Story 4

- [X] T139 [P] [US4] Layer 1 spec `tests/e2e/us4-shift-lifecycle.spec.ts` — open with a float, record a payout, close with a counted amount, and see the correct expected and variance (FR-038, FR-042, FR-044)
- [X] T140 [P] [US4] Layer 1 spec `tests/e2e/us4-till-unavailable.spec.ts` — no open shift means no till, and a second open is refused (FR-039, FR-040)
- [X] T141 [P] [US4] Layer 1 spec `tests/e2e/us4-cash-bank-separation.spec.ts` — bank amounts appear in zero drawer reconciliation figures (FR-046, SC-012)
- [X] T142 [US4] Screenshot critique of the three shift screens at both viewports, appended to `design-plan-002.md` §B.4
- [X] T143 [US4] Verify `pnpm build`, `pnpm test`, `pnpm test:e2e`, and `cargo build` all pass

**Checkpoint**: A shift can be opened, run, and reconciled. Selling is now possible.

---

## Phase 7: User Story 5 - Selling (Priority: P5)

**Goal**: The product — build an order, discount it, take cash or bank payment, commit it
atomically, review the shift's orders, and void one.

**Independent Test**: Complete a cash sale with change due and a bank sale with a reference
number; confirm both appear in order history with correct totals, and that voiding one
removes it from the shift's totals.

### ⛔ Design gate — Pass C (Constitution XIII)

**Order history is a Pass C screen. No order-history component code until T147 reads APPROVED.**

- [X] T144 [US5] Load the `frontend-design` skill, then write the Pass C plan into `design-plan-002.md` §C.1 — the report pattern, three distinct lines, cash/bank never merging, the zero state, the hourly breakdown, and order history showing voided orders marked
- [X] T145 [US5] Write the Pass C genericness critique into `design-plan-002.md` §C.2, including the §4 checklist and the analytics-dashboard risk
- [X] T146 [US5] Write the Pass C revision into `design-plan-002.md` §C.3
- [X] T147 [US5] ⛔ **STOP.** Obtain repository owner approval and flip the Pass C status line in the `design-plan-002.md` gate table to APPROVED with a date

### Tests first — discount and order state (Constitution XIV, non-negotiable)

- [X] T148 [US5] Write `tests/unit/discount.test.ts` for percentage discounts rounding **half-up to the nearest whole pound** and for a discount refused when it would take the total below zero, and confirm it FAILS (FR-050, FR-053)
- [X] T149 [US5] Implement discount resolution in `src/lib/discount.ts` so T148 passes
- [X] T150 [US5] Extend `tests/unit/orderReducer.test.ts` for discount state, payment state, and the `categoryNameAtSale` snapshot, and confirm the new cases FAIL
- [X] T151 [US5] Extend `src/lib/orderReducer.ts` so T150 passes

### Rust — the commit transaction

- [X] T152 [US5] Implement `commit_order` in `src-tauri/src/domain/orders.rs` as one transaction executing the seven steps of contracts/commands.md in order, taking line snapshots from the caller (FR-058, FR-060, Principle IV)
- [X] T153 [US5] Assign the order number inside the commit transaction in `src-tauri/src/domain/orders.rs` via `SELECT COALESCE(MAX(order_number), 0) + 1 … WHERE business_date = ?`, with no sequence outside it (FR-059, data-model.md decision 2)
- [X] T154 [US5] Re-check the discount threshold in `src-tauri/src/domain/orders.rs` rather than trusting the frontend, refusing when `authorized_by_user_id` is absent (FR-051, SC-016)
- [X] T155 [US5] Refuse a cash payment whose `received_minor` is below the total in `src-tauri/src/domain/orders.rs` (FR-057)
- [X] T156 [US5] Add a `cargo test` in `src-tauri/src/domain/orders.rs` proving an interrupted commit leaves **no partial order and consumes no order number** (SC-018)
- [X] T157 [US5] Add a `cargo test` in `src-tauri/src/domain/orders.rs` driving 100 consecutive sales across a simulated midnight, asserting uniqueness per day and a reset at the boundary (SC-014)
- [X] T158 [P] [US5] Implement `list_shift_orders(shift_id)` in `src-tauri/src/domain/orders.rs` returning `OrderSummary { order_number, total_minor, method, is_voided }`, reading `orders` joined to `voids` — one of only two readers of `orders` (FR-063)
- [X] T159 [P] [US5] Implement `get_order(order_id)` in `src-tauri/src/domain/orders.rs` returning `OrderDetail` from the snapshot columns, never joined to `items` for a name or a price (FR-061, FR-062, Principle IV)
- [X] T160 [US5] Implement `void_order` in `src-tauri/src/domain/orders.rs` inserting into `voids` and touching nothing else, with `UNIQUE(order_id)` producing `Conflict` on a second attempt (FR-064, FR-065, FR-066)
- [X] T161 [P] [US5] Add `cargo test` coverage in `src-tauri/src/domain/orders.rs` for a double void refused with the original standing, and for a voided order contributing zero to every figure while its rows remain present and unmodified (SC-017)
- [X] T162 [US5] Add the Story 5 command functions and DTOs to `src/lib/ipc.ts`
- [X] T163 [US5] Add the Story 5 handlers to `tests/e2e/helpers/mockIpc.ts`

### Frontend — discount, payment, history, void

- [X] T164 [US5] Build discount entry in `src/components/DiscountEntry.tsx` — percentage or fixed amount, order level only, on the money keypad with no decimal key (FR-049, FR-093b)
- [X] T165 [US5] Wire an over-threshold discount to `src/components/AdminAuthPrompt.tsx` in `src/components/DiscountEntry.tsx`, applying nothing without authorization (FR-051, FR-052)
- [X] T166 [US5] Extend `src/components/PaymentArea.tsx` for the bank method — an active bank account and a reference number both required before the payment can be recorded (FR-054)
- [X] T167 [US5] Wire the commit flow in `src/screens/TillScreen.tsx` to a single `commit_order` call, with printing explicitly **not** part of it (FR-058, FR-075)
- [X] T168 [US5] Build the order history screen in `src/screens/OrderHistoryScreen.tsx` to the approved Pass C pattern, showing voided orders **marked as voided** rather than hidden (FR-063)
- [X] T169 [US5] Build the void flow in `src/components/VoidPrompt.tsx` — a required reason plus administrator authorization, refused for a cashier (FR-064, spec scenario 13)

### Tests for User Story 5

- [X] T170 [P] [US5] Layer 1 spec `tests/e2e/us5-cash-sale.spec.ts` — first item tap to committed sale by touch alone in under 30 seconds, with change due shown (SC-013, FR-057)
- [X] T171 [P] [US5] Layer 1 spec `tests/e2e/us5-bank-sale.spec.ts` — account and reference both required (FR-054)
- [X] T172 [P] [US5] Layer 1 spec `tests/e2e/us5-discount-threshold.spec.ts` — an over-threshold discount is applied in zero cases without an administrator PIN (SC-016)
- [X] T173 [P] [US5] Layer 1 spec `tests/e2e/us5-order-history-void.spec.ts` — history for the current shift, a void with a reason, exclusion from totals, and a second void refused (FR-063, FR-066, SC-017)
- [X] T174 [P] [US5] Layer 1 spec `tests/e2e/us5-price-snapshot.spec.ts` — changing a menu price changes zero figures on a previously committed order (FR-062, SC-015)
- [X] T175 [P] [US5] Layer 2 spec `tests/e2e-app/commit-order.spec.ts` — a full sale committing to a real database (FR-058)
- [X] T176 [US5] Screenshot critique of the order history screen at both viewports, written into `design-plan-002.md` §C.4
- [X] T177 [US5] Verify `pnpm build`, `pnpm test`, `pnpm test:e2e`, and `cargo build` all pass

**Checkpoint**: The system sells. Everything after this describes what happens to a sale.

---

## Phase 8: User Story 6 - Printing (Priority: P6)

**Goal**: Every completed sale produces a customer receipt and a kitchen ticket with
correctly shaped Arabic, over network or USB, without ever blocking the till.

**Independent Test**: Complete a sale and confirm both documents print with correctly shaped
Arabic; disconnect the printer, complete another sale, and confirm the sale is still recorded
and a retry is offered.

**Design gate**: the print retry banner is a Pass B screen, already APPROVED (T037).

### TypeScript — the single renderer

- [X] T178 [US6] Implement the offscreen canvas document renderer in `src/lib/receipt/render.ts` at the configured dot width (576 or 384 from settings), with Arabic shaped by the webview text engine and rendered as image (FR-067, FR-068, FR-069)
- [X] T179 [P] [US6] Implement one-bit thresholding in `src/lib/receipt/threshold.ts` (FR-068)
- [X] T180 [P] [US6] Implement ESC/POS raster packing in `src/lib/receipt/raster.ts` — MSB first, 8 horizontal pixels per byte, `ceil(width / 8)` bytes per row, 1 = black (contracts/commands.md *Where the pixels are made*)
- [X] T181 [P] [US6] Write `tests/unit/raster.test.ts` pinning the bit order and the `ceil(width / 8) * height` byte length
- [X] T182 [P] [US6] Implement the customer receipt layout in `src/lib/receipt/customerReceipt.ts` — restaurant name and logo, order number, lines, subtotal, discount, total, payment method, bank reference, received and change for cash (FR-072)
- [X] T183 [P] [US6] Implement the kitchen ticket layout in `src/lib/receipt/kitchenTicket.ts` — very large order number, item names and quantities only, no prices (FR-073)

### Rust — encoding and transport

- [X] T184 [US6] Implement the `GS v 0` header and the `bytes.len() == ceil(width / 8) * height` validation in `src-tauri/src/print/escpos.rs`, returning `Validation` on a mismatch (FR-068)
- [X] T185 [P] [US6] Implement the drawer kick (`ESC p`, `0x1B 0x70 0x00 0x19 0xFA`) appended after the raster in `src-tauri/src/print/escpos.rs` (FR-074)
- [X] T186 [P] [US6] Add `cargo test` coverage in `src-tauri/src/print/escpos.rs` against a byte fixture for the header, the raster body, and the drawer kick
- [X] T187 [US6] Define the `PrinterTransport` trait in `src-tauri/src/print/transport/mod.rs`, selected from settings at send time so a change takes effect without a restart (FR-070)
- [X] T188 [P] [US6] Implement the network transport in `src-tauri/src/print/transport/network.rs` — `TcpStream` to the configured address on port 9100 with short connect and write timeouts (research.md §2)
- [X] T189 [US6] Implement the USB transport in `src-tauri/src/print/transport/usb.rs` — `OpenPrinterW` → `StartDocPrinterW` with `pDatatype = "RAW"` → `StartPagePrinter` → looped `WritePrinter` → `EndPagePrinter` → `EndDocPrinter` → `ClosePrinter`, every handle released on the failure path, behind `#[cfg(target_os = "windows")]` with an `UnsupportedTransport` stub otherwise (research.md §2)
- [X] T190 [P] [US6] Implement `enqueue_print_job(kind, order_id, shift_id)` in `src-tauri/src/domain/printing.rs` — the queue is a table so it survives a restart (FR-075, FR-077)
- [X] T191 [US6] Implement `send_print_job(job_id, raster, kick_drawer)` in `src-tauri/src/domain/printing.rs`, setting `failed` with `last_error` on `PrinterUnreachable` and changing nothing else (FR-076)
- [X] T192 [P] [US6] Implement `list_print_jobs(states)` and `discard_print_job(job_id)` in `src-tauri/src/domain/printing.rs` (FR-077)
- [X] T193 [P] [US6] Implement `test_printer()` in `src-tauri/src/domain/printing.rs` for the settings screen (FR-070)
- [X] T194 [US6] Add the Story 6 command functions and DTOs to `src/lib/ipc.ts`
- [X] T195 [US6] Add the Story 6 handlers to `tests/e2e/helpers/mockIpc.ts`

### Frontend — preview, orchestration, retry

- [X] T196 [US6] Build the preview component in `src/components/ReceiptPreview.tsx` displaying the **same canvas instance, scaled, before thresholding** (FR-067, SC-019)
- [X] T197 [US6] Orchestrate post-commit printing in `src/screens/TillScreen.tsx` — enqueue and send only after `commit_order` has returned, with the drawer kick set for a cash payment only (FR-071, FR-074, FR-075)
- [X] T198 [US6] Build the non-blocking print retry banner in `src/components/PrintRetryBanner.tsx` to the approved Pass B pattern — ignorable, never obstructing the till (FR-076, SC-021)
- [X] T199 [US6] Implement preview and reprint from `src/screens/OrderHistoryScreen.tsx`, re-rendering from the stored snapshots and creating no new financial record (FR-078, SC-022)
- [X] T200 [US6] Drive the dot width from the `paper_dot_width` setting through `src/lib/receipt/render.ts` with no other change to the document (FR-068, spec scenario 10)

### Tests for User Story 6

- [X] T201 [P] [US6] Layer 1 spec `tests/e2e/us6-printer-unreachable.spec.ts` — the sale commits, the banner appears, the till stays fully usable, and a retry is offered (FR-076, SC-021)
- [X] T202 [P] [US6] Layer 1 spec `tests/e2e/us6-preview-reprint.spec.ts` — preview is never a required step in the payment flow, and a reprint creates zero financial records (FR-079, SC-022)
- [X] T203 [P] [US6] Layer 1 spec `tests/e2e/us6-long-receipt.spec.ts` — a long order's receipt renders in full without clipping (FR-080)
- [ ] T204 [US6] Manual hardware verification against the client's printer in **both** connection modes: correctly shaped Arabic, the kitchen ticket's large order number, and the drawer kick — recorded in `specs/002-pos-core-operations/quickstart.md` (SC-019, SC-020, spec Dependencies)
- [X] T205 [US6] Verify `pnpm build`, `pnpm test`, `pnpm test:e2e`, and `cargo build` all pass

**Checkpoint**: Sales produce paper. The till never waits on the printer.

---

## Phase 9: User Story 7 - Reports (Priority: P7)

**Goal**: The shift reconciliation the cashier hands over, and the daily and product reports
the owner reads.

**Independent Test**: Record sales across both payment methods, close a shift, and confirm all
three reports show correct figures with voided orders excluded.

**Design gate**: Pass C is already APPROVED (T147).

### Rust — the four read-only commands

- [X] T206 [US7] Implement `shift_report(shift_id, user_id)` in `src-tauri/src/domain/reports.rs` returning the full `ShiftReport` shape from contracts/commands.md, reading `v_active_orders` for every figure and `voids` only for `void_count` (FR-081, FR-086, FR-087)
- [X] T207 [P] [US7] Implement `daily_sales_report(from, to, user_id)` in `src-tauri/src/domain/reports.rs` — income split between cash and each bank account, plus gross, discounts, net, order count, and average ticket (FR-083, FR-087, FR-088)
- [X] T208 [P] [US7] Implement `product_report(from, to, user_id)` in `src-tauri/src/domain/reports.rs` grouping by `item_id` and `category_name_at_sale`, with the hourly breakdown keyed on the **local** hour of `orders.created_at` (FR-084, data-model.md decision 5)
- [X] T209 [P] [US7] Implement `list_shifts(from, to, user_id)` in `src-tauri/src/domain/reports.rs`, administrator only (FR-085, FR-090a)
- [X] T210 [US7] Enforce cashier scope in `src-tauri/src/domain/reports.rs`: `shift_report` returns `Unauthorized` unless the shift is the caller's open or just-closed shift; `list_shifts`, `daily_sales_report`, and `product_report` return `Unauthorized` to a cashier outright (FR-090a, SC-009a)
- [X] T211 [P] [US7] Add `cargo test` coverage in `src-tauri/src/domain/reports.rs` proving all four commands write zero rows and read `v_active_orders`, so voided orders contribute zero (FR-089, SC-024)
- [X] T212 [US7] Build the seeded fixture day in `tests/fixtures/seedDay.ts` and its Rust counterpart — cash sales, bank sales across two accounts, discounts, payouts, and at least one void — used once by SC-011, SC-014, and SC-023 (quickstart.md *The seeded fixture day*)
- [X] T213 [US7] Reconcile all three reports against hand-calculated figures for the seeded fixture day in `src-tauri/src/domain/reports.rs` tests (SC-023)
- [X] T214 [US7] Add the Story 7 command functions and DTOs to `src/lib/ipc.ts`
- [X] T215 [US7] Add the Story 7 handlers to `tests/e2e/helpers/mockIpc.ts`

### Frontend — the three report screens

- [X] T216 [US7] Build the shift report screen in `src/screens/ShiftReportScreen.tsx` to the approved Pass C pattern — expected, counted, variance, bank broken out per account, discounts and voids (FR-081, FR-047)
- [X] T217 [US7] Build the daily sales report screen in `src/screens/DailySalesReportScreen.tsx` with gross, discounts, and net as three distinct lines (FR-083, FR-087)
- [X] T218 [US7] Build the product report screen in `src/screens/ProductReportScreen.tsx` including the hourly breakdown, without dashboard vocabulary (FR-084, design-plan-002.md §C.2)
- [X] T219 [US7] Implement today / yesterday / custom-range selection in `src/components/DateRangeSelect.tsx` for the daily sales and product reports only — a cashier's shift report carries no selection (FR-085, FR-090a)
- [X] T220 [US7] Implement the designed zero state across all three report screens, including the all-voided shift where every figure reads zero and the void count does not (FR-091, SC-025)
- [X] T221 [US7] Implement shift report printing in `src/lib/receipt/shiftReport.ts` through the same renderer and transport as a receipt (FR-082)

### Tests for User Story 7

- [X] T222 [P] [US7] Layer 1 spec `tests/e2e/us7-shift-report.spec.ts` — figures against the seeded fixture day, cash and bank never merged (SC-012, SC-023)
- [X] T223 [P] [US7] Layer 1 spec `tests/e2e/us7-daily-and-product.spec.ts` — three distinct lines, per-account breakout, date selection recalculating (FR-085, FR-087)
- [X] T224 [P] [US7] Layer 1 spec `tests/e2e/us7-zero-state.spec.ts` — a period with no sales and a shift where everything was voided both render designed zero states (SC-025)
- [X] T225 [P] [US7] Layer 1 spec `tests/e2e/us7-cashier-scope.spec.ts` — a cashier reaches zero shift reports other than their current or just-closed shift, by any route, with no picker offered (SC-009a)
- [X] T226 [P] [US7] Layer 1 spec `tests/e2e/us7-read-only.spec.ts` — no report action modifies any stored record (FR-089)
- [X] T227 [US7] Screenshot critique of all three report screens at both viewports, appended to `design-plan-002.md` §C.4
- [X] T228 [US7] Verify `pnpm build`, `pnpm test`, `pnpm test:e2e`, and `cargo build` all pass

**Checkpoint**: All seven stories complete.

---

## Phase 10: Polish & Cross-Cutting Concerns

**Purpose**: The cross-cutting requirements FR-093 … FR-100 verified across every screen the
feature added, as tests rather than by inspection (design-plan-002.md §2).

**The screen registry.** T229–T234 are six checks that each have to run across every screen.
Written per-spec that would be six lists, and the next screen added would join four of them. So
the screens are enumerated **once**, in `tests/e2e/helpers/screens.ts` (29 entries), and the six
specs iterate it. Each entry drives the real controls to reach its screen — a registry that
mounted components directly would let a screen pass all six checks in a state the application
never puts it in, which matters most for the interruption screens where the surrounding frame is
the thing under test. The count guard at the foot of `viewport-fit-002.spec.ts` fails if an entry
is ever dropped, so a broken navigation step cannot make all six specs quietly assert nothing.

- [X] T229 [P] Extend `tests/e2e/viewport-fit.spec.ts` to every new screen — no clipping or horizontal scroll at 1366×768 and 1920×1080 (FR-097, SC-027) — added as `viewport-fit-002.spec.ts`. Asserted structurally rather than against a per-screen region list: no horizontal document scroll, no rendered element crossing the inline edge, and nothing scrollable on the inline axis
- [X] T230 [P] Extend `tests/e2e/touch-targets.spec.ts` to every new screen — cards ≥ 90px, primary buttons ≥ 60px, a keypad on every numeric input (FR-096, SC-028) — added as `touch-targets-002.spec.ts`. Three floors read from their tokens, never written as numbers. **Correction to the task's wording**: the shift and day lists are list *entries* at `--size-line-block` (76px), not cards at `--size-touch-card` (90px) — that token sits deliberately between the action and card floors, so they are held to their own token. The keypad half is asserted structurally: zero `type="number"` / `inputmode` / `pattern` inputs anywhere, because a numeric field is a way to enter money that bypasses the pad, and the pad is where FR-093b is enforced
- [X] T231 [P] Add `tests/e2e/text-labels.spec.ts` asserting zero icon-only controls across every screen the feature added (FR-098, SC-029) — an `aria-label` alone does not count as a label, because FR-098 is about what the cashier can see. Includes a self-test of the symbol/word predicate, since an over-broad regex would make every screen pass silently
- [X] T232 [P] Extend `tests/e2e/western-digits.spec.ts` to every new screen — amounts, times, and reference numbers LTR in Western digits, and **zero decimal separators in any monetary input or display** (FR-095, FR-093b, SC-012a) — added as `western-digits-002.spec.ts`. The banned characters are `.` and `٫` only: `formatSDG` groups thousands with `,` by hand (deliberately, to avoid `toLocaleString`'s Arabic-Indic digits), so `12,500 ج.س` is a correct whole-pound figure. Also asserts no separator key on any pad, and that every figure's numeral is an isolated LTR `<bdi>` run
- [X] T233 [P] Extend `tests/e2e/focus-and-motion.spec.ts` and `tests/e2e/no-load-motion.spec.ts` to every new screen — visible keyboard focus, `prefers-reduced-motion` respected, and no layout shift as data loads (FR-099) — added as `focus-and-motion-002.spec.ts`. Focus is asserted by TABBING, not `.focus()`, because `:focus-visible` is exactly the rule that distinguishes them. The layout-shift half snapshots every landmark's geometry twice a second apart and requires them identical
- [X] T234 [P] Add an RTL and logical-property audit spec over every screen the feature added, backing the ESLint `no-physical-direction` rule with a rendered check (Constitution X) — added as `rtl-logical.spec.ts`. Three things the lint rule reads text and cannot see: **(1)** the only element that may run LTR is a `<bdi>` — the codebase's single sanctioned isolation mechanism, which makes this stronger than allowing anything tagged as a figure; **(2)** no physical direction in an inline `style` attribute, which catches a value assembled at runtime that the rule never saw as a literal; **(3)** the frame's start edge measured geometrically, which is the one mirror-image bug every other assertion here would pass
- [X] T235 Confirm `pnpm check:tokens` reports zero hardcoded colour, font size, or spacing values across every new screen, with an empty allowlist (FR-094, SC-026) — **69 files scanned, 0 hardcoded values, `ALLOWLIST = []`**
- [X] T236 Confirm `pnpm check:no-delete` reports zero `DELETE FROM` under `src-tauri/`, with backup retention using `std::fs` only (FR-025, SC-006) — **26 files scanned, 0 destructive statements.** Retention unlinks files via `std::fs::remove_file` and touches no rows
- [ ] T237 Verify every capability with the machine disconnected from all networks, the network printer transport on the local network excepted, and record the result in `specs/002-pos-core-operations/quickstart.md` (FR-100, SC-030) — **static half VERIFIED, physical half OUTSTANDING.** The source audit is recorded in quickstart.md *Offline verification*: the only network API in the tree is `print/transport/network.rs` (`TcpStream`, port 9100), which is FR-100's documented exception; zero network APIs in the frontend, zero absolute URLs, zero remote assets — both font families are bundled `.woff2` and `index.html` inlines its favicon as `data:`. So no code path *can* reach the internet. What remains needs the machine with every adapter disabled, because an OS- or WebView2-level stall is not observable from source; the eleven-row procedure is in quickstart.md
- [X] T238 Update `CLAUDE.md` and `specs/002-pos-core-operations/quickstart.md` for anything that moved during implementation — quickstart gained *The cross-cutting specs and the screen registry*, *Offline verification*, and *Restore rehearsal sign-off*; `CLAUDE.md` gained the registry rule, the `<bdi>` rule, and the thousands-vs-decimal separator distinction
- [ ] T239 Final restore rehearsal against a real backup, signed off before handover (FR-012, SC-003, Principle XV) — **OUTSTANDING, and it must be.** Principle XV is explicit that a procedure never run is not a procedure, so this cannot be discharged from a test suite. The six-step rehearsal and its sign-off table are in quickstart.md; `backup.rs`'s `cargo test` coverage of the backup, retention, and unavailable-path behaviour is the foundation, not the rehearsal
- [ ] T240 Final gate: `pnpm build`, `pnpm test`, `pnpm test:e2e`, `pnpm test:e2e:app`, and `cargo test --manifest-path src-tauri/Cargo.toml` all pass

**Checkpoint**: T229–T236 and T238 complete. Three tasks remain open, all of them requiring
hardware or a human signature rather than code: **T204** (printer, both connection modes),
**T237** (the disconnected machine), and **T239** (the restore rehearsal). T240's `test:e2e:app`
leg needs a release build on that same machine. None of the four can honestly be closed from
this environment, and quickstart.md carries an executable procedure and a sign-off table for
each.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: no dependencies.
- **Foundational (Phase 2)**: depends on Setup. **Blocks every user story.** The minor-unit
  correction (T011–T016) blocks anything that persists a price, which is every story from US2.
- **User Stories (Phases 3–9)**: **strictly ordered by dependency, not merely by priority.**
  spec.md Overview is explicit: "A story is not a slice that can be reordered — Story 4
  cannot be built before Story 3, because a shift records the user who opened it." Do not
  parallelise across stories.
- **Polish (Phase 10)**: depends on every story being complete, because each check runs across
  every screen the feature added.

### User Story Dependencies

| Story | Depends on | Why |
|---|---|---|
| US1 | Foundational | The schema and the IPC boundary |
| US2 | US1 | Writes to tables the migration created; the till reads through US1's commands |
| US3 | US1 (PIN hashing), US2 | Every financial record from US4 on must name a user |
| US4 | US3 | A shift records the user who opened it (FR-038) |
| US5 | US4 | Every order belongs to exactly one shift (FR-041) |
| US6 | US5 | A print job references a committed order (FR-075) |
| US7 | US5, US6 | Reports read committed sales; the shift report prints through US6's path (FR-082) |

### Within Each Story

- The design gate (where one falls) precedes all component code — a hard stop, not a formality.
- Unit tests for money, shift, and order state precede their implementation (Constitution XIV).
- Rust commands precede the `ipc.ts` functions, which precede the screens that call them.
- Screenshot critique follows the build and precedes reporting the story done.

### Parallel Opportunities

Within a story, `[P]` tasks touch different files and can run together. The largest clusters:

- **Foundational**: T011/T012 (two test files), then T017 with T026/T027 after T019 lands.
- **US1**: T038/T039 (auth) alongside T044 (settings) and T049 (list_backups); the five test
  specs T062–T067 all run in parallel once their screens exist.
- **US2**: T072/T073/T074 (categories), T076/T077 (items), T080/T081/T082 (bank accounts) are
  three independent command groups in three files; T093–T096 run together.
- **US6**: T179/T180/T182/T183 are four independent renderer modules; T185/T186 and T188 are
  independent of the trait's consumers.
- **US7**: T207/T208/T209 are three independent report commands; T222–T226 run together.
- **Polish**: T229–T234 are six independent spec files.

---

## Parallel Example: User Story 2

```bash
# The three command groups are three separate Rust modules:
Task: "Implement save_category in src-tauri/src/domain/menu.rs"
Task: "Implement list_bank_accounts in src-tauri/src/domain/banking.rs"
Task: "Implement store_image in src-tauri/src/domain/images.rs"

# Once the screens exist, the four layer 1 specs are four separate files:
Task: "Layer 1 spec tests/e2e/us2-categories.spec.ts"
Task: "Layer 1 spec tests/e2e/us2-items.spec.ts"
Task: "Layer 1 spec tests/e2e/us2-bank-accounts.spec.ts"
Task: "Layer 1 spec tests/e2e/us2-deactivation.spec.ts"
```

---

## Implementation Strategy

### MVP: Phases 1–3 (T001–T071)

Setup, Foundational, and User Story 1. At T071 the application creates its database, applies
migrations, walks an operator through the first-run wizard, backs itself up on a day boundary,
restores from a verified procedure, and renders the till from stored data. **Stop and validate
here** — it is the only point in this feature where the data foundation can still be reshaped
cheaply.

### Incremental Delivery

Each phase after 3 leaves the application in a working state and is independently
demonstrable, per spec.md's Overview. Natural demonstration points:

1. **T071** — a machine that persists and backs up (MVP).
2. **T098** — a real menu on the till.
3. **T123** — staff sign in and roles hold.
4. **T143** — shifts open, run, and reconcile.
5. **T177** — **the system sells.** The largest single jump in value.
6. **T205** — sales produce paper.
7. **T228** — the owner gets their figures.

### Sequencing note

The three design gates (T033, T037, T147) are the only tasks in this list that cannot be
worked around by an implementer. T033 and T037 both sit in front of User Story 1, so the
feature's first component code is further from its first task than the phase numbering
suggests. Plan for that rather than discovering it.

---

## Notes

- `[P]` = different files, no dependency on an incomplete task.
- Money is `formatSDG` / `<Amount>` only; one minor unit is one whole pound after T013.
- Logical directional properties only — ESLint fails the build on a physical one.
- `@tauri-apps/api` is imported by `src/lib/ipc.ts` and nothing else, after T004 and T022.
- No command takes an SQL string. Every transaction opens and closes inside one Rust command.
- Commit after each task or logical group. Stop at any checkpoint to validate the story.
