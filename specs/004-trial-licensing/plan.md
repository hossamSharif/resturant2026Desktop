# Implementation Plan: Free Trial and Offline Activation

**Branch**: `004-trial-licensing` | **Date**: 2026-08-26 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `/specs/004-trial-licensing/spec.md`

## Summary

Six decisions carry the technical shape of this feature.

1. **The application never connects.** The exchange is a request code displayed
   on screen, carried to the vendor on a person's phone, and an activation code
   dictated back. Principle I is untouched, and no HTTP client, mail client, or
   socket enters the dependency tree. This is the decision every other one
   follows from.

2. **The vendor holds the key; the application only verifies.** `activation =
   HMAC-SHA256(KEY, request || ":" || years)`. The application recomputes and
   compares. It never stores a correct answer, so there is nothing in `pos.db`
   worth reading. See [research.md](./research.md) R2.

3. **Licence state lives in its own tables, not in `settings`.** `get_settings`
   returns every row to the webview and `set_setting` writes by key
   (`src-tauri/src/domain/settings.rs:39-135`). Neither shape is acceptable for
   state the interface must never write. Two new tables, one migration.

4. **The counter increments inside the commit transaction.** Between the
   `payments` insert and `transaction.commit()` in `commit_in`
   (`src-tauri/src/domain/orders.rs:407-430`). A sale and its consumption of a
   free order succeed or fail together, which is FR-002 and FR-003 in one line
   of placement.

5. **The block is a till interruption, not a third full-screen takeover.**
   `src/screens/FirstRunScreen.tsx:13-26` records that first-run and sign-in are
   the only two, and that a third "should be treated as a signal rather than a
   request." The licence surface occupies the item grid while the header and
   navigation rail stand, exactly as shift, payout, discount and void already do.

6. **State is anchored outside the database and dates are high-watered.** A
   signed registry record defeats reinstall-to-reset; a recorded latest-seen date
   defeats a backwards clock. Neither ever locks the application — a bad anchor
   is disregarded and a bad clock is disregarded. See R4 and R5.

## Technical Context

**Language/Version**: Rust (2021 edition, Tauri v2) and TypeScript 5 / React 19
**Primary Dependencies**: adds `hmac = "0.12"` and `sha2 = "0.10"`; adds the
`Win32_System_Registry` feature to the existing `windows = "0.58"`. No frontend
dependency is added.
**Storage**: SQLite via `rusqlite`, one new forward-only migration
(`002_licence.sql`), plus one signed value under `HKCU\Software\com.resturant2026.till`
**Testing**: `cargo test` for the derivations, the transaction behaviour, and the
anchor merge, written before the implementation; Playwright layer-1 against the
Vite dev server with `invoke` mocked, chromium only
**Target Platform**: Windows 10/11 x64 with WebView2
**Project Type**: Tauri desktop, single terminal
**Performance Goals**: licence evaluation adds no perceptible time to a commit;
the request code is derived on demand, not cached
**Constraints**: no network of any kind; no change to any existing command
signature, table, or financial calculation; every added surface holds at
1366x768 and 1920x1080
**Scale/Scope**: one machine, one licence, two new tables, two new commands,
four new components, four new screen-registry entries
**State management**: none added. Licence state is fetched in `App.tsx`'s
existing `start()` sequence and refreshed through a callback beside the existing
`refreshShift()`, following `src/App.tsx:199-237`.
**Unknowns**: none. The vendor's WhatsApp number (`+249 92 300 7930`) and email
are set in `VENDOR` in `LicenceGate.tsx`, in one place.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

Evaluated against `.specify/memory/constitution.md` v1.2.0.
Initial evaluation: PASS. Post-Phase-1 re-evaluation: PASS.

| # | Gate | Status |
|---|------|--------|
| I | Offline-only; no network/telemetry dependency; single terminal, single SQLite file; `rusqlite` in Rust, domain-level commands across IPC, no SQL from the frontend | **PASS** — the defining constraint of this feature. Zero network calls; the request code is carried by the shop's phone. Registry access is local I/O. Two domain-level commands, `get_licence_state` and `activate_licence`; no SQL crosses IPC. |
| II | All money as integer minor units; formatting only at presentation boundary | **N/A** — this feature handles no money. |
| III | `orders` / `order_items` / `payments` append-only; voids are new rows with actor + reason | **PASS** — no sales table is read or written except the counter increment, which writes to `licence`. `licence_activations` is insert-only. `licence` is mutable operational state of the same class as `settings`, not a sales record. |
| IV | `order_items` carries snapshots; no financial joins to `items` | **N/A** — no order item is read or written. |
| V | `payments` many-to-one to `orders`; cash and bank reported separately | **N/A** — no payment is read or written. |
| VI | Every order bound to an open shift; bank payments excluded from drawer reconciliation | **PASS** — the licence guard is placed *after* the shift-open check in `commit_in`, so shift integrity is evaluated first and the ordering of refusals is unchanged. Shift open, payout and close remain permitted while blocked (FR-013), so no drawer is ever left unreconciled by this feature. |
| VII | Argon2id PIN, rate-limited; admin/cashier roles; acting `user_id` on every financial mutation | **PASS** — activation reuses `authorize_admin` and re-verifies the authorizer server-side with the existing `is_active_admin` helper (`src-tauri/src/domain/orders.rs:440`). The five-attempt / sixty-second lock on wrong codes mirrors the PIN policy. Every activation records the authorizing administrator. |
| VIII | Order-level discounts only; over-threshold requires admin PIN; gross/discount/net reported separately | **N/A** — no discount is touched. The admin-PIN pattern is reused, not modified. |
| IX | Single canvas renderer for preview and print; printing decoupled from and after commit | **PASS** — nothing is printed. The licence guard runs before commit and therefore before the print path is reached, leaving the decoupling intact. |
| X | RTL default; CSS logical properties only; bundled Arabic font; numerals LTR | **PASS** — every added surface uses logical properties only, enforced by the build. Both codes, the remaining count, the day count and the expiry date render inside `<Ltr>` (`src/components/Amount.tsx:67-80`), which `tests/e2e/rtl-logical.spec.ts` asserts is the only LTR island in the tree. |
| XI | Every screen assigned to a register. Till (XI-a): cards ≥ 90px, primary buttons ≥ 60px, on-screen keypad for every numeric input. Admin (XI-b): reference density permitted. Both: text label on every control, no clipping at 1366×768 and 1920×1080 | **PASS** — the licence surface, its activation entry and the trial notice are **till** screens ("a screen in doubt is a till screen"); the settings licence section is **admin**. Code entry is twelve digits on the existing on-screen keypad, which is why the codes are digits. Every control carries a word. All four registry entries are covered by `viewport-fit-002.spec.ts`. |
| XII | Images as files (filename in DB), WebP ≤ 400×400; no-image tile is a designed state | **N/A** — no image is added. |
| XIII | UI work loads `frontend-design`; second pass critiques divergence from the `design-brief.md` reference; no hardcoded colour/size/radius/shadow/spacing; completion requires a written itemised comparison against the reference | **PASS on condition** — the `frontend-design` skill is loaded and a token plan produced **before** any of the four components is written (task T017 gates T018–T021), and the story closes with a written itemised comparison at `comparisons/story-N-comparison.md`. `specs/003-visual-redesign/exclusions.md` is frozen and governs 003 only; it is neither appended to nor consulted here. |
| XIV | Unit tests written first for money/shift/state machine; Playwright screenshot critique; `pnpm build` + `cargo build` | **PASS** — the code derivations are the arithmetic core of this feature and their vectors are written first (T004 precedes T005). Playwright screenshots are captured and critiqued per story. Both build gates run before any task is marked complete. |
| XV | Nightly backup retained 30 days; forward-only versioned migrations | **PASS** — `002_licence.sql` is a new file appended to the `MIGRATIONS` const; `001_initial.sql` is not edited. The backup path is untouched, and backups remain permitted while blocked (FR-013). |
| XVI | Contains nothing from the v1 out-of-scope list | **PASS** — licensing appears nowhere on that list. Nothing here is multi-terminal, LAN, or cloud: one machine, one licence, no connection. |

## Project Structure

### Documentation (this feature)

```
specs/004-trial-licensing/
├── spec.md
├── plan.md              ← this file
├── research.md
├── data-model.md
├── quickstart.md
├── tasks.md
├── contracts/
│   └── commands.md
├── checklists/
│   └── requirements.md
└── comparisons/         ← Article XIII written comparisons, one per UI story
```

### Source Code (repository root)

```
src-tauri/
├── Cargo.toml                  M  + hmac, sha2, Win32_System_Registry
├── build.rs                    M  + LICENCE_SECRET injection
├── migrations/
│   └── 002_licence.sql         A
└── src/
    ├── lib.rs                  M  + 2 commands in generate_handler!
    ├── error.rs                M  + LicenceRequired kind
    ├── db/
    │   ├── migrations.rs       M  + one MIGRATIONS entry
    │   └── anchor.rs           A  signed registry record
    └── domain/
        ├── mod.rs              M  + pub mod licence
        ├── licence.rs          A  derivations, state, activation, guard
        └── orders.rs           M  guard + counter inside commit_in

src/
├── App.tsx                     M  fetch + refresh + banner mount
├── lib/
│   ├── ipc.ts                  M  + LicenceState, 2 commands, error kind
│   └── devIpc.ts               M  + 2 handlers
├── components/
│   ├── LicenceGate.tsx         A  the interruption slab
│   ├── TrialChip.tsx           A  the remaining-orders indicator
│   └── LicenceBanner.tsx       A  the expiry notice strip
└── screens/
    ├── TillScreen.tsx          M  + 'licence' interruption, refusal branch
    └── SettingsScreen.tsx      M  + licence group

scripts/
└── licence-tool.mjs            A  the vendor code generator

tests/
├── e2e/
│   ├── helpers/screens.ts      M  + 4 registry entries
│   ├── helpers/mockIpc.ts      M  + licence seed fields
│   └── us8-licensing.spec.ts   A
└── fixtures/licence-vectors.json  A  shared Rust/JS derivation vectors
```

**Structure Decision**: the existing Tauri layout is unchanged. The one new
module boundary is `src-tauri/src/db/anchor.rs`, which sits beside `paths.rs` and
`backup.rs` because like them it is the application touching the machine rather
than the database.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|---|---|---|
| Two new crates, `hmac` and `sha2` | Offline verification requires a keyed MAC and a hash. Nothing in the tree provides either — `argon2` exposes only password hashing, and a hand-rolled HMAC over a hand-rolled SHA-256 would be a security-critical reimplementation of two of the most widely-audited primitives in the ecosystem. | Reusing `argon2` was considered. It is a password KDF, deliberately slow, and produces no MAC. Using it as one would be a misuse with worse properties than the correct primitive. Both crates are RustCrypto, the same family and maintainers as the existing `argon2` dependency. |
| Writing state outside the application data directory, into `HKCU` | Without it, uninstalling and reinstalling grants an unlimited number of free trials, which defeats the whole feature. The database is the only current state and it is trivially deletable. | Database-only storage was the alternative and gives a fresh trial for two clicks. Multiple redundant hidden markers were also rejected: every additional location adds a way for a disk restore or a machine repair to produce a disagreement, and locking on disagreement eventually locks out a paying shop. One anchor, one merge rule, no lock. |
| The signing key is compiled into the shipped binary | Verification happens with no network, so the machine must hold the key. There is no construction that verifies offline without it. | An online licence server is the only real fix and Principle I forbids it permanently. Obfuscating the constant raises the effort without changing the outcome and is listed Out of Scope. This is documented in research.md R3 as an accepted weakness, not an oversight: the threat model is a shop copying the application to a second till, not a reverse engineer. |
| A first refusal that is not a data or authorization failure | The interface must distinguish a licence refusal from every other refusal so it can open the licence surface rather than show a generic message (FR-011). | Reusing `Conflict` was the alternative. It would force the frontend to match on Arabic message text to tell a licence block from an unpaid-order conflict, which is a defect waiting to happen the first time the copy is edited. `LicenceRequired` is one additive variant on a typed enum the frontend already exhaustively branches on. |
