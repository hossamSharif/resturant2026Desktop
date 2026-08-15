# Implementation Plan: POS Core Operations

**Branch**: `002-pos-core-operations` | **Date**: 2026-08-15 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `/specs/002-pos-core-operations/spec.md`, technical direction from `docs/plan002.md`

## Summary

Feature 001 delivered a presentational till screen over fixture data. This
feature makes the application real: persistence, menu and user management,
shifts, selling, printing, and reports, across seven dependency-ordered stories
and 100 functional requirements.

Four decisions carry the technical shape, and all four were settled before any
task list exists:

**1. The database lives in Rust.** Constitution Principle I named
`tauri-plugin-sql`, and that is the wrong tool here. FR-058 requires the order,
its lines, its discount, and its payment to commit in one atomic transaction,
with FR-059 assigning the order number *inside* that transaction. Orchestrating
a multi-statement transaction from JavaScript across the IPC boundary means a
crashed or reloaded webview can strand it open. FR-029's Argon2id belongs in
Rust regardless. **The constitution was amended to v1.1.0 before this plan was
written** — `rusqlite` in the Rust layer, domain-level commands, no SQL from the
frontend. Raised as an amendment rather than deviated from silently, per the
Governance section.

**2. The whole schema is built in migration 001.** Not table by table.
Principles II through V describe row shapes that cannot be retrofitted, and
there is no production data to migrate, so the cost that normally justifies
incremental schema is zero. Six schema decisions the requirements *force* —
`business_date` alongside `shift_id`, non-autoincrement order numbers, derived
void status behind `v_active_orders`, a partial unique index for the one open
shift, local timestamps, and a build-failing ban on `DELETE` — are recorded with
their reasoning in [data-model.md](./data-model.md).

**3. The canvas lives in the webview; Rust is transport only.** FR-067 makes one
renderer the source of both preview and print and FR-069 puts Arabic shaping in
it, so the canvas belongs where the text engine is. TypeScript renders,
thresholds, and packs the ESC/POS raster; Rust prepends `GS v 0` and transmits.
That keeps the native layer unit-testable against a byte fixture and keeps an
image decoder out of it.

**4. Twelve screens, three design passes.** Principle XIII binds on every new
screen. Twelve two-pass cycles is not a good use of the process, so the screens
are batched into three passes — administrative list-and-form, modal and
interruption, report presentation — each producing a pattern its screens
instantiate, and **each carrying its own approval gate** so Story 2 is not
blocked waiting on report design.

Two things `docs/plan002.md` got wrong about the existing codebase are corrected
in [Deviations](#deviations-from-docsplan002md) below, and both land in Story 1.

## Technical Context

**Language/Version**: TypeScript 5.9 (`strict`, `noUncheckedIndexedAccess`), React 19; Rust stable (edition 2021, MSRV 1.77.2) — now load-bearing, not a shell
**Primary Dependencies**: Tauri v2. New Rust: `rusqlite` (bundled), `argon2`, `serde`/`serde_json`, `chrono`, `thiserror`, `windows` (`Win32_Graphics_Printing`, Windows-only). New TS: `@tauri-apps/api` — the only addition, imported from exactly one module
**Storage**: One SQLite file in the app data directory, WAL, `synchronous = FULL`, owned by Rust and never exposed to the webview. Item images and the logo as WebP files beside it; filenames only in the database (Principle XII)
**Testing**: Vitest (pure logic) · Playwright layer 1 (dev server, IPC mocked, chromium, existing 1366×768 and 1920×1080 projects) · Playwright layer 2 (built app over WebView2 CDP, four cases) · `cargo test`
**Target Platform**: Windows 10/11 64-bit, WebView2. The USB print path is Windows-only and compiles to an `UnsupportedTransport` stub elsewhere so the rest still tests off-platform
**Project Type**: Desktop application (Tauri v2), frontend + native layer
**Performance Goals**: A cash sale from first item tap to committed sale in under 30 seconds by touch alone (SC-013); no layout shift as data loads (FR-099) — new work, since every screen here renders from an `await invoke` rather than a synchronous fixture import
**Constraints**: Permanently offline (FR-100, SC-030) — the only socket in the application is the network printer transport on the local network. RTL from the root, logical properties only. Item cards ≥ 90px, primary buttons ≥ 60px, on-screen keypad for every numeric input. No horizontal scroll at 1366×768. Money is integer minor units, one unit = one whole pound
**Scale/Scope**: ~12 new screens, 13 tables + 1 view, 37 Rust commands, 7 user stories

**State management**: React `useReducer` continues for order state. Server state
(menu, users, shifts) is fetched per screen through `src/lib/ipc.ts`; no query
library and no store. One terminal, one user, and a menu that changes weekly do
not justify a cache layer.

**Unknowns**: none remaining. All four are resolved in
[research.md](./research.md).

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

Evaluated against `.specify/memory/constitution.md` **v1.1.0**.
**Initial evaluation: PASS. Post-Phase-1 re-evaluation: PASS.** No entries in
Complexity Tracking.

Initial evaluation was performed against v1.0.0 and **Gate I failed** — the
constitution named `tauri-plugin-sql`, which cannot satisfy FR-058. That failure
was resolved by amending the constitution to v1.1.0 *before* Phase 0, not by
recording a deviation. Everything below is evaluated against the amended text.

Unlike feature 001, no gate here is N/A. Every principle binds.

| # | Gate | Status |
|---|------|--------|
| I | Offline-only; no network/telemetry dependency; single terminal, single SQLite file; `rusqlite` in Rust, domain-level commands across IPC, no SQL from the frontend | **PASS** — v1.1.0 amendment adopted. `contracts/commands.md` is domain-level throughout with no command taking an SQL string; every transaction opens and closes inside one Rust command. The only socket in the application is the network printer transport, on the local network (SC-030). No telemetry, no CDN, fonts already self-hosted. |
| II | All money as integer minor units; formatting only at presentation boundary | **PASS** — `INTEGER` minor units in every table, `i64` across IPC, `number` in TS. `formatSDG` stays the only formatter and `<Amount>` the only renderer. **See Deviation 1**: the minor unit is corrected from piastre to whole pound in Story 1, per FR-093a, before anything persists a price. |
| III | `orders` / `order_items` / `payments` append-only; voids are new rows with actor + reason | **PASS** — structurally, not by discipline. There is **no `status` column on `orders`**; voids are a separate table with `voided_by_user_id`, `voided_at`, and `reason`, and `UNIQUE(order_id)` makes a double void a constraint violation (FR-066). `scripts/check-no-delete.mjs` fails the build on `DELETE FROM` anywhere in `src-tauri` (SC-006). |
| IV | `order_items` carries `name_at_sale`, `unit_price_at_sale`, `category_name_at_sale`; no financial joins to `items` | **PASS** — all three columns present and `NOT NULL`. `commit_order` takes the snapshots from the caller, so the price cannot shift between building and settling. `item_id` survives only for the product report's quantity grouping, which is not money. This is also what lets `print_jobs` store a reference rather than a bitmap (SC-022). |
| V | `payments` many-to-one to `orders`; cash and bank reported separately | **PASS** — `payments` is a separate table keyed to `order_id` with no uniqueness, permitting several rows from day one though the interface records one. A `CHECK` enforces that a bank payment names both an account and a reference (FR-054). `verified_at` exists and is unused (FR-056). Cash and per-account bank figures stay separate in every report (FR-047, FR-088). |
| VI | Every order bound to an open shift; bank payments excluded from drawer reconciliation | **PASS** — `orders.shift_id` is `NOT NULL` with an FK, and `commit_order` verifies the shift is open. One open shift is a **partial unique index**, not an application check, so there is no window between read and write (FR-039). Expected cash and variance are **derived in `shift_report`, never stored** — Principle VI defines them as a formula. `cash_sales` sums `method='cash'` over `v_active_orders` only (FR-046, SC-012). |
| VII | Argon2id PIN, rate-limited; admin/cashier roles; acting `user_id` on every financial mutation | **PASS** — Argon2id parameters fixed in `research.md` §1, stored as a PHC string. Lockout is **persisted on `users`** so a restart does not clear it, and is **per user** (FR-031). Role checks are enforced in the Rust commands, not only by hiding routes — FR-035 says "not reachable by any alternative route", and the IPC surface is one. Every mutating command takes `user_id` (FR-037, SC-010). |
| VIII | Order-level discounts only; over-threshold requires admin PIN; gross/discount/net reported separately | **PASS** — discount columns are on `orders`; `order_items` has none, so line-level discounts are unrepresentable. `commit_order` **re-checks the threshold in Rust** rather than trusting the frontend, or the authorization would be advisory (SC-016). `discount_authorized_by_user_id` records the authorizer (FR-052). `CHECK (total_minor >= 0)` (FR-053). Gross, discounts, net are three distinct lines (FR-087). |
| IX | Single canvas renderer for preview and print; printing decoupled from and after commit | **PASS** — one renderer in `src/lib/receipt/`; preview is the same canvas scaled, before thresholding, so SC-019 is structural. Printing is a **separate command called after `commit_order` returns** (FR-075); `PrinterUnreachable` sets `print_jobs.state` and touches nothing financial (FR-076). Arabic is rendered as image, never as printer text (FR-069). |
| X | RTL default; CSS logical properties only; bundled Arabic font; numerals LTR | **PASS** — inherited from feature 001 and unchanged: `dir="rtl"` set once in `index.html`, three self-hosted OFL faces, and the ESLint `no-physical-direction` rule that makes a physical property a build failure rather than a review note. Amounts run LTR via `<Amount>`'s `<bdi>`; Western digits asserted by regex over `textContent`. |
| XI | Cards ≥ 90px, primary buttons ≥ 60px; on-screen keypad for every numeric input | **PASS** — touch tokens already exist (`--size-touch-card`, `--size-touch-action`, `--size-touch-key`). The existing `Keypad`/`FloatingKeypad` are **extracted rather than rebuilt** and gain a digits-only PIN mode. **No money input anywhere offers a decimal separator** (FR-093b, SC-012a) — one minor unit is one whole pound, so there is nothing to separate. |
| XII | Images as files (filename in DB), WebP ≤ 400×400; no-image tile is a designed state | **PASS** — `store_image` resizes, encodes WebP, writes to the app data directory, and returns a filename; `items.image_filename` holds that and nothing else (SC-005). The logo goes through the same path. The image-less card is feature 001's designed category-coloured tile, covering ~⅓ of the menu. `print_jobs` stores a reference, never a bitmap. |
| XIII | UI work loads `frontend-design`, two-pass token plan, derives from `design-brief.md` | **PASS** — enforced as three hard stops. `design-plan-002.md` carries a status table with one gate per batched pass; no component code for a pass may be written until its line reads APPROVED. Batching into three is a judgement about how the process is applied, not a reduction of it: each pass runs the full plan → written critique → revision → approval sequence, and each ends with a screenshot critique. |
| XIV | Unit tests written first for money/shift/state machine; Playwright screenshot critique; `pnpm build` + `cargo build` | **PASS** — Vitest for `formatSDG`, the order reducer, discount rounding (FR-050), and expected-cash arithmetic (FR-043), written before their implementations. Layer 1 Playwright stays the primary loop, chromium, both viewports. `cargo test` covers Argon2id, lockout, ESC/POS bytes, migrations, and the SC-018 rollback. Both builds gate every task. |
| XV | Nightly backup retained 30 days; forward-only versioned migrations | **PASS** — `rusqlite::backup::Backup` for a consistent copy while running. The trigger is a **day-boundary check**, not a scheduler, run at launch, shift close, and a nightly timer, because the machine is routinely off overnight (FR-009a, SC-002a). One file per calendar date, 30-day retention by filename. An unwritable destination warns and returns cleanly (FR-013). Migrations are numbered files applied forward-only; an applied file is never edited (FR-002). Restore is documented **and rehearsed before handover** in `quickstart.md` (FR-012, SC-003). |
| XVI | Contains nothing from the v1 out-of-scope list | **PASS** — no tables or floor plan, no customer accounts, no inventory depletion, no KDS, no multi-terminal or LAN between terminals, no cloud sync, no loyalty, no online ordering, no suppliers, no line-level discounts (unrepresentable in the schema), no verification workflow (`verified_at` exists unused), no split payments in the interface (schema only, per Principle V), no refunds as an interface capability, no held orders (FR-045a), no report export (FR-092), no item sizes or variants (FR-026). |

## Project Structure

### Documentation (this feature)

```text
specs/002-pos-core-operations/
├── plan.md               # This file
├── spec.md               # Feature specification
├── research.md           # Phase 0 — Argon2id, Windows raw print, backup API, WebView2 CDP
├── data-model.md         # Phase 1 — the full schema, the six forced decisions
├── contracts/
│   └── commands.md       # Phase 1 — the whole IPC surface, 37 commands
├── design-plan-002.md    # The Principle XIII gates: three passes, three status lines
├── quickstart.md         # Phase 1 — dev, both test layers, check scripts, restore procedure
├── checklists/
└── tasks.md              # Phase 2 output (/speckit-tasks — NOT created by /speckit-plan)
```

### Source Code (repository root)

```text
src/
├── lib/
│   ├── ipc.ts                 # THE only importer of @tauri-apps/api (new)
│   ├── money.ts               # formatSDG — minor unit corrected to the pound
│   ├── orderReducer.ts        # order + payment state
│   ├── categoryStyle.ts       # needs a fallback for administrator-created categories
│   └── receipt/               # canvas render → threshold → raster pack (new)
├── fixtures/                  # RETAINED as layer 1's mock (FR-015)
├── components/                # existing 19, plus the shared auth prompt and the
│                              #   extracted keypad
└── screens/
    ├── TillScreen.tsx         # now reads stored data (FR-014)
    └── …                      # ~12 new, behind their design-pass gates

src-tauri/
├── migrations/
│   └── 001_initial.sql        # the complete schema (data-model.md)
└── src/
    ├── main.rs                # thin; delegates to lib.rs
    ├── lib.rs                 # builder, managed state, command registration
    ├── error.rs               # the typed error enum crossing IPC
    ├── auth.rs                # Argon2id, persisted per-user lockout
    ├── db/{mod,migrations,backup}.rs
    ├── domain/                # one module per command group; transactions live here
    └── print/
        ├── escpos.rs          # GS v 0 header, drawer kick — fixture-tested
        └── transport/{mod,network,usb}.rs

scripts/
├── check-tokens.mjs           # FR-007 enforcement (existing)
└── check-no-delete.mjs        # SC-006 enforcement (new)

tests/
├── unit/                      # Vitest
├── e2e/                       # layer 1 + helpers/mockIpc.ts
└── e2e-app/                   # layer 2 — WebView2 CDP, four cases
```

**Structure Decision**: the feature-001 layout holds — `src/` for React,
`src-tauri/` for Rust, components flat, tests split by kind. Two additions. The
Rust side gains a module tree, because a four-line `main.rs` cannot absorb 37
commands and the `domain/` boundary is where Principle I's "one transaction per
command" is visible. The test side gains `tests/e2e-app/`, kept separate from
`tests/e2e/` because layer 2 needs a release build first and must not be dragged
into the fast loop.

Components stay flat rather than foldered by feature. Feature 001 argued that
premature foldering is its own noise; with ~12 more screens that argument
weakens, and the reasonable trigger to revisit it is when a folder would have
more than a handful of files — a call for `/speckit-tasks`, not for this plan.

## Deviations from `docs/plan002.md`

Two, both found by reading the shipped code, and both flagged rather than
silently applied. Both land in Story 1.

### 1. `formatSDG` does change

`docs/plan002.md` states: *"`formatSDG` does not change. FR-093a fixes one minor
unit as one whole pound, so the existing formatter is already correct."*

That is not true of the code. Feature 001 treats the minor unit as a **piastre**:

- `src/lib/money.ts:14` — `const MINOR_UNITS_PER_POUND = 100`, divided at line 40
- `src/lib/orderReducer.ts:113` — `receivedMinor` multiplies the keypad entry by 100
- `src/fixtures/catalog.ts` — `priceMinor: 380_000` means 3,800 SDG
- `tests/unit/money.test.ts` — `formatSDG(50_000) === '500 ج.س'`

FR-093a says the stored integer **is** the pound. Left alone, SQLite persists
piastres while every requirement, report, and hand-calculated reconciliation
figure reasons in pounds — and SC-023 would reconcile against the wrong scale.

The correction: drop the constant from `money.ts` and `orderReducer.ts`, divide
every fixture price by 100, and rewrite the affected expectations in
`money.test.ts`, `fixtures.test.ts`, and `tests/e2e/helpers/seed.ts`. It must
happen **before any price is written to the database**.

### 2. There is no `invoke` to mock

`docs/plan002.md` describes layer 1 as *"Playwright against the dev server,
`invoke` mocked"*. There is nothing to mock yet: `@tauri-apps/api` is not in
`package.json`, `withGlobalTauri` is `false`, and the string `invoke` appears
nowhere in `src/` or `tests/`.

Story 1 builds the boundary rather than assuming it: `src/lib/ipc.ts` as the
single importer of `@tauri-apps/api`, held by an ESLint `no-restricted-imports`
rule beside the two existing `token-system` rules, with
`tests/e2e/helpers/mockIpc.ts` installing a `window.__POS_IPC__` handler table
via `page.addInitScript`.

## Complexity Tracking

> No Constitution Check violations against v1.1.0. This table is intentionally
> empty. The one gate that failed against v1.0.0 was resolved by amending the
> constitution before Phase 0, which the Governance section requires and which
> is recorded in that file's Sync Impact Report — not by a deviation here.

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| — | — | — |
