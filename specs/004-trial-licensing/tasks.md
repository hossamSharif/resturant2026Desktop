# Tasks — Free Trial and Offline Activation

**Feature**: `004-trial-licensing`
**Spec**: [spec.md](./spec.md) | **Plan**: [plan.md](./plan.md)

Gates carried from the Development Workflow section of the constitution:

- **G1** — failing unit tests first for the derivation arithmetic (T004 before T005)
- **G2** — `frontend-design` loaded and a token plan critiqued **before** any
  component is written (T020 before T021)
- **G3** — Playwright screenshots critiqued against `design-brief.md` per UI story
- **G4** — `pnpm build` and `cargo build` both pass before any task is complete
- **G5** — schema change is a new forward-only migration file

`[P]` marks tasks with no dependency on the task above them.

---

## Phase 0 — The key

- [x] **T001** Generate a licence key, write `.env`, and add `.env` to
  `.gitignore` **in that order**. Confirm `git status` never shows `.env`.
- [x] **T002** `src-tauri/build.rs`: read `LICENCE_SECRET` from the environment
  and emit it as a compile-time constant. Fall back to a documented development
  key in debug builds; **fail the build** in release when it is unset. Emit
  `cargo:rerun-if-env-changed=LICENCE_SECRET`.
- [x] **T003** `src-tauri/Cargo.toml`: add `hmac = "0.12"` and `sha2 = "0.10"`;
  add `Win32_System_Registry` to the `windows` feature list. `cargo build` passes.

## Phase 1 — The derivations (G1: tests first)

- [x] **T004** `tests/fixtures/licence-vectors.json`: fixed input/output vectors
  for `request_code` and `derive_activation` across all four terms. Write these
  **before** the implementation — they are the contract between Rust and the
  vendor tool.
- [x] **T005** `src-tauri/src/domain/licence.rs`: `machine_key`, `request_code`,
  `derive_activation`, `verify` (the term-matching loop). Pure functions, no
  database. `cargo test` green against T004.
- [x] **T006** `[P]` `scripts/licence-tool.mjs` + a `licence` script in
  `package.json`. Refuses to run without `LICENCE_SECRET`. A vitest case asserts
  it reproduces every vector in T004 — this is what proves Rust and Node agree.

## Phase 2 — Storage (G5)

- [x] **T007** `src-tauri/migrations/002_licence.sql`: `licence` and
  `licence_activations` exactly as in [data-model.md](./data-model.md). Do not
  edit `001_initial.sql`.
- [x] **T008** `src-tauri/src/db/migrations.rs`: append one `Migration` entry to
  `MIGRATIONS`; seed `install_id` and `last_seen_date` in Rust inside the same
  transaction that applies the migration. The existing guard test must still pass.
- [x] **T009** `src-tauri/src/db/anchor.rs`: read, write, and verify the signed
  `HKCU` record. A no-op implementation behind `#[cfg(not(windows))]`. An invalid
  signature returns "no anchor", never an error.
- [x] **T010** Tests for T009: round-trip, corrupted signature disregarded,
  absent key disregarded, foreign `install_id` disregarded.

## Phase 3 — Licence state and the guard

- [x] **T011** `licence.rs`: `state_in` — merge database and anchor by the rule
  in [data-model.md](./data-model.md), advance `last_seen_date`, clear an expired
  lock, resolve `status`, build `LicenceState`.
- [x] **T012** Tests for T011: the full merge-rule table; a backwards clock; a
  forwards clock; every `status` boundary including the exact expiry day and
  exactly 30 days remaining.
- [x] **T013** `licence.rs`: `guard_in` and `note_order_in`.
- [x] **T014** `licence.rs`: `activate_in` — lock check, admin re-check via
  `is_active_admin`, separator stripping, term match, term increment, audit
  insert, anchor sync.
- [x] **T015** Tests for T014: correct code accepted; wrong code refused; a code
  for another machine refused; a replayed code refused after its term;
  five failures lock and the lock expires; a non-admin authorizer refused.
- [x] **T016** `src-tauri/src/error.rs`: add `LicenceRequired` with its Arabic
  message.
- [x] **T017** `src-tauri/src/domain/orders.rs`: `guard_in` after the shift-open
  check at `orders.rs:258`; `note_order_in` between the `payments` insert and
  `transaction.commit()`; anchor sync after `commit()` returns, best-effort.
- [x] **T018** Tests for T017: the counter increments on a committed sale, does
  **not** increment on a rolled-back sale, does not decrement on a void; the
  guard refuses at the limit and permits one below it; a failing anchor write does
  not fail a sale.
- [x] **T019** `src-tauri/src/lib.rs` + `domain/mod.rs`: register
  `get_licence_state` and `activate_licence`. `cargo build` and `cargo test` green.

## Phase 4 — The interface (G2 gates this phase)

- [x] **T020** **GATE.** Load the `frontend-design` skill. Produce a token plan
  for all four surfaces naming the exact existing tokens for every colour, size,
  radius, shadow and spacing. Critique and revise it. **No component below may be
  written until this is done** (Article XIII).
- [x] **T021** `src/lib/ipc.ts`: `LicenceState`, `getLicenceState`,
  `activateLicence`, `LicenceRequired` in `PosErrorKind`. New story banner
  section. `[P]` `src/lib/devIpc.ts`: both handlers with an editable seed.
- [x] **T022** `src/components/TrialChip.tsx` — resting and warning tones, count
  inside `<Ltr>`, hidden entirely when activated.
- [x] **T023** `src/components/LicenceGate.tsx` — the interruption slab built on
  the `SLAB` const from `AdminAuthPrompt.tsx:42-65`: explanation, request code in
  `<Ltr>`, WhatsApp and email, activation action, `AdminAuthPrompt` with a
  full-sentence `reason`, twelve-digit entry on the existing keypad, refusal in
  the field slot, lock countdown.
- [x] **T024** `src/components/LicenceBanner.tsx` — the docked strip on the
  `BackupBanner.tsx:5-58` pattern. `role="status"`, alert as an inline-start edge
  and never a fill, dismissible, never takes focus.
- [x] **T025** `src/App.tsx` — fetch licence state in `start()`, hold it, add
  `refreshLicence()` beside `refreshShift()`, mount `LicenceBanner` beside
  `BackupBanner`, pass state and refresh into `TillScreen`.
- [x] **T026** `src/screens/TillScreen.tsx` — `'licence'` in the `Interruption`
  union; render `LicenceGate` in the interruption stack; branch the `commit` catch
  on `LicenceRequired` to open it rather than show the generic refusal; mount
  `TrialChip`; show the one-time notice at three remaining.
- [x] **T027** `src/screens/SettingsScreen.tsx` — an admin-register licence
  `Group`: status, expiry in `<Ltr>`, request code, activation.

## Phase 5 — Coverage

- [x] **T028** `tests/e2e/helpers/mockIpc.ts`: licence fields on `MockSeed`.
- [x] **T029** `tests/e2e/helpers/screens.ts`: four entries — `licence-blocked`,
  `licence-activate`, `licence-warning`, `settings-licence` — each driving the
  real controls, each with a `ready` selector that only exists once the screen has
  its data. This is what puts them under all six cross-cutting specs.
- [x] **T030** `tests/e2e/us8-licensing.spec.ts`: the chip counts down and turns
  amber at five; the notice fires once at three and not again; the twenty-first
  sale is refused and the gate opens with the header and rail still standing; the
  order lines survive that refusal; activation succeeds and selling resumes; a
  wrong code refuses without layout shift; the expiry banner appears inside thirty
  days and dismisses.
- [x] **T031** Capture the four screens at 1366x768 and 1920x1080 into
  `specs/004-trial-licensing/comparisons/story-8/` (1024 captured alongside as
  degradation evidence only).

## Phase 6 — Closing

- [x] **T032** **G3.** Write `comparisons/story-8-comparison.md`: each capture beside the reference, every
  difference in radius, shadow, spacing, type weight and colour itemised. The
  story is incomplete while the list is non-empty.
- [x] **T033** Fix the now-stale claim at
  `specs/002-pos-core-operations/quickstart.md:363` that there is "no licence
  check", pointing at this feature.
- [x] **T034** Update the `CLAUDE.md` active-feature pointer and its supporting
  artifact list to this feature.
- [x] **T035** `checklists/requirements.md` completed.
- [x] **T036** **G4.** `cargo build` clean; `pnpm build` clean (check:tokens 0,
  check:no-delete 0, eslint, tsc, vite); `vitest` 376/376; `cargo test --lib`
  252 passing with **one pre-existing failure this feature did not cause** —
  `reports::tests::list_shifts_computes_variance_and_never_reads_a_stored_one`
  seeds a shift with `now_local()` and then filters on a hardcoded
  `DAY = "2026-08-16"`, so it only passes on a machine whose clock reads that
  date. `reports.rs` and `shifts.rs` are untouched by this feature. Left for its
  owner to decide, since the fix changes a feature 002 test.
- [ ] **T037** The five manual steps in [quickstart.md](./quickstart.md),
  especially step 3 (delete the database, activation survives) and step 5 (a
  copied data directory does not activate). Both fail silently if wrong.
  **Outstanding** — needs an installed build on real Windows hardware with a
  real `MachineGuid`; it cannot be reached from the dev server or from
  `cargo test`, where the registry is stubbed to an in-memory store so the suite
  does not write to the developer's own registry.

---

## Dependency notes

T004 → T005 → T006 is the tests-first chain and is not reorderable.
T007 → T008 → T011: state cannot be read before the table exists.
T011 → T013 → T017: the guard needs a state to guard on.
**T020 → T022..T027** is the Article XIII gate; the components do not start
before the token plan is critiqued.
T029 → T030: the specs iterate the registry.
T037 is last and is done on a real installed build, not the dev server.
