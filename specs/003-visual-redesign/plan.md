# Implementation Plan: Reference-Led Visual Redesign

**Branch**: `003-visual-redesign` | **Date**: 2026-08-18 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `/specs/003-visual-redesign/spec.md`

## Summary

Rebuild the visual layer of the application to match `design/reference/oreder.png`
(till) and `design/reference/manage.png` (admin), changing nothing about what the
application does. Feature 001's "enamelled counter" token surface — zero radius,
no shadows, saturated plates — is replaced by the reference's language: soft
mint/teal palette, a 12px card and 8px button radius, one very soft shadow, and
Rubik throughout. The two registers (Constitution XI) become one shared token set
plus two size-and-density scales selected by a `data-register` attribute on a
layout wrapper.

The technical approach has five load-bearing decisions:

1. **Token values are extracted mechanically, not estimated.** A committed Node
   script, `scripts/extract-reference-tokens.mjs`, samples named pixel
   coordinates from the two reference images with `sharp` and emits
   `design/reference/extracted-tokens.json`, recording for each value its source
   image, coordinate, and — for geometry that cannot be sampled by colour — its
   measurement method. That file is the evidence for FR-008 and acceptance
   scenario 1, and re-running the script reproduces it exactly.
2. **Two registers over one token set.** Shared colour, tint family, radius,
   shadow, and type families live in Tailwind v4's `@theme`. Register-varying
   values — card minimum, button height, gutter, type step, control padding —
   are plain CSS custom properties redefined under `[data-register="till"]` and
   `[data-register="admin"]`. Components read `var(--…)`; the wrapper decides.
   One component serves both registers.
3. **The category tint is a pure function of the category's primary key.** An
   in-repo FNV-1a hash (never a platform hash — SC-002a requires cross-machine
   stability) selects from an ordered list of semantically named tints. Nothing
   persisted, no schema change, no numeric index naming.
4. **Illustrations are name-keyed, not hashed.** A static map from normalised
   Arabic category name to a bundled SVG, with a deliberate neutral default. A
   wrong tint is cosmetic; a coffee cup on the grills category is not.
5. **Two blockers precede Story 1.** The pre-redesign behavioural baseline
   (FR-031a–c) and the screen-registry additions (FR-033a) are captured before a
   single token changes. After the first token lands the baseline is
   unrecoverable.

Verification runs entirely on the existing layer-1 Playwright setup (dev server,
`invoke` mocked) at both viewport projects. Two Article XIII gates, and only two:
the token surface, and the item card with the till screen approved jointly.

## Technical Context

**Language/Version**: TypeScript 5.9, React 19, Node ≥ 20 (for the extraction
script). Rust 1.75+ / Tauri v2 present but **untouched by this feature**.
**Primary Dependencies**: Tailwind CSS v4 (`@theme` + plain custom properties),
Vite 7. New dev dependency: `sharp` (extraction script only, not shipped). New
runtime dependencies only if FR-028 primitives are adopted: Radix UI primitives
via shadcn/ui, plus `@radix-ui/react-direction` for `DirectionProvider`.
**Storage**: SQLite via `rusqlite` — **unchanged**. No migration, no schema
change, no new setting (FR-002, SC-011).
**Testing**: Playwright (chromium, projects `1366` and `1920`) against the Vite
dev server with the native bridge mocked; Vitest for TS units (tint hash
determinism, contrast re-derivation); `scripts/check-tokens.mjs` and ESLint
inside `pnpm build`. `cargo test` unchanged and must still pass.
**Target Platform**: Windows 10/11 64-bit, WebView2 webview, single terminal,
permanently offline.
**Project Type**: Desktop application — React/TypeScript frontend over a Tauri v2
Rust shell. This feature is **frontend-only**; the only permitted `src-tauri`
change is a bundled font or illustration asset.
**Performance Goals**: Zero layout shift on data load per screen (SC-017); no
network request over a full session (SC-007); fonts render from bundled files
with `font-display: block` so no reflow occurs on face swap.
**Constraints**: RTL with logical directional properties only — a physical
property must **fail the build**, not warn (FR-017), and zero physical properties
may appear on the rendered page (SC-003, a separate runtime assertion). Till
register: cards ≥ 90px on the shorter side, primary buttons ≥ 60px. Admin
register: reference density, ~40px buttons. No clipping or horizontal scrolling
at 1366×768 or 1920×1080. No decimal separator anywhere in money.
**Scale/Scope**: 15 screens across 12 screen groups; ~35 components in
`src/components`; one token file, `src/styles/theme.css`. The screen registry
`tests/e2e/helpers/screens.ts` currently carries 33 entries and gains at least
two (the till screen and the cash payment screen).

No NEEDS CLARIFICATION items remain. The five spec clarifications of 2026-08-18
resolved tint derivation, baseline capture, gate granularity, difference
classification, and newly-registered-screen failures; Phase 0 research resolves
the Rubik licence, the sampling approach, and the shadcn/Radix integration.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

Evaluated against `.specify/memory/constitution.md` **v1.2.0** (the template's
header said v1.1.0; the governing document is v1.2.0, amended 2026-08-18, and
Article XIII's rationale names this feature directly).

**Initial evaluation (pre-Phase 0)** and **post-design re-evaluation** are
identical — Phase 1 introduced no new gate exposure, because the design adds no
native surface, no data, and no capability.

| # | Gate | Status |
|---|------|--------|
| I | Offline-only; no network/telemetry dependency; single terminal, single SQLite file; `rusqlite` in Rust, domain-level commands across IPC, no SQL from the frontend | **PASS** — no command touched. Fonts and illustrations are bundled; SC-007 asserts zero outbound requests by route interception over a full session, which is also what proves the fonts are local. `sharp` is a dev-time dependency of a script that reads two committed PNGs; it ships nothing. |
| II | All money as integer minor units; formatting only at presentation boundary | **PASS** — `formatSDG` / the LTR-isolating primitive are the only money renderers, unchanged in arithmetic. FR-025 adds `font-variant-numeric: tabular-nums` at that same boundary. |
| III | `orders` / `order_items` / `payments` append-only; voids are new rows with actor + reason | **N/A** — presentation only; no write path changes. FR-001/SC-011 forbid any. |
| IV | `order_items` carries `name_at_sale`, `unit_price_at_sale`, `category_name_at_sale`; no financial joins to `items` | **N/A** — schema untouched. Note the tint hashes the **category primary key**, which is not a financial join and is not persisted. |
| V | `payments` many-to-one to `orders`; cash and bank reported separately | **PASS** — FR-004 freezes the two methods; scenario 4 of Story 6 keeps cash and bank as separate figures through the redesign. |
| VI | Every order bound to an open shift; bank payments excluded from drawer reconciliation | **N/A** — no behaviour change. SC-018 re-asserts feature 002's shift criteria after the redesign. |
| VII | Argon2id PIN, rate-limited; admin/cashier roles; acting `user_id` on every financial mutation | **N/A** — auth untouched. PIN entry and the admin authorization prompt are restyled only (Story 4). |
| VIII | Order-level discounts only; over-threshold requires admin PIN; gross/discount/net reported separately | **PASS** — FR-005 freezes the totals block to subtotal, discount, total; Story 6 scenario 4 keeps gross/discount/net as three lines. |
| IX | Single canvas renderer for preview and print; printing decoupled from and after commit | **PASS** — the receipt canvas renderer is deliberately **out of scope**: it renders to thermal paper, not to the screen token surface. The print retry banner is restyled (Story 4); `--print-paper` / `--print-ink` survive unchanged. |
| X | RTL default; CSS logical properties only; bundled Arabic font; numerals LTR | **PASS** — FR-017 escalates the physical-property rule to build-blocking and extends it to plain CSS; FR-018 collapses the permitted LTR element to one primitive using `dir="ltr"` + `unicode-bidi: isolate`; FR-025 keeps the Arabic face bundled and subset. |
| XI | Every screen assigned to a register. Till (XI-a): cards ≥ 90px, primary buttons ≥ 60px, on-screen keypad for every numeric input. Admin (XI-b): reference density permitted. Both: text label on every control, no clipping at 1366×768 and 1920×1080 | **PASS** — the register is one `data-register` attribute on a layout wrapper, so FR-012's "exactly one" is mechanically assertable from the registry. SC-005 measures every till card and primary button by bounding box; the reference's density is applied to admin **only**, and Article XI-a's "explicitly NOT applied here" is the constraint the till size scale is written against. |
| XII | Images as files (filename in DB), WebP ≤ 400×400; no-image tile is a designed state | **PASS** — image storage untouched. Story 2 is precisely this article's "designed first-class state" requirement, raised to a gated pass because the reference solves the problem with photography this client will not supply. |
| XIII | UI work loads `frontend-design`; second pass critiques divergence from the `design-brief.md` reference; no hardcoded colour/size/radius/shadow/spacing; completion requires a written itemised comparison against the reference | **PASS** — FR-035 carries the skill requirement into every UI task; the token check and the arbitrary-value lint rule are extended to radius and shadow, which feature 001's versions did not cover; FR-034/FR-034a make the written comparison a per-story artifact against a pre-frozen exclusion list. Two gates recorded in `design-plan-003.md`. |
| XIV | Playwright screenshot critique; unit tests first for money/shift/state machine; `pnpm build` + `cargo build` | **PASS** — money, shift, and state-machine logic is untouched, so no new pre-implementation unit tests are owed there; the new pure function (tint derivation) gets its unit tests first. Every UI task ends in a captured screenshot and a written comparison. FR-032 forbids deleting or skipping any existing test. |
| XV | Nightly backup retained 30 days; forward-only versioned migrations | **N/A** — no migration is added, which is itself asserted by SC-011 over the feature diff. |
| XVI | Contains nothing from the v1 out-of-scope list | **PASS** — and this is the gate most at risk, because the reference *displays* excluded features. FR-006 names them individually; the exclusion list at `exclusions.md` classifies each as an intentional difference so that "the reference shows a tax line" can never be argued into scope during a comparison. |

**Result: PASS, no violations.** Complexity Tracking is empty.

## Project Structure

### Documentation (this feature)

```text
specs/003-visual-redesign/
├── plan.md                  # This file
├── spec.md                  # Feature specification
├── research.md              # Phase 0 — Rubik licence, pixel sampling, shadcn/Radix
├── design-plan-003.md       # The two FR-036 gates, token plan, divergence critiques
├── exclusions.md            # The frozen FR-034a exclusion list
├── quickstart.md            # Extraction script, the checks, comparison capture
├── contracts/
│   └── tokens.md            # The binding token surface (FR-011), updated
├── checklists/              # Existing
├── baseline/                # Task 1 output — committed, never regenerated
│   ├── report-figures.json
│   └── screenshots/         # Human reference only; no pixel comparison
├── registry-gap-defects.md  # Task 2 output — FR-033b failure checklist
└── comparisons/             # One difference record per story (FR-034)
    └── story-N-comparison.md
```

`tasks.md` is Phase 2 output and is **not** created by this command.

### Source Code (repository root)

```text
design/
├── reference/
│   ├── oreder.png                    # Till reference (binding)
│   ├── manage.png                    # Admin reference (binding)
│   └── extracted-tokens.json         # Generated + committed evidence (FR-008)

scripts/
├── extract-reference-tokens.mjs      # NEW — sharp pixel sampling
├── check-tokens.mjs                  # EXTENDED — radius and shadow literals
└── check-no-delete.mjs               # Unchanged

src/
├── styles/
│   └── theme.css                     # REPLACED — @theme + [data-register] blocks
├── assets/
│   ├── fonts/rubik/                  # NEW — self-hosted subset woff2 + OFL.txt
│   └── illustrations/                # NEW — bundled category SVGs + neutral default
├── lib/
│   ├── categoryTint.ts               # NEW — pure FNV-1a hash → named tint
│   ├── categoryIllustration.ts       # NEW — static name-keyed map + default
│   └── ipc.ts                        # Unchanged (sole @tauri-apps/api importer)
├── components/                       # Restyled in place (FR-027); new primitives only
│   │                                 # for dialog, select, tabs, popover, toast (FR-028)
│   └── …
├── screens/                          # Restyled in place; no screen added or removed
└── App.tsx                           # Gains the register wrapper + DirectionProvider

src-tauri/                            # UNTOUCHED except bundled asset inclusion

tests/
├── e2e/
│   ├── helpers/screens.ts            # EXTENDED — till screen, cash payment screen
│   └── *.spec.ts                     # Cross-cutting checks + new SC-specific specs
└── unit/
    └── categoryTint.test.ts          # NEW — determinism and family coverage
```

**Structure Decision**: The existing single-project layout is kept exactly.
This feature adds no directory under `src/` beyond `assets/illustrations/` and
two `lib/` modules, and adds no source file under `src-tauri/`. Screens and
components are restyled in place (FR-027) so that the diff reads as a visual
change and SC-011's "zero schema and command changes" is verifiable by
inspection of the diff rather than by argument.

## Phase 0 — Research

Output: [research.md](./research.md). Four questions, all resolved:

- **R1** — Rubik licence, subsetting, and the Arabic coverage question, including
  what happens if Rubik's Arabic coverage proves insufficient for the UI strings.
- **R2** — the pixel-sampling approach: what `sharp` samples, how coordinates are
  chosen and recorded, and how geometry that has no pixel colour (radii, gutters,
  card proportions, type sizes) is measured and recorded with its method.
- **R3** — shadcn/ui token mapping: how `--background`, `--primary`, `--radius`,
  `--muted` are aliased onto the existing token names so the generated theme
  block does not survive as a second system (FR-029).
- **R4** — Radix `DirectionProvider` with `dir="rtl"`, and why the document-root
  `dir` attribute alone is insufficient for Radix's portalled surfaces.

## Phase 1 — Design & Contracts

**No `data-model.md`.** This feature introduces no entities (spec, Key Entities).
Creating an empty one would imply a data surface that FR-002 forbids.

Outputs:

- **[contracts/tokens.md](./contracts/tokens.md)** — the token surface updated to
  the new names and structure, superseding feature 001's contract while keeping
  its stability rules. It remains the binding contract (FR-011).
- **[design-plan-003.md](./design-plan-003.md)** — both FR-036 gates with explicit
  status lines, the token plan, and the divergence critiques.
- **[exclusions.md](./exclusions.md)** — the FR-034a list, frozen at Phase 1 and
  committed before any comparison runs.
- **[quickstart.md](./quickstart.md)** — running the extraction script, the
  checks, and the comparison capture.
- **Agent context** — `CLAUDE.md` updated to point at this plan.

### Design decisions carried into tasks

**D1 — Register mechanism.** `@theme` holds what never varies: palette, tint
family, radius scale, the single shadow, type families, and the base type scale.
`[data-register="till"]` and `[data-register="admin"]` on a layout wrapper
redefine the varying custom properties — `--register-card-min`,
`--register-button-block`, `--register-gutter`, `--register-text-step`,
`--register-control-pad`. Components reference `var(--register-*)` and carry no
register-specific class. FR-012 is then checkable as "exactly one
`data-register` ancestor per registered screen".

**D2 — Tint derivation.** `src/lib/categoryTint.ts` exports a pure
`tintForCategory(categoryId: string): TintName`. FNV-1a implemented in-repo,
modulo the ordered tint-name list. Not the name (FR-010a forbids it; renames must
not shift colour), not the sort position (FR-017 makes categories reorderable),
not creation order. Hash-modulo selection is **not** the numeric-index addressing
FR-010 bans — that clause bans naming tints `tint-1..tint-n`. Names stay
semantic; only the selection is arithmetic. Nothing is persisted; the tint is
derived at every render.

**Constraint this places on Story 1's palette work**: assignment is arbitrary
with respect to meaning, so *every* tint must read acceptably behind *any*
category name. A family of muted, similarly-weighted tints survives arbitrary
assignment; a family holding one strong red and one pale grey does not. Design
the family to that constraint, not to the three tints the reference happens to
show.

**D3 — Illustration mapping.** `src/lib/categoryIllustration.ts` — a static
constant map from normalised Arabic category name to a bundled SVG, with a
neutral food-agnostic default that must look deliberate, because the client will
create categories nobody anticipated. Resolved by **name**, deliberately unlike
the tint: a wrong tint is cosmetic, a coffee cup on the grills category is
visibly wrong and undermines the card. No column, no setting.

**D4 — The LTR primitive.** Feature 001's `<Amount>` generalises into one
LTR-isolating component using `dir="ltr"` with `unicode-bidi: isolate`, covering
amounts, times, and reference numbers, so FR-018's "single permitted LTR element
type" is one component. `rtl-logical.spec.ts` continues to fail on any other LTR
element in the tree.

**D5 — Enforcement extensions.** The ESLint arbitrary-value rule and
`check-tokens.mjs` both extend to radius and shadow literals, which feature 001's
versions did not check (FR-007, SC-002). The physical-direction rule extends to
plain CSS and must **fail the build** (FR-017) — a lint warning does not satisfy
that clause. SC-003 additionally demands zero physical properties on the
*rendered* page, which is a runtime scan over computed styles and a separate
assertion from the source check.

**D6 — Components.** Restyle what works; do not rewrite it (FR-027). Introduce
primitives only for behaviour that does not exist yet — dialog, select, tabs,
popover, toast (FR-028). Where shadcn/ui is used, two things must be handled
explicitly or FR-029 is silently violated: its generated CSS variables are
**aliased onto** the existing token names rather than left standing as a second
system, and the tree is wrapped in Radix's `DirectionProvider` with `dir="rtl"`
or menus, selects, and popovers align and animate against the layout.

### The two blockers — they precede Story 1

**Task 1 — the baseline (FR-031a–c).** Captured on the pre-redesign build, before
a single token changes, against feature 002's existing seeded fixture day, with
no new seed data. Report figures for the three periods (a period with sales, an
empty period, a period in which every order was voided) as committed JSON
fixtures asserted for exact equality. Screenshots into
`specs/003-visual-redesign/baseline/screenshots/`, committed, and **never**
subjected to automated comparison — the redesign changes every pixel by design.
Once the first token lands this is unrecoverable. Nothing else starts until it is
committed.

**Task 2 — the screen registry (FR-033a).** Add the till screen and the cash
payment screen to `tests/e2e/helpers/screens.ts` **before** their redesign. Run
the six cross-cutting checks and record every failure in
`registry-gap-defects.md`. Record them as a visible list rather than fixing them
silently as they surface: FR-033b puts the fixes in scope, but a fix folded into
a redesign commit disappears, and the list itself tells you what else the
registry gap was hiding. No failure may be resolved by removing the screen from
the registry, by exempting it from a check, or by deferring it.

### The exclusion list is a frozen artifact

`exclusions.md` is written now and committed before any comparison runs. Each
comparison produces its own difference record under `comparisons/`, listing every
observed difference with each one either classified against that file or left
unclassified and therefore blocking.

**An agent that appends to the exclusion list mid-story to clear its own gate has
defeated the mechanism.** FR-034a forbids it and this plan states it explicitly:
the list is frozen at Phase 1. A difference discovered during a comparison that
seems to warrant a new exclusion is a signal to change the design or to escalate,
never to edit the list.

### The two gates

Recorded in `design-plan-003.md` with explicit status lines:

1. **Token surface** (Story 1) — palette with extraction evidence, tint family,
   radius and shadow scale, type scale, both register size scales. **Stop. Wait
   for human approval.**
2. **Item card and till screen, jointly** (Stories 2 and 3) — approved as one
   pass. Neither propagates before the joint status reads APPROVED.

The task list must make both hard stops. No component code for a gated pass may
be listed before its approval task (FR-037, SC-010a). Stories 4, 5, and 6 carry
no gate — they inherit the approved token surface, the approved item card, and
the approved golden screen, and are bound only by FR-034's written comparison.

### Verification mechanisms

All verification runs through the existing layer-1 setup — Vite dev server with
the native bridge mocked — at both viewport projects, per the spec's assumptions.
Criteria needing a specific mechanism rather than a general test:

| Criterion | Mechanism |
|---|---|
| SC-005 | Bounding-box measurement of every till-register card and primary button, iterated from the screen registry. |
| SC-015 | Computed font size of the change-due figure asserted greater than every other text element on the payment screen. |
| SC-007 | Route interception asserting zero outbound requests across a full session — which also proves the fonts are bundled. |
| SC-017 | Layout-shift measurement on data load, per screen. |
| SC-002a | Unit tests over the hash for determinism and family coverage, plus a test proving the same key yields the same tint after a reload. |
| SC-009 | Exact equality against the committed baseline JSON. Never regenerated from the redesigned build. |
| SC-003 | Two assertions: the build-blocking source check, and a runtime scan over computed styles on every registered screen. |
| SC-010a | The gate status lines read APPROVED, and no gated component commit precedes its approval. |

### Task ordering

Baseline → registry → Story 1 → **gate 1** → Stories 2 and 3 → **gate 2** →
Story 4 → Story 5 → Story 6. The two blockers are not part of Story 1; they
precede it.

## Complexity Tracking

No constitutional violations. This table is intentionally empty.

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| — | — | — |
