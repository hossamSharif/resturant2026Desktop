# /speckit.plan — Feature 003: Reference-Led Visual Redesign

Paste everything below the line as the argument to `/speckit.plan`.

---

## Nothing native changes

FR-002, FR-003, and SC-011 make this a frontend-only feature. No
migration, no Rust command, no schema. If a task in the plan touches
`src-tauri` for any reason other than a bundled font or illustration
asset, it is out of scope and the plan is wrong.

## Making FR-008 real: extract tokens mechanically

FR-008 requires token values to be sampled or measured from the
reference, not estimated. An instruction alone doesn't achieve that —
"read it from the image" and "guessed it while looking at the image"
produce identical-looking commits.

Plan a small Node script, `scripts/extract-reference-tokens.mjs`, using
`sharp`, that samples named pixel coordinates from
`design/reference/oreder.png` and `design/reference/manage.png` and
emits `design/reference/extracted-tokens.json`. Each entry records the
value, the source image, and the coordinate it came from.

That file is the input to the token definitions and the evidence for
FR-008 and acceptance scenario 1. Committing it makes the extraction
reproducible and auditable — anyone can re-run the script and get the
same numbers.

Geometry that can't be sampled by pixel colour — radii, gutters, card
proportions, type sizes — is measured from cropped regions at known
scale and recorded in the same file with its measurement method noted.

## Making FR-009 real: two registers over one token set

The registers share colour, radius, shadow, and type family, and differ
only in size and density. Implement that split along the grain of
Tailwind v4:

- **Shared tokens go in `@theme`** — palette, tint family, radius scale,
  the single shadow, type families. These generate static utilities and
  never vary by register.
- **Register-varying values are plain CSS custom properties**, redefined
  under an attribute selector on a layout wrapper:
  `[data-register="till"]` and `[data-register="admin"]`. Card minimum
  size, button height, gutter, type step, and control padding live here.

Components reference the varying values through `var(--…)` rather than
through a register-specific utility class. That way one component serves
both registers and the wrapper decides, instead of every component
carrying two variants.

This is also what makes FR-012 checkable: a screen's register is one
attribute in one place, so the registry can assert every screen declares
exactly one.

## Making FR-010a real: the tint derivation

A pure function, unit-testable, in its own module. Not inline in a
component.

- Input is the category's existing primary key. Not its name (FR-010a
  forbids it, and renames must not shift colour), not its sort position
  (FR-017 makes categories reorderable), not creation order.
- The hash is implemented in-repo — FNV-1a or djb2 — never a platform or
  runtime hash whose output could vary across machines. SC-002a requires
  cross-machine stability, and that is the clause that rules out anything
  ambient.
- The output selects from an ordered list of **semantically named**
  tints. Selection by hash modulo the list length is not the numeric
  index addressing FR-010 forbids — that clause bans naming tints
  `tint-1..tint-n` and assigning by position. Names stay semantic; only
  the selection is arithmetic.
- Nothing is persisted. The tint is derived at render time every time.

**Constraint this places on story 1's palette work:** because assignment
is arbitrary with respect to meaning, every tint in the family must read
acceptably behind any category name. A family of muted,
similarly-weighted tints survives arbitrary assignment. A family
containing one strong red and one pale grey does not. Design the family
to that constraint, not to the three tints visible in the reference.

## Illustrations are mapped by name, not hashed

The spec calls for bundled vector illustrations but sets no assignment
rule. Resolve it here, and resolve it differently from tints.

A name-keyed map with a neutral default. A wrong tint on a category is
cosmetic; a coffee cup on the grills category is visibly wrong and
undermines the whole card. Match on normalised Arabic category name
against a modest set of bundled SVGs, and fall back to a neutral
food-agnostic mark when nothing matches — which must look deliberate,
because the client will create categories nobody anticipated.

The map lives in code as a static constant. No column, no setting.

## Task 1 and task 2 are blockers

**Task 1 — the baseline (FR-031a through FR-031c).** Captured on the
pre-redesign build, before a single token changes. Report figures for
the three periods as committed JSON fixtures asserted for exact
equality; screenshots into a clearly named directory, committed, and
never subjected to automated comparison.

Once the first token lands this is unrecoverable. Nothing else starts
until it is committed.

**Task 2 — the screen registry (FR-033a).** Add the till screen and the
cash payment screen before their redesign. Run the six cross-cutting
checks, and record every failure in a checklist file in the feature
directory.

Record the failures as a visible list rather than fixing them silently
as they surface. FR-033b puts the fixes in scope, but a fix folded into
a redesign commit disappears — and the list itself tells you what else
the registry gap was hiding.

## The exclusion list is frozen artifact

FR-034a requires it declared once, before the first comparison, and
never extended to admit a difference found during one. Make it a file —
`specs/003-visual-redesign/exclusions.md` — written during story 1 and
committed before any comparison runs.

Each comparison produces its own difference record in the feature
directory, listing every observed difference with each one either
classified against that file or left unclassified and therefore
blocking.

An agent that appends to the exclusion list mid-story to clear its own
gate has defeated the mechanism. State that in the plan.

## The two gates

FR-036 and FR-037 give exactly two, recorded in
`specs/003-visual-redesign/design-plan-003.md` with explicit status
lines:

1. **Token surface** (story 1) — palette with extraction evidence, tint
   family, radius and shadow scale, type scale, both register size
   scales. Stop. Wait for human approval.
2. **Item card and till screen jointly** (stories 2 and 3) — approved as
   one pass. Neither propagates before the joint status reads APPROVED.

The task list must make both hard stops. No component code for a gated
pass may be listed before its approval task. Stories 4, 5, and 6 carry
no gate — they inherit and are bound only by FR-034's comparison.

## Components

Introduce primitives only for behaviour that doesn't exist yet —
dialog, select, tabs, popover, toast (FR-028). Restyle what works;
don't rewrite it (FR-027).

Where shadcn/ui is used, two things must be handled explicitly or FR-029
is silently violated:

- **It installs its own CSS variables** (`--background`, `--primary`,
  `--radius`, `--muted`) into the stylesheet. Map these onto the
  existing token names rather than letting them stand as a second
  system. The generated theme block does not survive.
- **Radix defaults to LTR.** Wrap the tree in Radix's
  `DirectionProvider` with `dir="rtl"`, or menus, selects, and popovers
  will align and animate against the layout.

## Carried forward and extended

- The ESLint rule banning arbitrary Tailwind values, and the
  hardcoded-value check script — both extended to cover radius and
  shadow, which feature 001's version did not check (FR-007, SC-002).
- The rule rejecting physical directional utilities, extended to plain
  CSS. FR-017 requires a physical property to **fail the build**, so
  this must be a build-blocking check, not a lint warning. SC-003
  additionally requires zero physical properties on the rendered page —
  that needs a runtime scan over computed styles, which is a separate
  assertion from the source check.
- `<Amount>` from feature 001 generalised into a single LTR-isolating
  primitive using `dir="ltr"` with `unicode-bidi: isolate`, so FR-018's
  "single permitted LTR element type" is one component covering amounts,
  times, and reference numbers.
- Rubik, self-hosted, subset for Latin and Arabic, `woff2`, with
  `font-variant-numeric: tabular-nums` wherever amounts render
  (FR-025). Verify the licence permits redistribution in a desktop
  application before committing the files.
- `contracts/tokens.md` updated to the new surface and remaining the
  binding contract (FR-011).

## Verification

All of it runs through the existing layer-1 setup — dev server with the
native bridge mocked — per the spec's assumptions. Two viewport
projects at 1366×768 and 1920×1080.

Success criteria needing a specific mechanism rather than a general
test:

- **SC-005** — bounding-box measurement of every till-register card and
  primary button, iterated from the screen registry.
- **SC-015** — computed font size of the change-due figure asserted
  greater than every other text element on the payment screen.
- **SC-007** — route interception asserting zero outbound requests
  across a full session, which also proves the fonts are bundled.
- **SC-017** — layout-shift measurement on data load, per screen.
- **SC-002a** — unit tests over the hash for determinism and family
  coverage, plus a test proving the same key yields the same tint after
  a reload.
- **SC-009** — exact equality against the committed baseline JSON. Never
  regenerated from the redesigned build.
- **SC-010a** — the gate status lines read APPROVED and no gated
  component commit precedes its approval.

## Task ordering

Baseline, then registry, then story 1 to gate 1, then stories 2 and 3 to
gate 2, then 4, 5, 6. The two blockers are not part of story 1 — they
precede it.

## Deliverable shape

- `research.md` — Rubik licence and subsetting, the pixel-sampling
  approach, shadcn token mapping and `DirectionProvider` setup.
- `design-plan-003.md` — both gates with status lines, the token plan,
  and the divergence critiques.
- `exclusions.md` — the frozen FR-034a list.
- `contracts/tokens.md` — updated.
- `quickstart.md` — running the extraction script, the checks, and the
  comparison capture.

No `data-model.md`. This feature introduces no entities.