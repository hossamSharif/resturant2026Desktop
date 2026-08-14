# Implementation Plan: Design System & Till Screen Shell

**Branch**: `001-design-system-till-shell` | **Date**: 2026-08-14 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `/specs/001-design-system-till-shell/spec.md`, technical direction from `docs/planspec.md`

## Summary

Establish the token system every later screen inherits — palette, category
ramp, three bundled Arabic type faces, spacing, touch-target floors — defined
once in `src/styles/theme.css` under Tailwind v4's `@theme`, and prove it by
building the till screen as a presentational shell over realistic fixture data.

The technical shape is deliberately small: a Tauri v2 shell that builds but is
not the verification target, React 19 + TypeScript strict + Vite, a single
`useReducer` holding the entire order and payment state, and one `money.ts`
module that is the only place a monetary amount becomes a string. No database,
no Rust commands, no persistence.

Two things carry disproportionate weight and were resolved in Phase 0 before
any design work:

- **The type faces and their licences** — three SIL OFL 1.1 families,
  self-hosted, verified as redistributable inside a desktop application.
- **The category tab band** — eight Arabic tabs, fixed height, no wrap, no
  scroll, at 1366×768. Resolved by making the rail full-width above the panel,
  which buys 158px per tab instead of 94px and removes the need for abbreviated
  labels. This decision fixes the grid width and therefore the card size, so it
  had to come first.

FR-007's "tokens once, referenced everywhere" is enforced mechanically — an
ESLint ban on Tailwind arbitrary values, an ESLint ban on physical-direction
utilities, and a `check-tokens` grep — all wired into `pnpm build`. SC-002
claims zero hardcoded values; without a failing check that claim is
unverifiable and will quietly stop being true.

## Technical Context

**Language/Version**: TypeScript 5.x (`strict: true`), React 19, Rust (stable) for the Tauri shell only
**Primary Dependencies**: Tauri v2 (shell only — no commands, no plugins), Vite, Tailwind v4 (CSS-first `@theme`)
**Storage**: None. Fixture data in `src/fixtures/menu.ts`; order state in memory, discarded on reload
**Testing**: Playwright (chromium only, two viewport projects: 1366×768 and 1920×1080) + Vitest for pure functions
**Target Platform**: Windows 10/11 64-bit, WebView2. Verification runs against `pnpm dev` on `http://localhost:1420`
**Project Type**: Desktop application (Tauri v2), frontend-only for this feature
**Performance Goals**: No layout shift as fixture data renders (FR-035); no motion on load (SC-016); cashier locates and adds any item in under 5s by touch (SC-001)
**Constraints**: Permanently offline — no CDN, no font link, no telemetry. RTL from the document root, logical properties only. Item cards ≥ 90px shorter side, primary buttons and keypad keys ≥ 60px height. No horizontal scroll or clipping at 1366×768
**Scale/Scope**: One screen. 8 categories, ~60 fixture items, ~12 components

**State management**: React `useReducer` only. No Zustand, no Redux, no query
library. The order summary is one reducer over local state that persists
nothing; a state library here would be over-engineering.

**Unknowns**: none remaining. Both NEEDS CLARIFICATION items — font
selection/licence and the tab band mechanism — are resolved in
[research.md](./research.md).

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

Evaluated against `.specify/memory/constitution.md` v1.0.0.
**Initial evaluation: PASS. Post-Phase-1 re-evaluation: PASS.** No entries in
Complexity Tracking.

Many gates are N/A because this feature has no database, no native layer, and
no financial persistence — by design, per the spec's Out of Scope list. An N/A
here is a scope statement, not a deferral of a requirement that applies.

| # | Gate | Status |
|---|------|--------|
| I | Offline-only; no network/telemetry dependency; single terminal, single SQLite file | **PASS** — Tauri v2 shell scaffolded and building from the first commit. Fonts self-hosted as bundled `woff2`; no CDN, no Google Fonts link. Fixture images are bundled assets. Zero network calls. No SQLite in this feature. |
| II | All money as integer minor units; formatting only at presentation boundary | **PASS** — `number` in minor units throughout, fixtures included. `formatSDG` in `src/lib/money.ts` is the only formatter; `<Amount>` is the only renderer. No component formats an amount. |
| III | `orders` / `order_items` / `payments` append-only; voids are new rows with actor + reason | **N/A** — no persistence in this feature. |
| IV | `order_items` carries `name_at_sale`, `unit_price_at_sale`, `category_name_at_sale` | **N/A** for storage. `OrderLine` copies name and unit price at add time anyway, so the lifecycle feature inherits the correct shape. |
| V | `payments` many-to-one to `orders`; cash and bank reported separately | **N/A** for schema. The method selector offers cash and bank with cash preselected (Principle V's methods), and changes the selection only — nothing is processed or recorded. |
| VI | Every order bound to an open shift; bank payments excluded from drawer reconciliation | **N/A** — no shifts, no reconciliation. |
| VII | Argon2id PIN, rate-limited; admin/cashier roles; acting `user_id` on every financial mutation | **N/A** — no auth, no financial mutation. |
| VIII | Order-level discounts only; over-threshold requires admin PIN | **PASS** — discount is a display-only fixture value on the order-level footer. No entry, no calculation, no authorization. |
| IX | Single canvas renderer for preview and print; printing decoupled from commit | **N/A** — no printing. |
| X | RTL default; CSS logical properties only; bundled Arabic font; numerals LTR | **PASS** — `dir="rtl"` on `<html>`, set once. Physical-direction utilities banned by ESLint rather than by review. Three bundled Arabic faces. Amounts rendered LTR by the shared `<Amount>` component, in Western Arabic digits (FR-005a), asserted by a Playwright regex over `textContent`. |
| XI | Cards ≥ 90px, primary buttons ≥ 60px; on-screen keypad for every numeric input | **PASS** — cards ~189×220 at 1366; keypad keys 92×68; keypad permanently visible in the payment area, occupying fixed space in every state. Change due is the largest text on the screen, asserted by computed font size. |
| XII | Images as files, WebP ≤ 400×400; no-image tile is a designed state | **PASS** on the part that binds. Fixture images are bundled static assets — the upload/resize/storage rules apply from the item-management feature, per the spec's Assumptions. The image-less card is a designed category-coloured tile with the name set large, covering ~⅓ of the fixture set. |
| XIII | UI work loads `frontend-design`, two-pass token plan, derives from `design-brief.md` | **PASS** — enforced as a hard stop. `design-plan.md` carries a gate status line; no component code may be written until it reads APPROVED. The plan is produced by the first tasks, which load `frontend-design` first. |
| XIV | Unit tests first for money/state machine; Playwright screenshot critique; `pnpm build` + `cargo build` | **PASS** — Vitest specs for `formatSDG` and the order reducer are written before their implementations. Playwright chromium-only at both viewports. Screenshot critique recorded in `design-plan.md` §7 before completion. Both builds gate every task. |
| XV | Nightly backup retained 30 days; forward-only versioned migrations | **N/A** — no database. |
| XVI | Contains nothing from the v1 out-of-scope list | **PASS** — no tables, customers, inventory, KDS, multi-terminal, cloud, loyalty, online ordering, suppliers, split payments, line-level discounts, or verification workflow. |

### Scope guard

`docs/planspec.md` names these as defects if they appear in the task list, and
this plan contains none of them: database or migrations, Rust commands or Tauri
plugins, authentication, shifts, discount logic, payment recording, printing or
canvas rendering, reports, settings, item management, image upload, or any
screen other than the till.

## Project Structure

### Documentation (this feature)

```text
specs/001-design-system-till-shell/
├── plan.md              # This file
├── spec.md              # Feature specification
├── research.md          # Phase 0 — font licences, tab band solution, FR-007 enforcement
├── design-plan.md       # The FR-009 gate: plan, critique, revisions, approval status
├── data-model.md        # Phase 1 — fixture and runtime shapes only, no schema
├── quickstart.md        # Phase 1 — dev, tests, token check, build gates
├── contracts/
│   └── tokens.md        # Phase 1 — the token surface later features inherit
├── checklists/
└── tasks.md             # Phase 2 output (/speckit-tasks — NOT created by /speckit-plan)
```

### Source Code (repository root)

```text
src/
├── main.tsx
├── App.tsx
├── styles/
│   └── theme.css              # @theme — THE single token definition (FR-007)
├── assets/
│   └── fonts/                 # 3 self-hosted woff2 subsets + each family's OFL.txt
│       ├── reem-kufi/
│       ├── ibm-plex-sans-arabic/
│       └── vazirmatn/
├── lib/
│   ├── money.ts               # formatSDG — the only money formatter
│   └── orderReducer.ts        # the whole of order + payment state
├── fixtures/
│   ├── menu.ts                # 8 categories, real Arabic items, SDG prices
│   └── images/                # bundled static assets
├── components/
│   ├── Amount.tsx             # the only component that renders a money figure
│   ├── CategoryRail.tsx       # full-width fixed top rail (FR-016)
│   ├── ItemGrid.tsx           # independent scroll container (FR-020)
│   ├── ItemCard.tsx           # with-image and designed image-less states (FR-019)
│   ├── OrderPanel.tsx         # pinned inline-end, fixed width (FR-014)
│   ├── OrderLineRow.tsx       # qty controls (FR-022, FR-023)
│   ├── OrderEmptyState.tsx    # same footprint as populated (FR-025)
│   ├── PanelFooter.tsx        # subtotal / discount / total (FR-026)
│   ├── PaymentArea.tsx        # different register (FR-046)
│   ├── MethodSelector.tsx     # cash default (FR-027)
│   ├── ChangeDue.tsx          # largest text on screen (FR-028, FR-030)
│   └── Keypad.tsx             # permanently visible (FR-031)
└── screens/
    └── TillScreen.tsx         # the CSS Grid frame with reserved tracks

tests/
├── unit/                      # Vitest — money.test.ts, orderReducer.test.ts, fixtures.test.ts
└── e2e/                       # Playwright — chromium, 1366×768 and 1920×1080

scripts/
└── check-tokens.mjs           # FR-007 enforcement grep

src-tauri/                     # Tauri v2 shell. Builds. Contains no commands.
```

**Structure Decision**: Single frontend project at the repository root, which is
the standard Tauri v2 layout — `src/` for the React application, `src-tauri/`
for the Rust shell. No backend directory and no packages workspace: there is
one screen, one process, and no native surface in this feature. Components are
flat under `src/components/` rather than nested by feature, because there is
exactly one feature and premature foldering would be its own kind of noise.

## Key design decisions carried from `docs/planspec.md`

Recorded here so `/speckit-tasks` inherits them rather than re-deriving them.

**Token architecture.** One CSS file, `src/styles/theme.css`, under `@theme`.
No parallel JS token object — a second source of truth is exactly what FR-007
forbids. The category ramp is keyed by category name
(`--color-cat-grills`), never by index; index naming is how FR-002a gets broken
six weeks after it is written. Full token surface in
[contracts/tokens.md](./contracts/tokens.md).

**The FR-009 hard stop.** The task list must order the work so that:
(1) the design plan is produced, (2) it is critiqued in writing for genericness
including the explicit FR-044 check against the three AI-default looks,
(3) it is revised with the changes stated and reasoned, (4) **execution stops
and waits for human approval**, and only then (5) `theme.css` is written, and
only then components. No implementation task may begin before step 4 completes.
The gate lives in [design-plan.md](./design-plan.md) as a status line, so it is
visible rather than remembered.

**Layout.** `dir="rtl"` on `<html>`, set once. Logical properties only,
enforced by lint. CSS Grid for the screen frame with **fixed track sizes** for
the tab rail, panel footer, payment area, and keypad — reserved in the grid
definition, never derived from content. That is what makes FR-015, FR-025, and
SC-003 structural: the empty state and the overflowing state produce identical
bounding boxes because content cannot influence the tracks.

**Money.** `number` in minor units everywhere, fixtures included.
`formatSDG(minorUnits: number): string` produces the FR-012a display string —
whole pounds, comma separator, `ج.س`, never a decimal fraction. Every rendered
amount goes through `<Amount>`, which applies `tabular-nums` and the LTR
isolation FR-012 needs, in one place rather than as a repeated `dir` attribute.

**Testing.** Playwright chromium-only against `pnpm dev` on port 1420, two
viewport projects at exactly 1366×768 and 1920×1080. Coverage per user story:
category filtering and selected-tab state; tap-to-add and tap-again-to-increment;
quantity increase, decrease, removal, empty state; independent scrolling of grid
and line list with rail, footer, payment area, and keypad staying fixed; change
due recalculating and the distinct underpayment treatment. Plus the measured
assertions that the success criteria actually require:

- Bounding boxes of footer, payment area, and keypad identical across empty,
  one-line, and overflowing orders (SC-003) — measured, not screenshotted.
- Computed font size of change due greater than every other element in the
  payment area (SC-004).
- Five-digit total and change rendering with no panel width change (SC-010).
- Visible focus on every interactive element (FR-033).
- A regex over `textContent` asserting zero Arabic-Indic digit glyphs anywhere
  (SC-006) — cheap, and it catches locale-formatting mistakes.

Vitest covers `formatSDG` (separator placement, five digits, zero, negative) and
the order reducer (add, increment, decrement to removal, totals), both written
before their implementations.

**Fixtures.** `src/fixtures/menu.ts`, typed against `CategoryId`. Real Arabic
restaurant items and plausible Sudanese Pound prices — placeholder text is a
defect under FR-037, because layout bugs in Arabic surface only with real
Arabic. Constraints (three-item category, twenty-plus category, ~⅓ without
images, wrapping and truncating names, five-digit-capable prices) are asserted
by a unit test, not left to inspection.

## Deviations from `docs/planspec.md`

Two, both minor and both flagged rather than silently applied:

1. **`formatSDG` signature.** The planspec writes
   `formatSDG(minorUnits: string)` while also fixing amounts as `number` in
   minor units throughout. `number` is used, per Constitution Principle II.
2. **`design-plan.md` content.** The planspec lists it among this phase's
   deliverables. This command has created it as a **structured, gated scaffold**
   — every required section, the critique framework, the FR-044 checklist, and
   the settled constraints from `research.md` — but has not filled in the
   palette, type scale, wireframes, or signature element. Producing those here
   would bypass the `frontend-design` two-pass process that FR-009 and
   Constitution Principle XIII require, and would present un-critiqued design
   decisions as agreed ones. They are the first tasks in `tasks.md`, behind the
   skill load.

## Complexity Tracking

> No Constitution Check violations. This table is intentionally empty.

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| — | — | — |
