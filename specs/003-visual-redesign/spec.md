# Feature Specification: Reference-Led Visual Redesign

**Feature Branch**: `003-visual-redesign`
**Created**: 2026-08-18
**Status**: Draft
**Input**: User description: `docs/spec003.md` — "Rebuild the visual layer of the application to match the design reference, changing nothing about what the application does."

## Overview

Features 001 and 002 delivered every capability of v1. The application works
correctly and looks poor. This feature changes how it looks, and only that.

`design-brief.md` v2 is binding and carries the reference at
`design/reference/oreder.png` (the till/order view) and
`design/reference/manage.png` (the administrative view). Constitution v1.2.0
governs — in particular Article XI's two registers and Article XIII's fidelity
standard.

### Hard boundary: presentation only

No database migration. No schema change. No new column, table, or setting. No
change to any native command signature. No new capability, and no capability
removed.

**The reference shows things this application deliberately does not do.** It is
a table-service dashboard. It shows a tax line, a donation line, table numbers,
dine-in and takeaway modes, order status chips reading "In Kitchen" and "Ready",
card and QR payment methods, and global search. Constitution Article XVI
excludes all of these from v1 and they remain excluded.

Take the reference's colour, geometry, elevation, typography, spacing, and
component shapes. Take nothing from its feature set. A change that introduces a
tax field is a defect, not an improvement, regardless of how clearly the
reference shows one.

The payment methods stay cash and bank transfer. The order panel totals stay
subtotal, discount, and total. There are no tables, no order statuses, and no
tips.

## Clarifications

### Session 2026-08-18

- Q: How is the Article XIII "written difference list" judged empty, given the reference deliberately shows excluded features and an LTR layout? → A: Record every difference; differences traceable to a pre-declared exclusion list (Article XVI items, RTL mirroring, image-less cards) are marked *intentional* and do not count toward the empty gate. Any unclassified difference blocks the story.
- Q: How is a category tint assigned, given no new column may be added and no numeric index may be used? → A: Hash the category's existing stable primary key onto the named tint family — deterministic, stored nowhere, stable across sessions and devices.
- Q: How is "identical to before the redesign" (FR-001, SC-009) verified once the old state is overwritten? → A: Capture a baseline as the feature's first task, before any visual change, against feature 002's existing seeded fixture day. Report figures are asserted for exact equality; screenshots are stored as human reference only, with no automated pixel comparison.
- Q: Does this feature carry design-pass approval gates, and at what granularity? → A: Two gates — the token surface (Story 1), and the image-less item card together with the till screen (Stories 2 and 3) approved as one pass before either propagates. Stories 4, 5, and 6 inherit resolved patterns and need no separate approval.
- Q: What happens when the till and cash payment screens, newly added to the screen registry, fail cross-cutting checks that never ran against them? → A: Register both early, record any failures as pre-existing defects the registry gap concealed, and fix them within this feature — the redesign must satisfy the same rules regardless.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - The token system (Priority: P1)

The design tokens are replaced with values extracted from the reference, and the
two registers are established as size scales layered over one shared set of
colour, radius, shadow, and type tokens.

**Why this priority**: every screen reads from these. Getting them wrong here
propagates the error twelve times over. No other story can start until the token
surface is settled.

**Independent Test**: the token definition file carries the reference's palette,
radius scale, shadow, and type scale; no screen contains a hardcoded colour,
size, radius, shadow, or spacing value; the existing token check script still
passes.

**Acceptance Scenarios**:

1. **Given** the reference images, **When** a token value is committed, **Then**
   that value was read from the reference image directly with a colour picker or
   measurement, not estimated by eye.
2. **Given** the token definitions, **When** the two registers are compared,
   **Then** they resolve to identical colour, radius, shadow, and type-family
   tokens and differ only in size and density tokens.
3. **Given** feature 001's category ramp, **When** the redesign lands, **Then**
   it is replaced by the reference's tint family, each tint still semantically
   named and never addressed by numeric index.
4. **Given** the whole source tree, **When** the hardcoded-value check runs,
   **Then** it reports zero violations.
5. **Given** the shipped application, **When** it is started with no network
   connection, **Then** every font renders from bundled files and zero network
   requests are attempted.

---

### User Story 2 - The image-less item card (Priority: P2)

The item card is redesigned so that a card with no photograph reads as
deliberate rather than broken, using the category tint as its image area with an
illustration and the item name set large.

**Why this priority**: the reference derives most of its quality from
professional food photography that this client will not supply. If this card
does not hold, the redesign fails on the client's real data no matter how good
everything else looks. It is settled before any screen is built, because every
screen that shows items inherits it.

**Independent Test**: an item grid in which two thirds of items have no image
reads as intentional, and sits beside the reference without looking
impoverished.

**Acceptance Scenarios**:

1. **Given** an item with no image, **When** its card renders, **Then** the
   image area is filled with the item's category tint carrying an illustration,
   and the item name is set larger than on a card that has a photograph.
2. **Given** a grid where two thirds of items have no image and one third do,
   **When** the grid is compared with the reference, **Then** the written
   difference list required by Article XIII carries no unclassified difference —
   the absent photography is marked *intentional* against the exclusion list.
3. **Given** any item card in the till register, **When** it is measured,
   **Then** its shorter side is at least 90px.
4. **Given** an item card, **When** it renders, **Then** it shows the category
   name as a micro-label above the item name, the price, and the quantity
   stepper, with no capability added or removed relative to the current card.

---

### User Story 3 - The till screen (Priority: P3)

The till screen is rebuilt to the reference's visual language in the till
register: sidebar, category chips with counts, item grid, and order panel with
its totals block, payment method row, and primary action.

**Why this priority**: it is the screen that matters most and the one the
reference maps onto most directly. It is the golden screen — every later screen
copies its resolved patterns rather than re-deriving them.

**Independent Test**: a screenshot placed beside the reference yields no
nameable difference in palette, radius, shadow, spacing, or type weight, while
every till-register sizing rule in Article XI-a still holds.

**Acceptance Scenarios**:

1. **Given** the till screen in RTL, **When** it renders, **Then** the sidebar
   sits on the inline-start edge and the order panel on the inline-end edge —
   the reference's layout mirrored, not copied.
2. **Given** the category chips, **When** one is active, **Then** it fills with
   the primary tint and its count badge turns teal, matching the reference's
   chip treatment.
3. **Given** the order panel, **When** it shows a priced order, **Then** its
   totals block contains exactly subtotal, discount, and total — no tax, tip,
   service charge, or donation line.
4. **Given** the payment method row, **When** it renders, **Then** it offers
   exactly cash and bank transfer as a segmented pill row.
5. **Given** the till screen, **When** measured, **Then** every primary action
   button is at least 60px tall and every interactive control carries a text
   label.
6. **Given** the till screen at 1366×768 and at 1920×1080, **When** rendered,
   **Then** it holds without clipping or horizontal scrolling at both.

---

### User Story 4 - Service modals (Priority: P4)

Payment, PIN entry, administrator authorization, shift open, shift close,
payout, void reason, and the print retry banner are brought to the reference's
language in the till register.

**Why this priority**: these interrupt service and are seen many times a day.
They come after the till screen because they inherit its resolved patterns —
surface, radius, shadow, button treatment — rather than deriving their own.

**Independent Test**: every modal reached during service shares one visual
treatment, keeps its Article XI-a sizing, and the change-due figure remains the
largest text on the payment screen.

**Acceptance Scenarios**:

1. **Given** any two modals reached during service, **When** compared, **Then**
   they share surface colour, radius, shadow, header treatment, and button
   placement.
2. **Given** the payment screen with change due, **When** measured, **Then** the
   change-due figure is the largest text on the screen.
3. **Given** any numeric input in the till register, **When** reached, **Then**
   an on-screen numeric keypad is available and offers digits only, with no
   decimal separator.
4. **Given** a modal, **When** it opens, **Then** it uses the single shadow at a
   larger size — no second elevation level is introduced.
5. **Given** `prefers-reduced-motion` is set, **When** a modal opens, **Then**
   its entrance animation is suppressed.

---

### User Story 5 - Administrative screens (Priority: P5)

Category, item, user, and bank account management, and settings, are rebuilt in
the admin register, adopting the reference's second screenshot directly: the
category list column, the dense card grid, the dashed add-new tile, and the
header with its primary action.

**Independent Test**: an administrator completes every management task exactly
as before, at the reference's density, with no capability changed.

**Acceptance Scenarios**:

1. **Given** the item management screen, **When** compared with the reference's
   administrative view, **Then** the written difference list carries no
   unclassified difference.
2. **Given** any management grid, **When** it renders, **Then** an add-new tile
   with a dashed hairline border and a centred teal plus sits in the grid, and
   it carries a text label.
3. **Given** the admin register, **When** measured, **Then** the reference's
   density applies — buttons around 40px, compact cards, dense tables — while
   every control still carries a text label.
4. **Given** an administrator, **When** they add a category, three items, and a
   bank account, **Then** all appear on the till screen and the task completes
   in under 5 minutes without assistance, as before the redesign.
5. **Given** every management screen, **When** its behaviour, data, and
   validation are exercised, **Then** each is identical to before the redesign.

---

### User Story 6 - Reports (Priority: P6)

The three reports are brought to the reference's language in the admin register,
including their zero states.

**Independent Test**: every report figure matches the committed pre-redesign
baseline, and an empty period renders a designed zero state.

**Acceptance Scenarios**:

1. **Given** a period with sales, **When** a report renders, **Then** every
   figure is identical to the committed pre-redesign baseline figure.
2. **Given** a period with no sales, **When** the report renders, **Then** a
   designed zero state appears — not an empty table, a blank panel, or a raw
   "no data" string.
3. **Given** a period in which every order was voided, **When** the report
   renders, **Then** the zero state appears and voided rows remain excluded by
   filtering.
4. **Given** any report, **When** it shows money, **Then** cash and bank remain
   separate figures and gross sales, total discounts, and net sales remain three
   distinct lines.
5. **Given** any report figure, **When** it renders, **Then** it uses tabular
   figures and runs LTR in Western Arabic digits within the RTL layout.

---

### Edge Cases

- **A category has no tint assigned** — no such state exists. The tint is
  derived at render time by hashing the category's existing primary key onto the
  tint family, so every category resolves to a named tint; no category falls
  back to an undefined colour, and no index lookup is involved.
- **An item name is long enough to wrap on a card** — the card holds its
  geometry; the name truncates or wraps within the card without changing card
  height or pushing the price and stepper out of the card.
- **Every item in a category has no image** — the grid still reads as
  deliberate; this is the primary case Story 2 is judged on.
- **A very large amount** — a long amount with thousands separators does not
  overflow the order panel, a report cell, or the change-due figure.
- **The item grid is empty** — a designed empty state appears, consistent with
  the report zero states.
- **An existing test asserts a size or colour the redesign legitimately
  changes** — the assertion is updated to the new value, never deleted or
  skipped.
- **A component primitive brings its own default theme** — that theme is
  removed; the primitive consumes the existing token system. Two token systems
  is worse than none.
- **The window is resized between the two supported resolutions** — no clipping
  and no horizontal scrolling at either, and no layout shift on data load.

## Requirements *(mandatory)*

### Functional Requirements

**Behavioural invariance**

- **FR-001**: Every screen MUST keep its current behaviour, data, and validation
  exactly. No user-visible capability is added, removed, or altered.
- **FR-002**: No database migration, schema change, new column, new table, or
  new setting MUST be introduced.
- **FR-003**: No native command signature MUST change, and no new command MUST
  be added.
- **FR-004**: The payment methods MUST remain exactly cash and bank transfer.
- **FR-005**: The order panel totals MUST remain exactly subtotal, discount, and
  total.
- **FR-006**: No tax, tip, service charge, donation, table, order status,
  kitchen display, card payment, QR payment, or global search MUST be
  introduced, regardless of its presence in the reference.

**Tokens**

- **FR-007**: All design tokens MUST be defined once and referenced. No screen
  MUST contain a hardcoded colour, font size, radius, shadow, or spacing value.
- **FR-008**: Token values MUST be extracted from the reference images by direct
  measurement or colour sampling, not estimated.
- **FR-009**: The two registers MUST share one identical set of colour, radius,
  shadow, and type tokens, differing only in size and density tokens.
- **FR-010**: Feature 001's category ramp MUST be replaced by the reference's
  tint family. Each tint MUST be semantically named and MUST NOT be addressed by
  numeric index.
- **FR-010a**: A category's tint MUST be derived at render time by hashing the
  category's existing stable primary key onto the named tint family. The
  derivation MUST be pure and deterministic, MUST NOT be persisted anywhere, and
  MUST yield the same tint for the same category across sessions, restarts, and
  machines. It MUST NOT depend on creation order, sort position, or category
  name.
- **FR-011**: Feature 001's `contracts/tokens.md` MUST be updated to describe
  the new token surface, and MUST remain the binding token contract.

**Registers**

- **FR-012**: Every screen MUST belong to exactly one register. A screen in
  doubt is a till screen.
- **FR-013**: Till-register item cards MUST be at least 90px on the shorter
  side, and till-register primary action buttons MUST be at least 60px tall.
- **FR-014**: An on-screen numeric keypad MUST remain available for every
  numeric input in the till register, and MUST offer digits only.
- **FR-015**: The change-due figure MUST be the largest text on the payment
  screen.
- **FR-016**: The admin register MUST apply the reference's density directly —
  compact cards, buttons around 40px, dense tables.

**Layout, language, and accessibility**

- **FR-017**: The layout MUST be RTL using logical directional properties
  exclusively. A physical `left`/`right` style property is a defect and MUST
  fail the build.
- **FR-018**: Numerals, amounts, times, and reference numbers MUST run LTR in
  Western Arabic digits within the RTL layout, each isolated in the single
  permitted LTR element type.
- **FR-019**: The reference's LTR layout MUST be mirrored, not copied — sidebar
  on the inline-start edge, order panel on the inline-end edge.
- **FR-020**: Every interactive control MUST carry a text label. Icon-only
  controls are a defect, **except** the arithmetic, directional and
  single-line destructive controls that Ruling A in `design-plan-003.md`
  permits (stepper keys, band scroll arrows, order-line delete). Those MUST
  still carry an `aria-label` and MUST sit inside a region whose purpose is
  stated in words on screen. No other control may drop its label.
- **FR-021**: Every screen MUST render without clipping or horizontal scrolling
  at 1366×768 and at 1920×1080.
- **FR-022**: Keyboard focus MUST be visibly indicated on every interactive
  control.
- **FR-023**: `prefers-reduced-motion` MUST be respected — animation and
  transition are suppressed when it is set.
- **FR-024**: No layout shift MUST occur on data load.

**Assets and offline operation**

- **FR-025**: Fonts MUST be self-hosted and bundled with the application,
  subset, with full Arabic coverage and tabular figures enabled wherever amounts
  appear.
- **FR-026**: No network request MUST be introduced. The application MUST
  continue to function with no network connection, permanently.

**Components**

- **FR-027**: Components that already work MUST be restyled, not rewritten.
- **FR-028**: Component primitives MAY be introduced only for behaviour that
  does not currently exist in the codebase — dialog, select, tabs, popover,
  toast.
- **FR-029**: Any primitive library used MUST consume the existing token system.
  Its default theme MUST NOT survive, and a parallel token system MUST NOT be
  installed.
- **FR-030**: The image-less item card MUST be a first-class designed state
  using the category tint as its image area, with an illustration and the item
  name set large.
- **FR-031**: The reports MUST each render a designed zero state for an empty
  period.

**Testing and verification**

- **FR-031a**: A behavioural baseline MUST be captured as the first task of this
  feature, before any token or component change is made. It MUST be captured
  against feature 002's existing seeded fixture day — cash sales, bank sales
  across two accounts, discounts, payouts, and one void — and MUST NOT introduce
  new seed data. It MUST record the figures every report produces for a period
  with sales, an empty period, and a period in which every order was voided.
- **FR-031b**: Baseline report figures MUST be committed as fixtures and MUST be
  asserted for exact equality after the redesign. A baseline figure MUST NOT be
  regenerated from the redesigned build.
- **FR-031c**: A baseline screenshot set of every registered screen at both
  supported resolutions MUST be captured alongside the figures and retained as
  human reference only. It MUST NOT be subjected to automated pixel comparison,
  because the redesign changes every pixel by design.
- **FR-032**: Every existing test MUST continue to pass. Where a test asserts a
  size or colour that the redesign legitimately changes, the assertion MUST be
  updated — never deleted or skipped.
- **FR-033**: Every screen touched by this feature MUST be present in the single
  screen registry that the cross-cutting checks iterate. Any screen not already
  registered — including the till screen and the cash payment screen — MUST be
  added.
- **FR-033a**: Newly registered screens MUST be added early, before their
  redesign lands, so the cross-cutting checks run against them from the start.
- **FR-033b**: A cross-cutting check that fails on a newly registered screen
  MUST be recorded as a pre-existing defect the registry gap concealed, and MUST
  be fixed within this feature. No such failure MUST be resolved by removing the
  screen from the registry, by exempting it from a check, or by deferring it to
  a later feature.
- **FR-034**: For each user story, screenshots MUST be captured at both
  supported resolutions, placed beside the corresponding reference image, and
  the written difference list required by Article XIII recorded. Every observed
  difference MUST be recorded; a difference traceable to a pre-declared
  exclusion — an Article XVI item, the RTL mirroring of the reference's LTR
  layout, or the image-less item card treatment — MUST be marked *intentional*
  and does not count toward the gate. A story MUST NOT be marked complete while
  any unclassified difference remains.
- **FR-034a**: The exclusion list MUST be declared once, before the first
  comparison is made, and MUST NOT be extended to admit a difference discovered
  during a comparison.
- **FR-035**: The `frontend-design` skill MUST be loaded before any task that
  creates or reshapes UI, with its second pass critiquing divergence from the
  reference rather than genericness.
- **FR-036**: This feature MUST carry exactly two Article XIII design-pass
  approval gates: the token surface of Story 1, and Stories 2 and 3 together —
  the image-less item card and the till screen approved as one pass. Each gate
  MUST record an explicit approval status in the feature's design plan.
- **FR-036a**: The second gate MUST cover the image-less item card and the till
  screen jointly, and neither MUST propagate to any other screen before that
  joint status reads APPROVED. The card is gated because it has no reference to
  copy — the reference solves the same problem with photography this client will
  not supply — so it carries the same propagation risk as the token surface.
- **FR-037**: No component code for a gated pass MUST be written until that
  pass's status reads APPROVED. Screens and modals in Stories 4, 5, and 6 MUST
  NOT carry their own gate; they inherit the approved token surface, the
  approved item card, and the approved golden screen, and are bound only by
  FR-034's written comparison.

### Key Entities

This feature introduces no data entities. It reshapes presentation only. The
design vocabulary it does define:

- **Token**: a named design value — colour, radius, shadow, type step, spacing
  step — defined once and referenced everywhere.
- **Register**: a size and density scale. Exactly two exist — till and admin —
  layered over one shared token set.
- **Category tint**: a semantically named background colour drawn from the
  reference's tint family, derived from the category's primary key by a pure
  deterministic hash and used as the image area of an image-less item card. It
  is computed, never stored.
- **Screen registry entry**: the single enumeration of every screen the
  cross-cutting checks iterate. A screen absent from it is a screen nothing is
  checked against.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: For each of the twelve screen groups, a screenshot placed beside
  the reference yields zero unclassified differences across palette, radius,
  shadow, spacing, and type weight. Differences marked *intentional* against the
  pre-declared exclusion list are permitted and are counted separately.
- **SC-002a**: Every category resolves to a named tint, and the same category
  resolves to the same tint across a restart and on a second machine, verified
  over a set of categories covering the tint family.
- **SC-002**: Zero hardcoded colour, font size, radius, shadow, or spacing
  values exist outside the token definitions, verified by the check script.
- **SC-003**: Zero physical directional style properties exist in the source,
  and zero appear on any rendered page.
- **SC-004**: 100% of screens render without clipping or horizontal scrolling at
  1366×768 and at 1920×1080.
- **SC-005**: 100% of till-register item cards measure at least 90px on the
  shorter side, and 100% of till-register primary action buttons measure at
  least 60px tall.
- **SC-006**: Zero interactive controls are icon-only across every screen.
- **SC-007**: Zero network requests are made by the running application,
  measured over a full session with no network connection available.
- **SC-008**: An item grid in which two thirds of items have no image is judged
  deliberate rather than impoverished when placed beside the reference, with
  zero unclassified differences.
- **SC-009**: Every report figure after the redesign is identical to the
  committed baseline figure for the same report, across a period with sales, an
  empty period, and a period in which every order was voided, with the baseline
  captured on feature 002's seeded fixture day before the first visual change
  landed. Equality is exact.
- **SC-010**: 100% of existing tests pass, with zero tests deleted or skipped;
  every changed assertion is a value update with the redesigned value recorded.
- **SC-010a**: Both FR-036 gates read APPROVED, and no component code for a
  gated pass was committed ahead of its approval.
- **SC-011**: Zero database migrations, schema changes, and native command
  signature changes appear in the feature's diff.
- **SC-012**: 100% of screens touched appear in the screen registry.
- **SC-012b**: Every cross-cutting check passes on the till screen and the cash
  payment screen, with zero exemptions recorded and zero screens removed from
  the registry to achieve it.
- **SC-013**: An administrator completes every management task in the same
  number of steps as before the redesign, and completes the add-a-category,
  three-items, and a-bank-account task in under 5 minutes without assistance.
- **SC-014**: Zero decimal separators appear in any monetary input or display,
  and every money keypad offers digits only.
- **SC-015**: The change-due figure measures larger than every other text
  element on the payment screen.
- **SC-016**: 100% of interactive controls show a visible focus indicator under
  keyboard navigation, and zero animations play when `prefers-reduced-motion` is
  set.
- **SC-017**: Zero layout shift is measured on data load for every screen.
- **SC-018**: Feature 002's SC-003, SC-004, SC-010, SC-012a, SC-027, SC-028, and
  SC-029 continue to hold after the redesign.

## Assumptions

- The reference images at `design/reference/oreder.png` and
  `design/reference/manage.png` are the complete and final reference. No further
  reference images will be supplied.
- "Twelve screen groups" in SC-001 means the till screen, the service modals,
  the four management areas, settings, the three reports, and the item grid —
  the groups the six user stories cover. Individual screens within a group are
  compared against the nearest applicable reference region.
- Rubik is the type family, self-hosted and subset, as named in the design
  brief. No alternative family is evaluated.
- The category tint family is extended beyond the three tints visible in the
  reference (mint, peach, lavender) by deriving additional tints in the same
  hue-and-saturation register, so that every category the client creates has a
  semantically named tint. The family is large enough that adjacent categories
  in a typical menu rarely collide on one tint; a collision is cosmetic and is
  not a defect.
- Illustrations for the image-less card and the category chips are produced as
  bundled vector assets. They are decorative and carry no text, so they need no
  Arabic localisation and do not violate the text-label rule, which applies to
  interactive controls.
- The till screen and the cash payment screen are believed absent from the
  current screen registry and will be added under FR-033. If they are already
  present, that requirement is satisfied without change. Failures surfacing when
  they are first registered are expected rather than regressions, and are
  in-scope fixes under FR-033b.
- Where a screen has no direct counterpart in either reference image, it adopts
  the till screen's resolved patterns — the golden screen — rather than deriving
  a new treatment. The written comparison for such a screen is made against the
  golden screen plus the nearest reference region.
- Feature 001's `design-plan.md` revision 2 is superseded as the approved visual
  system by this feature's design plan, which carries the two FR-036 gates; its `contracts/tokens.md` remains the
  binding token contract, updated per FR-011.
- Existing tests that assert feature 001's category ramp values will require
  assertion updates under FR-032; this is expected, not a regression.
- The baseline fixtures are captured on the pre-redesign build through the same
  automated UI test layer used for verification, so baseline and post-redesign
  figures are produced by an identical path.
- Feature 002's seeded fixture day already exercises cash sales, bank sales
  across two accounts, discounts, payouts, and one void, and is therefore
  sufficient to cover SC-009's three periods without new seed data.
- The verification screenshots are captured through the existing automated UI
  test layer with the native bridge mocked, as the current test setup already
  does.

## Out of Scope

Everything in Constitution Article XVI, plus:

- Tax, tips, and service charge.
- Tables and floor plan.
- Order statuses and any kitchen display.
- Card payment and QR payment.
- Global search.
- Dine-in and takeaway modes.
- Any schema change, migration, or native command change whatsoever.
- Any new user-facing capability, however clearly the reference displays it.
