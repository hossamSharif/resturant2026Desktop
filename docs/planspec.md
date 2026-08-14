 

---

## Stack

- **Tauri v2** scaffolded now, so the application shell is real from the
  first commit. No Rust commands, no plugins, no database in this
  feature — `src-tauri` exists and builds, and nothing more.
- **React 19 + TypeScript (strict) + Vite**, dev server on port 1420.
- **Tailwind v4**, CSS-first configuration via `@theme`. This is the
  single central token definition FR-007 requires — one CSS file, no
  parallel JS token object, no second source of truth.
- **State: React `useReducer` only.** No Zustand, no Redux, no query
  library. The order summary is one reducer over local state, discarded
  on reload per the spec's assumptions. Introducing a state library here
  is over-engineering a screen that persists nothing.
- Development and verification run against `pnpm dev`. The Tauri window
  is not the target for this feature.

## Token architecture

Define in `src/styles/theme.css` under `@theme`:

- Core palette: 4–6 named values (FR-001).
- Category ramp: one named value per category, keyed by category name,
  derived from the core palette (FR-002a). Naming must be semantic —
  `--color-cat-grills`, never `--color-cat-1`. FR-002a forbids
  index-based addressing, and index naming is how that rule gets broken
  six weeks later.
- Type scale with three faces, spacing scale, touch-target sizes.

**Enforce FR-007 mechanically, not by intention.** The plan must
specify:

- An ESLint rule banning Tailwind arbitrary-value syntax (`text-[14px]`,
  `bg-[#fff]`) in `src/**`.
- A check script that greps for hex values, `px` literals, and `rem`
  literals outside `theme.css` and fails on any hit.
- Both wired into the same command as `pnpm build`.

SC-002 claims zero hardcoded values. Without a failing check that claim
is unverifiable, and it will quietly stop being true.

## Fonts

Three faces, all bundled as self-hosted subset `woff2` in
`src/assets/fonts` and loaded with `@font-face`. No CDN, no Google
Fonts link — Constitution Principle I forbids any network dependency,
and this app runs permanently offline.

**Verify the licence permits redistribution inside a desktop
application before selecting any face.** A font that can't ship is
discovered at build time otherwise.

The numeric face carries FR-005: tabular figures, and unambiguous 0/O,
1/7, and 5/6 forms. Apply `font-variant-numeric: tabular-nums` wherever
amounts render, so figures don't reflow as digits change — that is
partly how FR-015 and SC-010 are satisfied.

## Money handling

One module, `src/lib/money.ts`:

- Amounts are `number` in minor units throughout, fixtures included.
- A single `formatSDG(minorUnits: string)` produces the display string
  per FR-012a — whole pounds, comma separator, `ج.س` marker.
- **No component may format an amount itself.** This is the presentation
  boundary Constitution Principle II describes, and it is the seam that
  makes the later order-lifecycle feature safe.

Wrap every rendered amount so it renders LTR inside the RTL layout
(FR-012), via a shared `<Amount>` component rather than a repeated
`dir` attribute — one place to fix if the bidi handling turns out wrong.

## Layout approach

- `dir="rtl"` on `<html>`, set once.
- Logical properties only. Add the Tailwind ESLint plugin or a lint rule
  rejecting physical direction utilities (`ml-`, `pr-`, `left-`), since
  FR-011 calls physical properties a defect and manual review will not
  catch every instance.
- CSS Grid for the screen frame: tab band (fixed height), item grid
  (scrolls), summary panel (fixed inline-end width). Three independent
  scroll containers, per FR-020 and FR-024.
- FR-015 and SC-003 mean the panel footer, payment area, and keypad
  occupy reserved space at all times. Reserve it in the grid definition
  rather than letting content determine it — including the empty state
  (FR-025).

**Solve the tab band at design time, not runtime.** FR-016a makes eight
Arabic labels in a fixed non-scrolling band at 1366×768 the tightest
horizontal constraint on the screen. The plan must state the mechanism —
fluid tab widths with a `clamp()` label size, a shortened-label
convention, or a hard cap on category count — and it must be resolved in
the wireframe before any component is built, because it constrains the
grid width and therefore the card size.

## The design plan gate

FR-009 and SC-013 require an agreed design plan before any component
code exists. Structure the task list so this is a **hard stop**:

1. Produce the design plan: core palette with reasoning tied to
   `design-brief.md`, category ramp, three type faces, ASCII wireframes
   at both resolutions, named signature element.
2. Critique it in writing for genericness against the brief — including
   an explicit check against the three AI-default looks named in FR-044.
3. Revise, and state what changed and why.
4. **Stop. Wait for human approval.**
5. Only then write `theme.css`, and only then components.

No implementation task may be started before step 4 completes. Record
the plan and its critique in `specs/001-*/design-plan.md` so it is
reviewable and so later features inherit the reasoning, not just the
values.

## Testing

**Playwright**, `chromium` project only — it matches WebView2 on the
target machine. `webServer` runs `pnpm dev` against `http://localhost:1420`.
Two viewport projects at exactly 1366×768 and 1920×1080.

Cover, per user story:

- Category filtering and selected-tab state (US1).
- Tap-to-add and tap-again-to-increment (US1).
- Quantity increase, decrease, removal, and the empty state (US2).
- Independent scrolling of grid and line list with the tab band, footer,
  payment area, and keypad staying fixed (US1, US2).
- Change due recalculating, and the distinct underpayment presentation
  (US3).
- Position stability: assert the bounding boxes of the footer, payment
  area, and keypad are identical with an empty order, a one-line order,
  and an overflowing order. This is SC-003, and it needs a measured
  assertion rather than a screenshot.
- Change due measurably the largest text in the payment area — assert
  computed font size against every other element there (SC-004).
- Five-digit total and change rendering without panel width change
  (SC-010).
- Visible focus on every interactive element (FR-033).
- No Arabic-Indic digit glyph anywhere in rendered text (SC-006) — a
  regex assertion over `textContent`, cheap and catches locale-formatting
  mistakes.

**Vitest** for the pure functions: `formatSDG` (separator placement,
five-digit values, zero, negative) and the order reducer (add,
increment, decrement to removal, totals).

Screenshots at both resolutions are captured, and the written critique
against the design brief is recorded in the feature directory before
completion (FR-036, SC-012).

## Fixtures

`src/fixtures/menu.ts`, typed, satisfying FR-037 through FR-042:
six to eight categories, one with exactly three items and one with over
twenty, roughly a third without images, one name wrapping to two lines
and one requiring truncation, prices capable of producing five-digit
totals.

Real Arabic restaurant items and plausible Sudanese Pound prices.
Placeholder text is a defect under FR-037.

Bundled fixture images as static assets — no upload, no resize
pipeline.

## Explicitly not in this plan

Any of these appearing in the task list is a defect: database or
migrations, Rust commands or Tauri plugins, authentication, shifts,
discount logic, payment recording, printing or canvas rendering,
reports, settings, item management, image upload, or any screen other
than the till.

## Deliverable shape

- `research.md` — font selection with licence verification, and the tab
  band solution.
- `design-plan.md` — the FR-009 plan, its critique, and the revisions.
- `data-model.md` — the fixture shapes only (Category, Item, Order Line,
  Order Summary, Payment Entry). No schema.
- `quickstart.md` — how to run dev, tests, and the token check.