---
description: "Task list — Feature 003: Reference-Led Visual Redesign"
---

# Tasks: Reference-Led Visual Redesign

**Input**: Design documents from `/specs/003-visual-redesign/`
**Prerequisites**: plan.md, spec.md, research.md, contracts/tokens.md, design-plan-003.md, exclusions.md, quickstart.md

**Tests**: Test tasks are included because this feature's specification demands them
explicitly — FR-031a–c (baseline), FR-032/SC-010 (no test deleted or skipped),
FR-033/FR-033a/FR-033b (screen registry), FR-034 (written comparisons), and the
mechanism-specific criteria table in `plan.md`. The one new pure function
(`categoryTint`) carries its unit tests **before** its implementation, per
Constitution XIV.

**Scope boundary (non-negotiable)**: this feature is **frontend-only**. A task that
touches `src-tauri/` for any reason other than including a bundled font or
illustration asset is out of scope (FR-002, FR-003, SC-011). No migration, no schema
change, no command signature change.

**Constitution gates carried into every UI task**:

- Every task that creates or reshapes UI **declares its register** — till (XI-a) or
  admin (XI-b) — and **loads the `frontend-design` skill first** (FR-035, XIII), with
  its second pass critiquing **divergence from the reference**, not genericness.
- Every story ends in a Playwright screenshot capture at **both** viewport projects and
  a **written itemised comparison** at `comparisons/story-N-comparison.md` classifying
  every difference against `exclusions.md` **by ID** (FR-034, XIII/XIV).
- `exclusions.md` is **FROZEN**. Appending to it to clear a gate is forbidden (FR-034a).
- Every task ends with `pnpm build` passing, and `cargo build` / `cargo test` still
  passing untouched (XIV).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on incomplete work)
- **[Story]**: `[US1]`…`[US6]` for user-story phases only

## Path Conventions

Single project: `src/`, `tests/`, `scripts/`, `design/` at repository root.

---

## Phase 0: Blockers (MUST precede everything — unrecoverable if skipped)

**Purpose**: capture what the redesign destroys, and register the screens nothing has
ever checked. `plan.md` §"The two blockers": these are **not** part of Story 1; they
precede it. After the first token lands, the baseline is unrecoverable.

**⚠️ No token, component, or screen file may be modified until Phase 0 is committed.**

- [X] T001 Add the `sharp` dev dependency (extraction script only, shipped nowhere) with `pnpm add -D sharp`, and confirm `package.json` records it under `devDependencies`
- [X] T002 Create `tests/e2e/baseline-capture.spec.ts` capturing, against feature 002's existing seeded fixture day in `tests/e2e/helpers/seed.ts` with **no new seed data**, every figure the three reports produce for (a) a period with sales, (b) an empty period, (c) a period in which every order was voided — writing `specs/003-visual-redesign/baseline/report-figures.json` (FR-031a, FR-031b)
- [X] T003 Extend `tests/e2e/baseline-capture.spec.ts` to screenshot every screen in `tests/e2e/helpers/screens.ts` at both viewport projects into `specs/003-visual-redesign/baseline/screenshots/`, with an in-file comment stating these are human reference only and are **never** pixel-compared (FR-031c)
- [X] T004 Run `pnpm test:e2e -- tests/e2e/baseline-capture.spec.ts` on the **pre-redesign** build and commit `specs/003-visual-redesign/baseline/` in full — figures and screenshots — as one commit that changes no `src/` file
- [X] T005 Add the till screen and the cash payment screen as entries in `tests/e2e/helpers/screens.ts`, each driving real controls to reach its screen with a `ready` selector that only exists once its data is in place (FR-033, FR-033a)
- [X] T006 Run the six cross-cutting specs (`viewport-fit`, `touch-targets`, `text-labels`, `western-digits`, `focus-and-motion`, `rtl-logical`) against the newly registered screens and record **every** failure as a visible checklist in `specs/003-visual-redesign/registry-gap-defects.md` — fixing none of them yet (FR-033a, FR-033b)

**Checkpoint**: `baseline/` and `registry-gap-defects.md` are committed. The redesign may now begin. Every defect in T006's list is in scope and is closed in T059 — none may be resolved by removing a screen from the registry, exempting it from a check, or deferring it (FR-033b, SC-012b).

---

## Phase 1: Setup (Extraction and enforcement infrastructure)

**Purpose**: make token values extractable and hardcoded values build-blocking, before any token is written.

- [X] T007 Create `scripts/extract-reference-tokens.mjs` — a `sharp` pixel sampler over `design/reference/oreder.png` and `design/reference/manage.png` with an explicit coordinate table, emitting `design/reference/extracted-tokens.json` where each entry records its value, source image, coordinate, and (for geometry with no pixel colour) a `method` string (FR-008, research R2)
- [X] T008 Add a `pnpm extract:tokens` script to `package.json` invoking `node scripts/extract-reference-tokens.mjs`, and verify determinism with `node scripts/extract-reference-tokens.mjs; git diff --exit-code design/reference/extracted-tokens.json`
- [X] T009 [P] Extend `scripts/check-tokens.mjs` to flag **radius and shadow** literals under `src/**` outside `theme.css`, in addition to its existing hex/px/rem checks, keeping `ALLOWLIST` empty (FR-007, SC-002, contract §4.3)
- [X] T010 [P] Extend the ESLint arbitrary-value rule in `eslint.config.js` to cover `rounded-[…]` and `shadow-[…]` alongside `text-[…]` and `bg-[…]` (FR-007, contract §4.1)
- [X] T011 [P] Escalate the physical-direction rule in `eslint.config.js` to **error** and extend it to plain CSS, so a physical `left`/`right` property **fails** `pnpm build` rather than warning (FR-017, contract §4.2)
- [X] T012 Run `pnpm build` and confirm T009–T011 fail loudly on the current pre-redesign source, recording the resulting violation inventory in `specs/003-visual-redesign/registry-gap-defects.md` under a separate heading so it is closed rather than absorbed

**Checkpoint**: extraction is reproducible and every enforcement layer is build-blocking.

---

## Phase 2: Foundational (Blocking prerequisites for all user stories)

**Purpose**: the shared mechanisms every story reads from — register wrapper, LTR primitive, RTL direction provider. **No visual value is decided here**; values arrive in US1 behind gate 1.

- [X] T013 Run `node scripts/extract-reference-tokens.mjs` and commit `design/reference/extracted-tokens.json` as the FR-008 evidence file, verifying byte-for-byte reproducibility on a second run
- [X] T014 Add the register wrapper to `src/App.tsx` — a single layout element carrying `data-register="till" | "admin"`, chosen per screen, with a comment stating FR-012's "a screen in doubt is a till screen" (design decision D1)
- [X] T015 Wrap the tree in Radix `DirectionProvider` with `dir="rtl"` in `src/App.tsx`, and record in a comment why the document-root `dir` attribute alone is insufficient for portalled surfaces (research R4, FR-029)
- [X] T016 Generalise `src/components/Amount.tsx` into the **single** LTR-isolating primitive covering amounts, times, and reference numbers, using `dir="ltr"` with `unicode-bidi: isolate` and `font-variant-numeric: tabular-nums` at that boundary only (FR-018, FR-025, design decision D4)
- [X] T017 Update `tests/e2e/rtl-logical.spec.ts` to assert the T016 primitive is the **only** LTR element in the rendered tree on every registered screen, and that no decimal separator appears in any monetary display or input (FR-018, SC-014)
- [X] T018 Add `tests/e2e/no-physical-computed.spec.ts` — a runtime scan over computed styles on every registered screen asserting zero physical directional properties on the **rendered** page, separate from the source check (SC-003)
- [X] T019 Add `tests/e2e/no-network.spec.ts` — Playwright route interception asserting zero outbound requests across a full session, which is also what proves the fonts are bundled (FR-026, SC-007)
- [X] T020 Add `tests/e2e/layout-shift.spec.ts` — layout-shift measurement on data load, iterated from `tests/e2e/helpers/screens.ts`, asserting zero shift per screen (FR-024, SC-017)

**Checkpoint**: the register mechanism, the LTR primitive, and the four mechanism-specific verifications exist. User Story 1 may begin.

---

## Phase 3: User Story 1 — The token system (Priority: P1) 🎯 MVP

**Goal**: replace feature 001's token surface with values extracted from the reference, as one shared set plus two register scales.

**Register**: both — this story *defines* both scales and touches no screen.

**Independent test**: `src/styles/theme.css` carries the reference's palette, radius scale, single shadow, and type scale; every value has an entry in `design/reference/extracted-tokens.json`; `pnpm check:tokens` reports zero violations; the app starts offline with zero network requests.

### Tests first (Constitution XIV — the one new pure function)

- [ ] T021 [P] [US1] Write `tests/unit/categoryTint.test.ts` asserting `tintForCategory` is pure and deterministic, yields the same tint for the same key across reloads, never depends on creation order/sort position/name, and covers the whole tint family over a representative key set — **before** the implementation (FR-010a, SC-002a)
- [ ] T022 [P] [US1] Update `tests/unit/contrast.test.ts` to re-derive contrast from `src/styles/theme.css` for every ink-on-surface and ink-on-tint pairing in the new palette, asserting WCAG AA at body size — figures as outputs, never hand-asserted (design-plan §1.2)
- [ ] T023 [P] [US1] Update `tests/unit/tokens.test.ts` to assert every value in `theme.css` has a matching entry in `design/reference/extracted-tokens.json`, and that no register-varying property appears in `@theme` and no shared token appears in a `[data-register]` block (FR-008, FR-009, contract §2)

### Implementation

- [ ] T024 [US1] Load the `frontend-design` skill, then write the §1.2 palette into `src/styles/theme.css` `@theme` — `--color-surface`, `--color-surface-raised`, `--color-ink`, `--color-ink-muted`, `--color-accent`, `--color-primary-tint`, `--color-alert`, `--color-hairline` — each value taken from `extracted-tokens.json`, none estimated (FR-008, contract §1.1)
- [ ] T025 [US1] Replace feature 001's eight-colour saturated ramp in `src/styles/theme.css` with the reference's pastel tint family as `--color-tint-<name>` / `--color-tint-<name>-ink` pairs, semantically named, extended beyond mint/peach/lavender in the same hue-and-saturation register, designed so **every** tint reads acceptably behind **any** category name (FR-010, design-plan §1.3)
- [ ] T026 [US1] Add `--radius-card`, `--radius-control`, `--radius-pill` to `@theme` in `src/styles/theme.css` from the corner-arc measurements recorded in `extracted-tokens.json` (contract §1.3)
- [ ] T027 [US1] Add `--shadow-soft` and `--shadow-soft-lg` to `@theme` in `src/styles/theme.css` — one shadow, `-lg` a **size** of it and not a second elevation level — paired with `--color-hairline` (contract §1.4, US4 scenario 4)
- [ ] T028 [US1] Bundle the Rubik `woff2` subset plus its `OFL.txt` into `src/assets/fonts/rubik/` with `font-display: block`, and resolve research R1's Arabic-coverage question by inspecting the actual font — if coverage is absent, record the Rubik-plus-Arabic-companion divergence in `design-plan-003.md` §1.6 as a **declared** divergence for gate 1, never folded in silently (FR-025, research R1)
- [ ] T029 [US1] Add `--font-display`, `--font-body`, `--font-numeric`, the `--text-<role>` steps and their paired `--text-<role>--line-height` values to `@theme` in `src/styles/theme.css`, with `tabular-nums` applied at the money boundary rather than globally (contract §1.5)
- [ ] T030 [P] [US1] Add `--space-1`…`--space-8` and the `--spacing-N` Tailwind bridge, plus `--motion-*` durations and `--focus-ring-color` / `--focus-ring-width` / `--focus-ring-offset`, to `@theme` in `src/styles/theme.css`, leaving `--print-paper` / `--print-ink` **unchanged** (contract §1.6–§1.8, Constitution IX)
- [ ] T031 [US1] Add the `[data-register="till"]` and `[data-register="admin"]` blocks to `src/styles/theme.css` defining `--register-card-min`, `--register-button-block`, `--register-gutter`, `--register-text-step`, `--register-control-pad` in **both** blocks — till at ≥90px card / ≥60px button, admin at the reference's density and ~40px buttons (FR-013, FR-016, contract §2)
- [ ] T032 [US1] Add the FR-029 compatibility alias block to `src/styles/theme.css` — `--background`, `--foreground`, `--card`, `--primary`, `--muted`, `--radius` — every right-hand side an existing token, never a literal (contract §3)
- [ ] T033 [US1] Implement `src/lib/categoryTint.ts` — a pure `tintForCategory(categoryId: string): TintName` using an in-repo FNV-1a hash modulo the ordered semantic tint-name list, never a platform hash, nothing persisted — until T021 passes (FR-010a, design decision D2)
- [ ] T034 [US1] Migrate `src/lib/categoryStyle.ts` consumers onto `src/lib/categoryTint.ts` and delete feature 001's ramp addressing, updating `tests/e2e/ramp-single-source.spec.ts` assertions to the new values — **updated, never deleted or skipped** (FR-032, SC-010)
- [ ] T035 [US1] Run `pnpm check:tokens`, `pnpm build`, `pnpm test`, and `tests/e2e/no-network.spec.ts`, confirming zero hardcoded values, zero physical properties, and zero network requests (SC-002, SC-003, SC-007)
- [ ] T036 [US1] Write the **gate 1 divergence critique** into `design-plan-003.md` §3 — every extracted value against its reference coordinate, the tint family against §1.3's arbitrary-assignment constraint, the R1 type-family divergence if it materialised, and each register scale against Constitution XI

### 🚦 GATE 1 — HARD STOP

- [ ] T037 [US1] Submit the token surface for human approval and update Gate 1's status line in `design-plan-003.md` to `APPROVED` with approver and date. **No component code for a gated pass may be written until this line reads APPROVED** (FR-036, FR-037, SC-010a)

**Checkpoint**: Story 1 complete and Gate 1 APPROVED. Stories 2 and 3 may begin. **Do not proceed past T037 on an unapproved gate.**

---

## Phase 4: User Story 2 — The image-less item card (Priority: P2)

**Goal**: make a card with no photograph read as deliberate, using the category tint as its image area with an illustration and the item name set large.

**Register**: till (XI-a).

**Independent test**: an item grid where two thirds of items have no image reads as intentional beside the reference, and every card measures ≥90px on its shorter side.

**⚠️ Requires Gate 1 = APPROVED.**

- [ ] T038 [P] [US2] Produce the bundled category illustration SVGs plus a neutral, food-agnostic default into `src/assets/illustrations/`, decorative and carrying no text so no Arabic localisation is required (spec assumptions, FR-030)
- [ ] T039 [US2] Implement `src/lib/categoryIllustration.ts` — a static map from **normalised Arabic category name** to a bundled SVG with the neutral default, resolved by name and deliberately **not** by hash, because a wrong tint is cosmetic and a coffee cup on the grills category is not (design decision D3)
- [ ] T040 [US2] Load the `frontend-design` skill, then restyle `src/components/ImageSlot.tsx` to fill the image area with `--color-tint-<name>` from `tintForCategory` carrying the T039 illustration when no photograph exists (FR-030, US2 scenario 1)
- [ ] T041 [US2] Restyle `src/components/ItemCard.tsx` in place (FR-027) to the reference's card language — `--radius-card`, `--shadow-soft`, `--color-hairline` — showing the category micro-label above the item name, the price, and the quantity stepper, with the name set larger when there is no photograph and **no capability added or removed** (US2 scenarios 1 and 4)
- [ ] T042 [US2] Make `src/components/ItemCard.tsx` hold its geometry under a long item name — truncate or wrap within the card without changing card height or pushing the price and stepper out (spec edge case)
- [ ] T043 [US2] Restyle `src/components/QtyStepper.tsx` to the reference's control language using `--radius-control` and `var(--register-control-pad)`, with a text label on every control (FR-020, FR-027)
- [ ] T044 [US2] Restyle `src/components/ItemGrid.tsx` to `var(--register-gutter)` and `var(--register-card-min)`, and add a designed empty state for an empty item grid consistent with the report zero states (spec edge case)
- [ ] T045 [US2] Add `tests/e2e/till-card-sizing.spec.ts` measuring the bounding box of every till-register item card from the screen registry, asserting ≥90px on the shorter side (FR-013, SC-005)
- [ ] T046 [US2] Capture the item grid at **both** viewport projects with two thirds of items image-less and write `specs/003-visual-redesign/comparisons/story-2-comparison.md`, classifying every difference against `exclusions.md` **by ID** with the absent photography cited as **X-3** — no unclassified difference may remain (FR-034, SC-008)

**Checkpoint**: the card holds on image-less data. It does **not** propagate until Gate 2.

---

## Phase 5: User Story 3 — The till screen (Priority: P3)

**Goal**: rebuild the golden screen to the reference's visual language in the till register.

**Register**: till (XI-a).

**Independent test**: a screenshot beside `oreder.png` yields no nameable difference in palette, radius, shadow, spacing, or type weight, while every XI-a sizing rule holds.

**⚠️ Requires Gate 1 = APPROVED. Runs jointly with Story 2 toward Gate 2.**

- [ ] T047 [US3] Load the `frontend-design` skill, then restyle `src/screens/TillScreen.tsx` to the reference's layout **mirrored** — sidebar on the inline-start edge, order panel on the inline-end edge — using logical properties exclusively, with exactly one `data-register="till"` ancestor (FR-012, FR-019, US3 scenario 1)
- [ ] T048 [P] [US3] Restyle `src/components/NavRail.tsx` and `src/components/AppHeader.tsx` to the reference's sidebar and header treatment, with `--color-primary-tint` on the active nav item and a text label on every control (FR-020, US3 scenario 2)
- [ ] T049 [US3] Restyle `src/components/CategoryRail.tsx` chips to the reference's chip treatment — active chip filled with `--color-primary-tint`, its count badge turning `--color-accent` teal, `--radius-pill` on badges (US3 scenario 2)
- [ ] T050 [US3] Restyle `src/components/OrderPanel.tsx`, `src/components/OrderLineRow.tsx`, and `src/components/OrderEmptyState.tsx` to the reference's panel language, keeping the totals block to **exactly** subtotal, discount, and total — no tax, tip, service charge, or donation line (FR-005, FR-006, US3 scenario 3)
- [ ] T051 [US3] Restyle `src/components/MethodSelector.tsx` as a segmented pill row offering **exactly** cash and bank transfer, each carrying a text label (FR-004, FR-020, US3 scenario 4)
- [ ] T052 [US3] Restyle `src/components/PanelFooter.tsx` and every till primary action to `var(--register-button-block)` at ≥60px with `--radius-control`, and update `tests/e2e/touch-targets.spec.ts` assertions to the redesigned values — updated, never deleted (FR-013, FR-032, SC-005)
- [ ] T053 [US3] Verify the till screen at 1366×768 and 1920×1080 through `tests/e2e/viewport-fit.spec.ts` with zero clipping and zero horizontal scrolling (FR-021, SC-004, US3 scenario 6)
- [ ] T054 [US3] Capture the till screen at **both** viewport projects and write `specs/003-visual-redesign/comparisons/story-3-comparison.md` against `oreder.png`, classifying every difference by ID with the mirrored layout cited as **X-2** — no unclassified difference may remain (FR-034, SC-001)
- [ ] T055 [US3] Write the **gate 2 divergence critique** into `design-plan-003.md` §3 — the card beside the reference's photographed card citing X-3 explicitly, the till screen beside `oreder.png` with every difference classified or fixed, and the mirrored layout under X-2

### 🚦 GATE 2 — HARD STOP

- [ ] T056 [US3] Submit the image-less item card **and** the till screen for human approval as **one** pass and update Gate 2's status line in `design-plan-003.md` to `APPROVED` with approver and date. **Neither propagates to any other screen before this joint status reads APPROVED** (FR-036, FR-036a, FR-037, SC-010a)

**Checkpoint**: Stories 2 and 3 complete and Gate 2 APPROVED. Stories 4, 5, and 6 may begin and carry **no** further gate. **Do not proceed past T056 on an unapproved gate.**

---

## Phase 6: User Story 4 — Service modals (Priority: P4)

**Goal**: bring every service interruption to the golden screen's resolved patterns.

**Register**: till (XI-a). Inherits the approved token surface, card, and golden screen — no gate.

**Independent test**: every service modal shares one visual treatment, keeps XI-a sizing, and the change-due figure remains the largest text on the payment screen.

**⚠️ Requires Gate 2 = APPROVED.**

- [ ] T057 [US4] Introduce the dialog primitive under FR-028 for modal behaviour that does not exist today, aliasing its variables onto existing tokens in `src/styles/theme.css` and removing its default theme entirely — a second token system is a defect (FR-028, FR-029)
- [ ] T058 [US4] Load the `frontend-design` skill, then restyle `src/components/PaymentArea.tsx`, `src/components/ChangeDue.tsx`, `src/components/ReceivedField.tsx`, `src/components/MoneyEntry.tsx`, and `src/components/BankPaymentEntry.tsx` to one shared surface, radius, shadow, header treatment, and button placement (US4 scenario 1)
- [ ] T059 [US4] Close every defect recorded in `specs/003-visual-redesign/registry-gap-defects.md` for the till and cash payment screens — no failure resolved by removing a screen from the registry, exempting it from a check, or deferring it (FR-033b, SC-012b)
- [ ] T060 [P] [US4] Restyle `src/components/PinEntry.tsx`, `src/components/AdminAuthPrompt.tsx`, and `src/components/VoidPrompt.tsx` to the shared modal treatment, each control carrying a text label (FR-020, US4 scenario 1)
- [ ] T061 [P] [US4] Restyle `src/screens/ShiftOpenScreen.tsx`, `src/screens/ShiftCloseScreen.tsx`, and `src/screens/PayoutScreen.tsx` to the shared modal treatment in the till register
- [ ] T062 [P] [US4] Restyle `src/components/PrintRetryBanner.tsx` and `src/components/BackupBanner.tsx` to the shared treatment, leaving `src/lib/receipt/` and the canvas renderer **untouched** — it renders to thermal paper, not the screen token surface (Constitution IX)
- [ ] T063 [US4] Restyle `src/components/Keypad.tsx` and `src/components/FloatingKeypad.tsx`, keeping an on-screen numeric keypad available for **every** till-register numeric input, offering digits only with no decimal separator (FR-014, SC-014, US4 scenario 3)
- [ ] T064 [US4] Apply `--shadow-soft-lg` to modal surfaces and assert in `tests/e2e/focus-and-motion.spec.ts` that no third shadow value and no second elevation level exists (US4 scenario 4)
- [ ] T065 [US4] Assert `prefers-reduced-motion` suppresses every modal entrance animation and every `--motion-*` duration, updating `tests/e2e/focus-and-motion.spec.ts` and `focus-and-motion-002.spec.ts` assertions to the redesigned values (FR-023, SC-016, US4 scenario 5)
- [ ] T066 [US4] Update `tests/e2e/change-prominence.spec.ts` to assert the computed font size of the change-due figure exceeds every other text element on the payment screen (FR-015, SC-015, US4 scenario 2)
- [ ] T067 [US4] Capture every service modal at **both** viewport projects and write `specs/003-visual-redesign/comparisons/story-4-comparison.md`, comparing against the golden screen plus the nearest reference region and classifying every difference by ID (FR-034, spec assumptions)

**Checkpoint**: service is fully restyled and the registry-gap defect list is closed.

---

## Phase 7: User Story 5 — Administrative screens (Priority: P5)

**Goal**: rebuild management and settings in the admin register, adopting `manage.png` directly.

**Register**: admin (XI-b) — the reference's density applied directly, buttons ~40px.

**Independent test**: an administrator completes every management task exactly as before, at the reference's density, with no capability changed.

**⚠️ Requires Gate 2 = APPROVED.**

- [ ] T068 [US5] Introduce the select, tabs, popover, and toast primitives under FR-028 only where the behaviour does not exist today, aliasing every variable onto existing tokens and deleting each default theme (FR-028, FR-029)
- [ ] T069 [US5] Load the `frontend-design` skill, then restyle `src/components/AdminFrame.tsx` to the reference's admin frame with exactly one `data-register="admin"` ancestor, the category list column, and the header with its primary action (FR-012, FR-016)
- [ ] T070 [P] [US5] Restyle `src/screens/CategoriesScreen.tsx` and `src/screens/ItemsScreen.tsx` to the reference's dense card grid at `var(--register-gutter)` (US5 scenario 3)
- [ ] T071 [US5] Add the dashed add-new tile — hairline dashed border, centred `--color-accent` teal plus, **and a text label** — to every management grid, in a shared component under `src/components/` (FR-020, US5 scenario 2)
- [ ] T072 [P] [US5] Restyle `src/screens/UsersScreen.tsx` and `src/screens/BankAccountsScreen.tsx` to the admin register's dense table and card treatment
- [ ] T073 [P] [US5] Restyle `src/screens/SettingsScreen.tsx`, `src/screens/SignInScreen.tsx`, and `src/screens/FirstRunScreen.tsx`, each declaring its register explicitly and a screen in doubt taking till (FR-012)
- [ ] T074 [P] [US5] Restyle `src/components/FormKit.tsx`, `src/components/EntryList.tsx`, `src/components/SearchField.tsx`, and `src/components/DateRangeSelect.tsx` to the admin density with `var(--register-control-pad)` and a text label on every control (FR-016, FR-020)
- [ ] T075 [US5] Re-run every existing management spec (`us2-*`, `us3-users`, `us2-bank-accounts`, `us1-settings`) confirming behaviour, data, and validation are identical, updating only assertions on values the redesign legitimately changed (FR-001, FR-032, US5 scenario 5)
- [ ] T076 [US5] Verify the add-a-category, three-items, and a-bank-account task completes in the same number of steps and under 5 minutes without assistance (SC-013, US5 scenario 4)
- [ ] T077 [US5] Capture every management screen at **both** viewport projects and write `specs/003-visual-redesign/comparisons/story-5-comparison.md` against `manage.png`, classifying every difference by ID (FR-034, US5 scenario 1)

**Checkpoint**: administration matches the reference's second screenshot at its density.

---

## Phase 8: User Story 6 — Reports (Priority: P6)

**Goal**: bring the three reports and their zero states to the reference's language in the admin register, with every figure identical to the committed baseline.

**Register**: admin (XI-b).

**Independent test**: every report figure matches `baseline/report-figures.json` exactly, and an empty period renders a designed zero state.

**⚠️ Requires Gate 2 = APPROVED.**

- [ ] T078 [US6] Load the `frontend-design` skill, then restyle `src/components/ReportKit.tsx` to the admin register's dense table treatment with `--radius-card`, `--shadow-soft`, and `--color-hairline`
- [ ] T079 [P] [US6] Restyle `src/screens/DailySalesReportScreen.tsx`, `src/screens/ShiftReportScreen.tsx`, and `src/screens/ProductReportScreen.tsx`, keeping cash and bank as separate figures and gross sales, total discounts, and net sales as three distinct lines (FR-005, Constitution V/VIII, US6 scenario 4)
- [ ] T080 [US6] Restyle `src/screens/OrderHistoryScreen.tsx` to the admin register, keeping voided rows excluded by filtering and the void treatment on `--color-alert` (US6 scenario 3)
- [ ] T081 [US6] Add a designed zero state to each of the three reports for an empty period — not an empty table, a blank panel, or a raw "no data" string — consistent with the item-grid empty state from T044 (FR-031, US6 scenario 2)
- [ ] T082 [US6] Render every report figure through the T016 LTR primitive with tabular figures in Western Arabic digits inside the RTL layout, and confirm no amount overflows a report cell (FR-018, US6 scenario 5, spec edge case)
- [ ] T083 [US6] Add `tests/e2e/baseline-equality.spec.ts` asserting **exact** equality of every post-redesign report figure against the committed `baseline/report-figures.json` across all three periods, with the baseline **never** regenerated from the redesigned build (FR-031b, SC-009, US6 scenario 1)
- [ ] T084 [US6] Capture every report and its zero state at **both** viewport projects and write `specs/003-visual-redesign/comparisons/story-6-comparison.md`, classifying every difference by ID (FR-034)

**Checkpoint**: every report figure is provably unchanged and every zero state is designed.

---

## Phase 9: Polish & Cross-Cutting Concerns

**Purpose**: close the success criteria that span every screen, and prove the hard boundary held.

- [ ] T085 [P] Run `tests/e2e/viewport-fit.spec.ts` and `viewport-fit-002.spec.ts` across every registry entry at both projects, asserting zero clipping and zero horizontal scrolling (SC-004)
- [ ] T086 [P] Run `tests/e2e/text-labels.spec.ts` across every registry entry, asserting zero icon-only interactive controls (FR-020, SC-006)
- [ ] T087 [P] Run `tests/e2e/western-digits.spec.ts` and `western-digits-002.spec.ts`, asserting Western Arabic digits everywhere and zero decimal separators in any monetary input or display (FR-018, SC-014)
- [ ] T088 [P] Run `tests/e2e/focus-and-motion.spec.ts` across every registry entry, asserting a visible focus indicator on 100% of interactive controls and zero animation under `prefers-reduced-motion` (FR-022, FR-023, SC-016)
- [ ] T089 [P] Run `tests/e2e/rtl-logical.spec.ts` and `tests/e2e/no-physical-computed.spec.ts`, asserting zero physical directional properties in source **and** on every rendered page (SC-003)
- [ ] T090 [P] Run `tests/e2e/layout-shift.spec.ts` and `no-load-motion.spec.ts`, asserting zero layout shift on data load per screen (FR-024, SC-017)
- [ ] T091 [P] Run `tests/e2e/no-network.spec.ts` over a full session, asserting zero outbound requests and therefore locally bundled fonts (FR-026, SC-007)
- [ ] T092 Assert every registry entry has **exactly one** `data-register` ancestor, in a spec iterating `tests/e2e/helpers/screens.ts` (FR-012, SC-012)
- [ ] T093 Run the full suite — `pnpm test`, `pnpm test:e2e`, `pnpm build` — confirming 100% of existing tests pass with **zero** deleted and **zero** skipped, and that every changed assertion is a value update recording the redesigned value (FR-032, SC-010)
- [ ] T094 Run `cargo build --manifest-path src-tauri/Cargo.toml` and `cargo test --manifest-path src-tauri/Cargo.toml`, confirming the Rust side still passes untouched (Constitution XIV)
- [ ] T095 Audit the feature diff for zero migrations, zero schema changes, and zero native command signature changes, confirming the only `src-tauri/` change is bundled font and illustration asset inclusion (FR-002, FR-003, SC-011)
- [ ] T096 Confirm feature 002's SC-003, SC-004, SC-010, SC-012a, SC-027, SC-028, and SC-029 still hold by re-running their specs (SC-018)
- [ ] T097 Verify both gate status lines in `design-plan-003.md` read `APPROVED` and that no gated component commit precedes its approval, by inspecting commit order (SC-010a)
- [ ] T098 Verify `specs/003-visual-redesign/exclusions.md` is byte-identical to its Phase 1 commit — an appended entry means the mechanism was defeated (FR-034a)
- [ ] T099 Confirm all five comparison records under `specs/003-visual-redesign/comparisons/` carry zero unclassified differences across all twelve screen groups (FR-034, SC-001)

---

## Dependencies & Execution Order

### Phase order

```
Phase 0 (blockers)  →  Phase 1 (setup)  →  Phase 2 (foundational)
   →  Phase 3 / US1  →  🚦 GATE 1
   →  Phase 4 / US2  +  Phase 5 / US3   →  🚦 GATE 2
   →  Phase 6 / US4  →  Phase 7 / US5   →  Phase 8 / US6
   →  Phase 9 (polish)
```

### Hard blocks

- **T004 blocks every `src/` change.** After the first token lands the baseline is unrecoverable (FR-031a).
- **T006 blocks nothing but must be committed before T059**, which closes its list (FR-033b).
- **T037 (Gate 1) blocks all of Phases 4–8.** No component code for a gated pass may be written before it reads `APPROVED` (FR-037, SC-010a).
- **T056 (Gate 2) blocks all of Phases 6–8.** Neither the card nor the till screen propagates before the joint status reads `APPROVED` (FR-036a).
- **T021 blocks T033** — the pure function's unit tests are written first (Constitution XIV).
- **T013 blocks T024–T031** — no token value is written without an entry in `extracted-tokens.json` (FR-008).

### Story independence

Stories 4, 5, and 6 are independent of one another and may proceed in any order once Gate 2 is `APPROVED`; they are listed in priority order. Stories 2 and 3 are **deliberately not independent** — FR-036a approves them as one pass.

### Parallel opportunities

- **Phase 1**: T009, T010, T011 — three separate enforcement files.
- **Phase 3**: T021, T022, T023 — three separate test files, all before implementation. T030 is independent of T024–T029.
- **Phase 4**: T038 is asset production and runs alongside T039–T044.
- **Phase 6**: T060, T061, T062 — disjoint component and screen sets.
- **Phase 7**: T070, T072, T073, T074 — disjoint screen and component sets.
- **Phase 8**: T079 — three report screens sharing no file with T080.
- **Phase 9**: T085–T091 — seven independent spec runs.

---

## Implementation Strategy

### MVP scope

**Phase 0 + Phase 1 + Phase 2 + Phase 3 (User Story 1), stopping at Gate 1.** That
delivers the extracted token surface, both register scales, the enforcement layers,
and the irreplaceable baseline — and it is where a human decides whether the visual
direction is right before twelve screens inherit it.

### Incremental delivery

1. **Phase 0** — capture what cannot be recovered. Commit alone, changing no `src/` file.
2. **Phase 1–2** — make extraction reproducible and hardcoded values build-blocking.
3. **Phase 3 → Gate 1** — the token surface. Stop. Wait for a human.
4. **Phases 4–5 → Gate 2** — the card and the golden screen, approved together. Stop again.
5. **Phases 6–8** — propagate the approved patterns across service, administration, and reports.
6. **Phase 9** — close every cross-cutting criterion and prove the hard boundary held.

### The three rules most likely to be broken under pressure

- **Never regenerate a baseline figure from the redesigned build.** It is then not a baseline (FR-031b).
- **Never append to `exclusions.md` to clear a gate.** That defeats the entire mechanism (FR-034a).
- **Never resolve a cross-cutting failure by removing a screen from the registry or exempting it.** A screen absent from the registry is a screen nothing checks (FR-033b).
