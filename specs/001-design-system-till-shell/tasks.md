---
description: "Task list for Design System & Till Screen Shell"
---

# Tasks: Design System & Till Screen Shell

**Input**: Design documents from `/specs/001-design-system-till-shell/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/tokens.md, quickstart.md, design-plan.md

**Tests**: Included and **mandatory** here. Constitution Principle XIV makes unit
tests non-negotiable for money arithmetic and the order state machine, written
*before* their implementations. The spec's success criteria (SC-003, SC-004,
SC-005, SC-005a, SC-006, SC-008, SC-010, SC-011, SC-013a) are measured
assertions, not review items, so each has a Playwright or Vitest task.

**Constitution gates** carried into this list:

- **XIII** — the `frontend-design` two-pass token plan is Phase 2's first work,
  and it ends in a **hard stop for human approval** (T023). No `theme.css`, no
  `.tsx`, no Tailwind class before that line reads APPROVED.
- **XIV** — `pnpm build` (`check:tokens && eslint && tsc -b && vite build`) and
  `cargo build --manifest-path src-tauri/Cargo.toml` must pass at every
  checkpoint. Screenshot critique against `design-brief.md` before completion.
- **XV** — N/A. No schema, no migrations in this feature.

**Organization**: Tasks are grouped by user story. Note that this feature's
stories are unusually interlocked — US2 and US3 render inside the panel that US1
builds — so the phases are strictly sequential rather than parallelisable across
developers. That is a property of "one screen", not a defect in the breakdown.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1, US2, US3, US4)
- Exact file paths are given in every task

## Path Conventions

Single frontend project at the repository root — the standard Tauri v2 layout.
`src/` for the React application, `src-tauri/` for the Rust shell, `tests/` for
Vitest and Playwright, `scripts/` for the token check.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: A repository that builds, lints, and mechanically rejects a
hardcoded value — before there is any code to hardcode one in.

- [X] T001 Scaffold the Tauri v2 + React 19 + Vite project at the repository root: `package.json`, `vite.config.ts` (dev server on port 1420, strictPort), `index.html`, `src/main.tsx`, `src/App.tsx`, and `src-tauri/` (`Cargo.toml`, `tauri.conf.json`, `src/main.rs`) containing **no commands and no plugins**
- [X] T002 Install dependencies with pnpm and pin the package manager in `package.json` (`"packageManager": "pnpm@..."`): react 19, react-dom 19, typescript 5.x, vite, @vitejs/plugin-react, tailwindcss v4, @tailwindcss/vite, @tauri-apps/cli, vitest, @playwright/test, eslint + typescript-eslint
- [X] T003 [P] Configure `tsconfig.json` with `"strict": true`, `noUncheckedIndexedAccess`, `noImplicitOverride`, and project references for `tsc -b`
- [X] T004 [P] Wire Tailwind v4 CSS-first in `vite.config.ts` and create `src/styles/theme.css` containing only the `@import "tailwindcss";` line and an empty `@theme { }` block — values arrive at T024, behind the design gate
- [X] T005 [P] Configure Vitest in `vitest.config.ts` for `tests/unit/**/*.test.ts`, node environment, no DOM
- [X] T006 [P] Configure Playwright in `playwright.config.ts`: chromium only, two viewport projects named `1366` (1366×768) and `1920` (1920×1080), `webServer` running `pnpm dev` against `http://localhost:1420`, `testDir: tests/e2e`
- [X] T007 [P] Add the ESLint rule banning Tailwind arbitrary-value syntax (`text-[14px]`, `bg-[#fff]`, `w-[240px]`, `p-[3px]`) across `src/**` in `eslint.config.js`, per research.md R3 layer 1
- [X] T008 [P] Add the ESLint rule rejecting physical-direction utilities and CSS properties (`ml-`, `mr-`, `pl-`, `pr-`, `left-`, `right-`, `text-left`, `text-right`, `margin-left`, `padding-right`, …) across `src/**` in `eslint.config.js`, per research.md R3 layer 2 and FR-011
- [X] T009 [P] Write `scripts/check-tokens.mjs`: fail non-zero on any hex colour literal, `px` literal, or `rem` literal found under `src/**` excluding `src/styles/theme.css`. The allowlist is empty by design (research.md R3 layer 3, FR-007, SC-002)
- [X] T010 Wire the build gate in `package.json` scripts: `dev`, `test` (vitest), `test:e2e` (playwright), `check:tokens` (node scripts/check-tokens.mjs), and `build` = `check:tokens && eslint . && tsc -b && vite build` — matching quickstart.md exactly
- [X] T011 [P] Add the three self-hosted `woff2` Arabic subsets under `src/assets/fonts/reem-kufi/`, `src/assets/fonts/ibm-plex-sans-arabic/`, and `src/assets/fonts/vazirmatn/`, each with its family's `OFL.txt` committed alongside (research.md R1 licence obligation)
- [X] T012 [P] Create `THIRD-PARTY-LICENSES.md` at the repository root listing all three families, their copyright notices, and SIL OFL 1.1 (research.md R1)
- [X] T013 Set `dir="rtl"` and `lang="ar"` on `<html>` in `index.html` — once, at the document root, never per-component (FR-010, Constitution Principle X)
- [ ] T014 Verify `pnpm build` and `cargo build --manifest-path src-tauri/Cargo.toml` both pass on the empty skeleton, and that `pnpm check:tokens` passes with zero source files

> **T014 status — partially verified, blocked on a machine prerequisite.**
>
> Passing: `pnpm check:tokens` (0 findings), `eslint .` (0 findings), `tsc -b`,
> `vite build`, and therefore the whole `pnpm build` chain. `pnpm dev` serves
> `http://localhost:1420` with `lang="ar" dir="rtl"` at the document root. All
> three FR-007 enforcement layers were probed with a deliberate violation file
> and each fired.
>
> Blocked: `cargo build --manifest-path src-tauri/Cargo.toml`. **The missing
> piece is the MSVC linker, not PATH** — an earlier note here said PATH, which
> sent diagnosis in the wrong direction.
>
> Re-diagnosed during the end-to-end test pass:
>
> - `cargo.exe` and `rustc.exe` **are** present, at
>   `~/.rustup/toolchains/stable-x86_64-pc-windows-msvc/bin/`. Put that
>   directory on PATH and cargo 1.91.1 runs, resolves the dependency graph, and
>   compiles crates successfully. PATH is a one-line inconvenience, not the gate.
> - The build then fails at **link** time, on every crate with a build script.
>   `vswhere.exe` is absent and none of `%ProgramFiles%\Microsoft Visual Studio`,
>   `%ProgramFiles(x86)%\Microsoft Visual Studio`, or
>   `%ProgramFiles(x86)%\Windows Kits` exist: there is no Visual Studio, no
>   Build Tools, and no Windows SDK on this machine, so the
>   `x86_64-pc-windows-msvc` target has no linker.
> - One trap worth recording: running cargo from Git Bash makes the failure
>   *look* like a linker bug. Git's `/usr/bin/link.exe` is GNU coreutils `link`
>   and shadows MSVC's `link.exe`, producing `extra operand ... .rcgu.o` and
>   `Try 'link --help'`. That message is a red herring; the real problem is that
>   there is no MSVC `link.exe` on the machine at all.
>
> Clearing it needs the **Visual Studio Build Tools with the "Desktop
> development with C++" workload** installed — an administrator action on this
> machine, out of reach of the test pass. Nothing in `src-tauri/` is known-bad;
> it simply has not been linked. Constitution Principle XIV's `cargo build` gate
> remains **unverified**.

**Checkpoint**: The repository builds, the Tauri shell compiles, and a hardcoded value would now fail the build.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: The FR-009 design gate, then the token layer, the money boundary,
the fixtures, and the state machine that every user story renders from.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete. And
within this phase, **no task numbered T024 or higher may begin until T023 is
signed off by a human.**

### The FR-009 design gate (Constitution Principle XIII)

- [X] T015 Load the `frontend-design` skill and read `design-brief.md` at the repository root in full before producing any design content — this ordering is Development Workflow gate 2 and is not optional
- [X] T016 Build a throwaway font specimen page and verify the three faces at payment-area sizes at 1366×768, per research.md R1 "Verification, before any component code": render `0 O 1 7 5 6 8 3`, `12,500 ج.س`, and `مشروبات ساخنة` in Reem Kufi, IBM Plex Sans Arabic, and Vazirmatn. Acceptance: correct Arabic shaping and joining in all three, visually distinct `1`/`7` and `5`/`6` in Vazirmatn at the change-due size. On failure, fall back to Noto Sans Arabic then Alexandria and record the substitution in `specs/001-design-system-till-shell/research.md`
- [X] T017 Produce §1 Palette in `specs/001-design-system-till-shell/design-plan.md`: the 4–6 core named values (FR-001) with per-value reasoning tied to a named line of `design-brief.md`, plus the eight-value category ramp derived from the core palette (FR-002a) with its `--color-cat-<id>-ink` companion per key, and the contrast argument against FR-049's arm's-length/fluorescent/low-contrast-panel bar
- [X] T018 Produce §2 Type in `specs/001-design-system-till-shell/design-plan.md`: a value for every semantic size token in `contracts/tokens.md`, weight assignments, and the Arabic line-height treatment. Must demonstrate arithmetically that `--text-change` exceeds every other size used inside the payment area (FR-028, SC-004)
- [X] T019 Produce §3 Layout in `specs/001-design-system-till-shell/design-plan.md`: ASCII wireframes at 1366×768 and 1920×1080 matching the frame settled in research.md R2 (72px full-width rail, 520px panel below it, 846/1400px grid column, panel stack 44 / ~212 scrolling / 108 / 332). Must show all three independent scroll containers (FR-020, FR-024) and the empty order state in the same footprint as the populated one (FR-025, SC-003). If the frame is found wrong, state the arithmetic here and revise research.md R2 — never diverge silently
- [X] T020 Produce §4 Signature element in `specs/001-design-system-till-shell/design-plan.md`: exactly one, named, living in either the item grid or the payment area (FR-045, SC-014), with why that moment and not the other, and an explicit statement of where the signature deliberately does *not* appear
- [X] T021 Write §5 Genericness critique in `specs/001-design-system-till-shell/design-plan.md`, hostile to §1–§4 and covering every mandatory check: the three FR-044 AI-default looks named individually (cream-and-terracotta, black-with-acid-accent, hairline broadsheet), FR-043 stock-SaaS vocabulary, FR-046 payment-area register, FR-048/SC-015 icon-only controls, FR-047/SC-016 ambient or on-load motion, FR-050 copy, and the brief's own "is the nearest reference a cash register or other software?" test. Vague self-approval is a failed critique
- [X] T022 Revise §1–§4 and write §6 Revisions in `specs/001-design-system-till-shell/design-plan.md` stating what changed between the first pass and the revised plan **and why** — later features inherit the reasoning, which is why it is recorded here and not only in `theme.css`
- [X] T023 🛑 **HARD STOP — HUMAN APPROVAL.** ✅ Approved 2026-08-14; `design-plan.md` gate status line now reads `✅ GATE STATUS: APPROVED`. Present the completed design plan for review. On approval, update the gate status line at the top of `specs/001-design-system-till-shell/design-plan.md` to read `✅ GATE STATUS: APPROVED`. **No implementation task below may begin while it reads anything else** (FR-009, SC-013)

### Token layer (requires T023 approved)

- [X] T024 Write the core palette and the eight-key category ramp with their `-ink` companions into `@theme` in `src/styles/theme.css`, using the approved §1 values and exactly the names in `contracts/tokens.md` — keyed by category name, never by index (FR-001, FR-002a, FR-007)
- [X] T025 Write the three `@font-face` declarations (`font-display: block`, local `src/assets/fonts/**` paths) and the `--font-display` / `--font-body` / `--font-numeric` plus every `--text-*` semantic size token into `src/styles/theme.css` from the approved §2 scale (FR-003, FR-004, FR-008)
- [X] T026 Write the remaining token groups into `@theme` in `src/styles/theme.css`: `--space-1…8`, `--size-touch-card` / `--size-touch-action` / `--size-touch-key`, the frame tracks `--size-rail-block` / `--size-panel-inline` / `--size-panel-footer-block` / `--size-payment-block`, `--motion-confirm`, and `--focus-ring-color` / `--focus-ring-width` / `--focus-ring-offset` (FR-006, FR-013, FR-014, FR-016a, FR-033, FR-034)
- [X] T027 Add the two global rules to `src/styles/theme.css`: one `:focus-visible` rule applying the focus-ring tokens to every interactive element with no opt-out (FR-033, SC-011), and motion confined to `@media (prefers-reduced-motion: no-preference)` so suppression is the default path rather than an override (FR-034, FR-047)

### Money boundary — tests before implementation (Constitution Principle II, XIV)

- [X] T028 [P] Write `tests/unit/money.test.ts` covering `formatSDG(minorUnits: number): string` **before it exists**: comma separator placement at four and five digits, zero, a negative (underpayment) value keeping its sign, the `ج.س` marker, and the assertion that no output ever contains a decimal fraction or an Arabic-Indic digit (FR-012a, FR-005a). Confirm the suite fails
- [X] T029 Implement `formatSDG` in `src/lib/money.ts` — whole pounds from integer minor units, comma thousands separator, `ج.س` marker — until T028 passes. This is the only function in the codebase permitted to turn a number into a money string

### Fixtures — constraints asserted, not inspected

- [X] T030 [P] Define the fixture types in `src/fixtures/types.ts`: the `CategoryId` literal union of the eight slugs from data-model.md, plus the `Category` and `Item` interfaces with `priceMinor: number` in integer minor units and `image?: string`
- [X] T031 Write `tests/unit/fixtures.test.ts` **before the fixture set exists**, asserting every constraint from data-model.md: 8 categories (FR-038), exactly one category with 3 items and one with more than 20, ~⅓ of items with no `image` (FR-039), at least one name long enough to wrap and one long enough to truncate (FR-040), prices capable of a five-digit total and five-digit change (FR-041), total count sufficient to overflow the grid at 1920×1080 (FR-042), and **zero Arabic-Indic digit codepoints (`٠`–`٩`) in any string field** (FR-005a, SC-006). Confirm the suite fails
- [X] T032 Author `src/fixtures/menu.ts` with 8 categories and real Arabic restaurant items at plausible Sudanese Pound prices in minor units, and add the bundled WebP images under `src/fixtures/images/` for the ~⅔ of items that have one, until T031 passes. Placeholder or lorem-ipsum text is a defect (FR-037)

### Order state machine — tests before implementation (Constitution Principle XIV)

- [X] T033 Write `tests/unit/orderReducer.test.ts` **before the reducer exists** covering all four actions from data-model.md: `ADD_ITEM` appending at qty 1 and incrementing an existing line for the same `itemId` (FR-021), `INCREMENT`, `DECREMENT` removing the line at 0 (FR-023), `REMOVE`, line order stability across quantity edits (FR-015), derived `subtotalMinor` / `totalMinor` floored at 0, `method` initialising to `'cash'` (FR-027), and the keypad entry semantics — digits append as whole pounds, `00` appends two zeros, `⌫` removes the last digit, entry capped at five digits (SC-010). Confirm the suite fails
- [X] T034 Implement the reducer, its state shape, and the derived selectors in `src/lib/orderReducer.ts` until T033 passes. `lineTotalMinor` is derived from `unitPriceMinor × qty` and never stored; `changeDueMinor` = `receivedMinor − totalMinor` and keeps its sign

### Shared presentation primitives

- [X] T035 Implement `src/components/Amount.tsx` exporting `<Amount minor={…} />` — the only component permitted to render a money figure. It calls `formatSDG`, applies `tabular-nums`, and applies the LTR isolation FR-012 requires inside the RTL layout, in one place rather than as a repeated `dir` attribute
- [X] T036 Implement the screen frame in `src/screens/TillScreen.tsx` as a CSS Grid whose track sizes come from the frame tokens — rail, panel inline size, panel footer, and payment area **declared in the grid template, never derived from content**. This is what makes FR-015, FR-025, and SC-003 structural rather than aspirational
- [X] T037 Wire `src/App.tsx` to mount `TillScreen`, import `src/styles/theme.css`, and hold the single `useReducer` over `orderReducer` — no Zustand, no Redux, no query library
- [X] T038 Verify `pnpm build`, `pnpm test`, and `cargo build --manifest-path src-tauri/Cargo.toml` all pass with the token layer, fixtures, and reducer in place

**Checkpoint**: Tokens, money boundary, fixtures, and state machine are done and tested. User story implementation can begin.

---

## Phase 3: User Story 1 - Build an order by browsing and tapping (Priority: P1) 🎯 MVP

**Goal**: A cashier sees a full-width category rail over a scrolling grid of item cards, taps a category to filter, and taps items to accumulate lines in the order panel.

**Independent Test**: Load the till screen with the fixture menu, tap through all eight category tabs, and tap a selection of items. The grid filters correctly, the selected tab is visibly distinct, and the panel accumulates the tapped lines — a demonstrable, fully navigable menu browser.

### Tests for User Story 1

> Write these first and confirm they fail before implementing.

- [X] T039 [P] [US1] Write `tests/e2e/us1-browse-and-add.spec.ts`: tapping a category tab filters the grid to that category's items and marks the tab selected (FR-017); tapping an item card adds a line at qty 1 with the correct line total (FR-021); tapping the same card again increments that line rather than adding a second (FR-021); scrolling the grid leaves the rail, panel, and payment area fixed (FR-020)
- [X] T040 [P] [US1] Write `tests/e2e/rail-band.spec.ts`: all eight tabs are visible and tappable in the single fixed-height band at both viewport projects, with no wrapping, no horizontal scroll of the band, and an identical band height at 1366 and 1920 (FR-016, FR-016a, SC-005a)

### Implementation for User Story 1

- [X] T041 [US1] Implement `src/components/CategoryRail.tsx` as the full-width top rail: `grid-template-columns: repeat(8, minmax(0, 1fr))`, fixed block size from `--size-rail-block`, labels in `--font-display` at `--text-tab`, with the selected tab visually distinguishable and every tab carrying its full Arabic name — no abbreviated label field (FR-016, FR-017, FR-050, research.md R2)
- [X] T042 [US1] Implement `src/components/ItemCard.tsx` with both first-class states: the with-image card, and the image-less card as a designed `--color-cat-<id>` tile setting the item name large in `--font-display` on its `-ink` companion. Long names wrap to two lines without changing card height and truncate with a clear visual signal beyond that (FR-018, FR-019, FR-040, SC-007)
- [X] T043 [US1] Implement `src/components/ItemGrid.tsx` as an independent scroll container rendering the filtered fixture items, 4 columns at 1366 and 6 at 1920, deliberate-looking in both the three-item and twenty-plus-item categories (FR-020, FR-042, SC-009)
- [X] T044 [US1] Implement `src/components/OrderPanel.tsx` pinned inline-end below the rail at the fixed `--size-panel-inline` width, with its title row and an independently scrolling line list region (FR-014, FR-024)
- [X] T045 [US1] Wire category selection state and `ADD_ITEM` dispatch through `src/screens/TillScreen.tsx`, connecting the rail, grid, and panel with no component formatting an amount itself
- [X] T046 [US1] Run T039 and T040 to green at both viewports, then verify `pnpm build` and `cargo build --manifest-path src-tauri/Cargo.toml` pass

**Checkpoint**: The till browses and builds an order. This is the MVP and is independently demonstrable.

---

## Phase 4: User Story 2 - Adjust quantities and watch the order total settle (Priority: P2)

**Goal**: Quantity controls on each line, an empty state with the same footprint as a populated panel, and a footer showing subtotal, discount, and total.

**Independent Test**: Add several lines, then increase, decrease, and zero out quantities. Line totals and footer figures recalculate, and no control moves position during any of it.

### Tests for User Story 2

- [X] T047 [P] [US2] Write `tests/e2e/us2-quantities.spec.ts`: increase takes qty 1 → 2 and updates line total, subtotal, and total (FR-022); decrease from qty 1 removes the line (FR-023); removing every line shows the deliberate empty state with footer figures reading zero (FR-025); scrolling an overflowing line list leaves the footer and payment area pinned and fully visible (FR-024)
- [X] T048 [P] [US2] Write `tests/e2e/position-stability.spec.ts`: capture the bounding boxes of the panel footer, payment area, and keypad across three states — empty order, one line, and more lines than fit — and assert they are **identical**. Measured, not screenshotted (FR-015, SC-003)
- [X] T049 [P] [US2] Write `tests/e2e/five-digit-amounts.spec.ts`: build an order whose total reaches five digits and assert the subtotal, discount, and total render in full including separator and `ج.س` marker, with no truncation and **no change in the panel's bounding width** (FR-012a, SC-010)

### Implementation for User Story 2

- [X] T050 [US2] Implement `src/components/OrderLineRow.tsx` showing item name, unit price, quantity, and line total via `<Amount>`, with increase and decrease controls that both carry text labels — no icon-only control (FR-022, FR-023, FR-048, SC-015)
- [X] T051 [US2] Implement `src/components/OrderEmptyState.tsx` as a designed state occupying the identical footprint of a populated line list — not an error, not a loading state (FR-025)
- [X] T052 [US2] Implement `src/components/PanelFooter.tsx` rendering subtotal, discount, and total as three distinct figures through `<Amount>`, inside the reserved `--size-panel-footer-block` track. Discount is the display-only fixture value — no entry, no calculation, no authorization (FR-026, spec Assumptions, Constitution Principle VIII)
- [X] T053 [US2] Wire `INCREMENT` and `DECREMENT` dispatch plus the derived subtotal/total selectors through `src/components/OrderPanel.tsx` and `src/screens/TillScreen.tsx` — `REMOVE` was also specified here, but no control ever dispatched it and it was removed during the end-to-end test pass (see `data-model.md`); FR-023 makes decrementing past 1 the way a line leaves the order
- [X] T054 [US2] Run T047, T048, and T049 to green at both viewports, then verify `pnpm build` and `cargo build --manifest-path src-tauri/Cargo.toml` pass

**Checkpoint**: Order correction works and position stability is proven by measurement.

---

## Phase 5: User Story 3 - Read the payment area and the change due (Priority: P3)

**Goal**: A payment area in a visibly different register — cash preselected, a permanently visible keypad, and a change-due figure that is unmistakably the largest text on the screen.

**Independent Test**: With an order on screen, enter a range of received amounts via the keypad and read the resulting change due. Verify prominence, legibility at five digits, the distinct underpayment treatment, and that the method selector defaults to cash.

### Tests for User Story 3

- [X] T055 [P] [US3] Write `tests/e2e/us3-payment.spec.ts`: the method selector reads cash on load with no cashier action (FR-027); entering an amount via the keypad shows change due as received minus total and recalculates as entry changes (FR-029); a received amount below the total renders in a treatment visually distinct from a positive change (FR-030); the keypad is present, in the same position, and reachable without scrolling at 1366×768 in every state (FR-031, FR-031a)
- [X] T056 [P] [US3] Write `tests/e2e/change-prominence.spec.ts`: read the computed font size of every text element inside the payment area and assert the change-due figure's is strictly the largest, in every state including zero, positive, and negative (FR-028, SC-004)

### Implementation for User Story 3

- [X] T057 [US3] Implement `src/components/PaymentArea.tsx` inside the reserved `--size-payment-block` track, in the quieter, larger, unmistakably different register FR-046 requires: keypad inline-start, method selector / amount received / change due stacked inline-end (research.md R2)
- [X] T058 [US3] Implement `src/components/MethodSelector.tsx` offering cash and bank with cash preselected, both options carrying text labels. Selecting changes the selection and nothing else — nothing is processed or recorded (FR-027, Constitution Principle V, spec Assumptions)
- [X] T059 [US3] Implement `src/components/Keypad.tsx` as a 3×4 grid of `--size-touch-key` keys (0–9, `00`, `⌫`) permanently visible in fixed space — never on demand, never overlaying, never dismissible (FR-031, FR-031a, FR-032, Constitution Principle XI)
- [X] T060 [US3] Implement `src/components/ChangeDue.tsx` rendering through `<Amount>` at `--text-change`, with the underpayment case using `--color-alert` as a genuinely distinct treatment rather than a formatting variant of a positive amount (FR-028, FR-030)
- [X] T061 [US3] Wire keypad entry and method selection dispatch through `src/screens/TillScreen.tsx`, with the five-digit entry cap enforced by the reducer rather than by the component
- [X] T062 [US3] Run T055 and T056 to green at both viewports, then verify `pnpm build` and `cargo build --manifest-path src-tauri/Cargo.toml` pass

**Checkpoint**: All three interactive stories are independently functional.

> **Verification-task caveat — T038, T046, T054, T062.**
>
> Each of these four tasks reads "verify `pnpm build` … and `cargo build
> --manifest-path src-tauri/Cargo.toml` pass". The **frontend half of every one
> of them was run and passes**: `pnpm check:tokens` (0 findings), `eslint .`
> (0 findings), `tsc -b`, `vite build`, `pnpm test` (61 unit assertions), and
> `pnpm test:e2e` (100 Playwright assertions, both viewport projects).
>
> The **`cargo build` half was not run**, for the same machine reason recorded
> against T014: `cargo` is not on PATH and the MSVC linker is absent, so the
> `x86_64-pc-windows-msvc` target cannot link. Nothing in `src-tauri/` was
> touched by Phases 2–5 — this feature adds no Rust commands and no plugins —
> so nothing here is known-bad, but Constitution Principle XIV's `cargo build`
> gate remains **unverified** until the Visual Studio Build Tools with the
> "Desktop development with C++" workload are installed.

---

## Phase 6: User Story 4 - Inherit the system on the next screen (Priority: P4)

**Goal**: Prove the token surface is a real contract — one central definition, zero hardcoded values, and a category colour changeable in one place.

**Independent Test**: Search the till screen implementation for hardcoded colour, font-size, and spacing values. Zero results is a pass. Every token resolves from `src/styles/theme.css`.

- [X] T063 [P] [US4] Write `tests/unit/tokens.test.ts` walking the `CategoryId` union and asserting each `--color-cat-<id>` and `--color-cat-<id>-ink` resolves to a defined, distinct value in `src/styles/theme.css` — adding a category without adding a ramp value must fail the suite (FR-002a, SC-013a, contracts/tokens.md contract test)
- [X] T064 [P] [US4] Write `tests/e2e/ramp-single-source.spec.ts` asserting that every appearance of a category — tab, card tile, line row — resolves to the same ramp value, so changing one token updates them all with no other edit (SC-013a)
- [X] T065 [US4] Run `pnpm check:tokens` across the completed `src/**` and drive it to zero findings. Every fix is a **new token in `theme.css`**, never an allowlist entry — the allowlist stays empty (FR-007, SC-002)
- [X] T066 [US4] Run ESLint across `src/**` and drive both custom rules to zero findings: no Tailwind arbitrary values, and no physical-direction utility or CSS property anywhere (FR-011, Constitution Principle X)
- [X] T067 [US4] Verify against `contracts/tokens.md` that the core palette holds 4–6 structural values and no seventh has crept in, that every `--text-*` and `--space-*` token in the contract exists, and that no Tailwind default palette or default type-scale class is used anywhere in `src/**` (FR-001, FR-008)

> **Phase 6 result.** `pnpm check:tokens` reports 0 findings across 21 scanned
> files and the allowlist is still empty. `eslint .` exits 0 with both custom
> rules bound to `src/**`. `tests/unit/tokens.test.ts` (24 assertions) and
> `tests/e2e/ramp-single-source.spec.ts` (20 assertions across both viewports)
> are green — the latter proves single-sourcing by *overriding* the token at
> runtime and re-measuring the tab, the card, and the line row, which static
> equality alone could not distinguish from three sources that happen to agree.
>
> **T067 found one real violation**, now fixed: `ChangeDue.tsx` carried
> Tailwind's `leading-none`, a default-type-scale utility that overrode
> `--text-change--line-height` on the largest figure on the screen. None of the
> three mechanical FR-007 layers can see it — it contains no hex, no `px`, and
> no `rem` — so it took reading the generated CSS. Recorded in design-plan.md
> §7.3. The core palette holds at six structural values, every contract token
> exists, and no Tailwind default palette or type-scale class remains in
> `src/**`.

**Checkpoint**: The token surface is verifiably the single source of truth the next feature inherits.

---

## Phase 7: Polish & Cross-Cutting Concerns

- [X] T068 [P] Write `tests/e2e/western-digits.spec.ts` running a regex over the rendered `textContent` of the whole screen asserting **zero** Arabic-Indic digit glyphs (`٠`–`٩`) anywhere, in every state (FR-005a, SC-006)
- [X] T069 [P] Write `tests/e2e/viewport-fit.spec.ts` asserting no horizontal scroll and no clipped element at exactly 1366×768 and 1920×1080 (FR-013, SC-005)
- [X] T070 [P] Write `tests/e2e/focus-and-motion.spec.ts`: tab through every interactive element asserting a visible focus ring on each (FR-033), and re-run the suite with `prefers-reduced-motion: reduce` asserting the screen is fully functional with animation suppressed (FR-034, SC-011)
- [X] T071 [P] Write `tests/e2e/touch-targets.spec.ts` asserting every item card measures ≥ 90px on its shorter side and every primary action button and keypad key measures ≥ 60px in height, at both viewports (FR-006, FR-031a, SC-008)
- [X] T072 [P] Write `tests/e2e/no-load-motion.spec.ts` asserting no animation runs on load and no ambient animation runs at rest; every animation present must be traceable to confirming a specific user action (FR-035, FR-047, SC-016)
- [X] T073 Audit every control on the screen for a text label and fix any icon-only control found — staff turnover is high and nothing may require prior knowledge of the software (FR-048, SC-015)
- [X] T074 Audit all Arabic copy in `src/**` against FR-050: plain, active, naming things as restaurant staff name them rather than as the data model does, with a control and its confirmation using the same word
- [X] T075 Capture Playwright screenshots of the till screen at 1366×768 and 1920×1080 and commit them to `specs/001-design-system-till-shell/`
- [X] T076 Write the post-implementation critique into §7 of `specs/001-design-system-till-shell/design-plan.md`: the captured screenshots judged in writing against `design-brief.md`, re-running the FR-043/FR-044/FR-045/FR-046 checks against what was actually built rather than what was planned (FR-036, SC-012, Constitution Principle XIV)
- [X] T077 Walk `docs/planspec.md`'s scope-guard list and confirm none of it appeared: no database or migrations, no Rust commands or Tauri plugins, no auth, no shifts, no discount logic, no payment recording, no printing, no reports, no settings, no item management, no image upload, and no screen other than the till
- [X] T078 Run the full quickstart.md validation end to end — `pnpm install`, `pnpm dev`, `pnpm test`, `pnpm test:e2e`, `pnpm check:tokens`, `pnpm build`, `cargo build --manifest-path src-tauri/Cargo.toml` — and confirm every command behaves as documented

> **Phase 7 result.**
>
> Green: `pnpm install`, `pnpm test` (85 unit assertions across 4 files),
> `pnpm test:e2e` (**170 Playwright assertions**, both viewport projects, 0
> failures), `pnpm check:tokens`, and `pnpm build`. `pnpm dev` serves
> http://localhost:1420 — exercised by Playwright's own `webServer`, as
> quickstart.md documents. Every command behaves exactly as written.
>
> **T072 found a gap against the approved design plan**, now fixed: §5 promises
> exactly one animation — the added-line confirm flash — and `theme.css` had
> carried the `.motion-confirm` rule and the `--motion-confirm` token since
> T027 with **no component ever applying the class**. It is now wired in
> `OrderLineRow.tsx`, keyed on quantity change, cleared on `animationend` (not
> by remounting the row, which would drop keyboard focus from the button just
> pressed). Suppression stays entirely in CSS, so reduced motion needs no JS
> branch. Recorded in design-plan.md §7.3.
>
> Also corrected while writing T070: `test.use({ reducedMotion: 'reduce' })`
> does not reach the page in this project configuration. The spec now calls
> `page.emulateMedia({ reducedMotion: 'reduce' })` and **asserts the preference
> actually took** before asserting anything about it — without that guard the
> whole reduced-motion block passed for the wrong reason.
>
> T073 (no icon-only control) and T074 (FR-050 copy) passed with no fixes
> required: every control carries a word or a self-labelling numeral, and the
> copy uses staff vocabulary throughout (`كاش`, `بنك`, `حذف`, `أقل`, `أكثر`,
> `ملاح` rather than the pan-Arab `يخنة`). T077's scope walk is clean —
> `src-tauri/src/main.rs` is a bare builder with no commands and no plugins, and
> there is no persistence, auth, printing, reporting, settings, item management,
> image upload, or second screen anywhere in `src/**`.
>
> **Still blocked, for the machine reason recorded at T014:** `cargo build
> --manifest-path src-tauri/Cargo.toml`. Re-checked at T078 — `cargo` is not on
> PATH, there is no `~/.cargo/bin/cargo.exe`, and no Visual Studio or Build
> Tools installation exists, so the `x86_64-pc-windows-msvc` target cannot
> link. Nothing in `src-tauri/` was touched by any phase of this feature.
> Constitution Principle XIV's `cargo build` gate is **unverified**, and
> installing the Visual Studio Build Tools with the "Desktop development with
> C++" workload is what clears it.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 (Setup)**: No dependencies — starts immediately
- **Phase 2 (Foundational)**: Depends on Phase 1. **Blocks every user story.** Contains the T023 human-approval hard stop, which blocks T024 onward
- **Phase 3 (US1)**: Depends on Phase 2 complete
- **Phase 4 (US2)**: Depends on Phase 3 — US2's quantity controls and footer live inside the panel US1 builds
- **Phase 5 (US3)**: Depends on Phase 4 — change due is computed from the total US2's footer establishes
- **Phase 6 (US4)**: Depends on Phases 3–5 — it audits the completed implementation
- **Phase 7 (Polish)**: Depends on all user stories complete

### The one non-negotiable ordering constraint

**T015 → T023 → T024.** The design plan is produced, critiqued, revised, and
**approved by a human** before a single token value or component exists. This is
FR-009, SC-013, and Constitution Principle XIII, and the gate is visible as a
status line in `design-plan.md` rather than remembered.

### Within each user story

- Tests are written and confirmed failing before implementation
- Tokens (Phase 2) before components
- `formatSDG` and `<Amount>` before anything that renders an amount
- The reducer before anything that dispatches to it
- Each story ends with `pnpm build` and `cargo build` passing

### Story independence, honestly stated

US1 is genuinely independently demonstrable. US2 and US3 are independently
*testable* — each has its own spec file asserting its own acceptance scenarios —
but they are not independently *deliverable*, because they render inside the
panel US1 builds. Claiming otherwise would be a fiction. US4 is an audit of the
other three and can only run after them.

### Parallel Opportunities

- Phase 1: T003–T009 and T011–T012 all run in parallel — separate config files
- Phase 2: T028 (money test) and T030 (fixture types) run in parallel with each other; T024–T026 touch the same file and must be sequential
- Within each story phase, all `[P]` test tasks run in parallel — separate spec files
- Phase 7: T068–T072 are five independent spec files and run in parallel

---

## Parallel Example: Phase 1 Setup

```bash
# Launch the independent configuration tasks together:
Task: "Configure tsconfig.json with strict: true"
Task: "Wire Tailwind v4 CSS-first in vite.config.ts"
Task: "Configure Vitest in vitest.config.ts"
Task: "Configure Playwright with two viewport projects"
Task: "Add the ESLint arbitrary-value ban"
Task: "Add the ESLint physical-direction ban"
Task: "Write scripts/check-tokens.mjs"
```

## Parallel Example: User Story 2 tests

```bash
# Three independent spec files, launched together:
Task: "tests/e2e/us2-quantities.spec.ts"
Task: "tests/e2e/position-stability.spec.ts"
Task: "tests/e2e/five-digit-amounts.spec.ts"
```

---

## Implementation Strategy

### MVP First (User Story 1)

1. Phase 1 Setup — the repository builds and rejects hardcoded values
2. Phase 2 Foundational — **including the T023 approval stop**
3. Phase 3 User Story 1
4. **STOP and VALIDATE**: browse every category, add items, confirm the grid filters and the panel accumulates
5. Demo — a fully navigable menu browser on the real token system

### Incremental Delivery

1. Setup + Foundational → tokens, money, fixtures, and state machine proven by unit tests
2. Add US1 → demo the menu browser (MVP)
3. Add US2 → demo order correction with measured position stability
4. Add US3 → demo change due and the always-present keypad
5. Add US4 → prove the token contract holds
6. Polish → screenshots critiqued, both builds green, feature complete

### Why this is not a parallel-team feature

One screen, one process, twelve components sharing one grid frame and one
reducer. Splitting US1/US2/US3 across developers would mean three people editing
`TillScreen.tsx` and `OrderPanel.tsx` at once. Sequential delivery in priority
order is the correct strategy here.

---

## Notes

- `[P]` means different files with no dependency on incomplete work
- Every task ends with the Constitution XIV build gate before it is considered done
- Never format an amount in a component — call `<Amount minor={…} />`
- Never write a physical direction — `margin-inline-start`, not `margin-left`
- A `check:tokens` failure is fixed by adding a token, never by adding an allowlist entry
- Commit after each task or logical group
