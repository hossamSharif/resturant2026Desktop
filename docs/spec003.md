 

Rebuild the visual layer of the application to match the design
reference, changing nothing about what the application does.

The current interface works correctly and looks poor. Features 001 and
002 delivered every capability of v1. This feature changes how they
look, and only that.

`design-brief.md` v2 is binding and carries the reference. Constitution
v1.2.0 governs, in particular Article XI's two registers and Article
XIII's fidelity standard.

## Hard boundary: presentation only

No database migration. No schema change. No new column, table, or
setting. No change to any Rust command signature. No new capability, and
no capability removed.

**The reference shows things this application deliberately does not
do.** It is a table-service dashboard. It shows a tax line, a donation
line, table numbers, dine-in and takeaway modes, order status chips
reading "In Kitchen" and "Ready", card and QR payment methods, and
global search. Constitution Article XVI excludes all of these from v1
and they remain excluded.

Take the reference's colour, geometry, elevation, typography, spacing,
and component shapes. Take nothing from its feature set. A pull request
that introduces a tax field is a defect, not an improvement, regardless
of how clearly the reference shows one.

The payment methods stay cash and bank transfer. The order panel totals
stay subtotal, discount, and total. There are no tables, no order
statuses, and no tips.

## User Story 1 — The token system (P1)

The design tokens are replaced with values extracted from the reference,
and the two registers are established as size scales over one shared
set of colour, radius, shadow, and type tokens.

**Why first**: every screen reads from these. Getting them wrong here
propagates the error twelve times.

**Independent test**: the token file defines the reference's palette,
radius scale, shadow, and type scale; no screen contains a hardcoded
value; the existing check script still passes.

The extracted values must be verified against the reference images
directly rather than estimated. Feature 001's category ramp is replaced
by the reference's tint family, still semantically named and never
index-addressed.

## User Story 2 — The image-less item card (P2)

The item card is redesigned so that a card with no photograph looks
deliberate rather than broken, using the category tint as its image
area with an illustration and the item name set large.

**Why second, before any screen**: the reference derives most of its
quality from professional food photography that this client will not
supply. If this card does not hold, the redesign fails on the client's
real data no matter how good everything else looks.

**Independent test**: an item grid where two thirds of items have no
image reads as intentional, and sits beside the reference without
looking impoverished.

## User Story 3 — The till screen (P3)

The till screen is rebuilt to the reference's visual language in the
till register: sidebar, category chips with counts, item grid, and
order panel with its totals block, payment method row, and primary
action.

**Why third**: it is the screen that matters most and the one the
reference maps onto most directly. It is the golden screen — the other
screens copy its resolved patterns rather than re-deriving them.

**Independent test**: a screenshot placed beside the reference yields no
nameable difference in palette, radius, shadow, spacing, or type weight,
while every till-register sizing rule in Article XI-a still holds.

Layout is mirrored for RTL, not copied. The sidebar sits on the
inline-start edge and the order panel on the inline-end edge.

## User Story 4 — Service modals (P4)

Payment, PIN entry, administrator authorization, shift open, shift
close, payout, void reason, and the print retry banner are brought to
the reference's language in the till register.

**Independent test**: every modal reached during service shares one
visual treatment, keeps its Article XI-a sizing, and the change-due
figure remains the largest text on the payment screen.

## User Story 5 — Administrative screens (P5)

Category, item, user, and bank account management and settings are
rebuilt in the admin register, adopting the reference's second
screenshot directly: the category list column, the dense card grid, the
dashed add-new tile, and the header with its primary action.

**Independent test**: an administrator completes every management task
exactly as before, at the reference's density, with no capability
changed.

## User Story 6 — Reports (P6)

The three reports are brought to the reference's language in the admin
register, including their zero states.

**Independent test**: every report figure matches what it showed before
the redesign, and an empty period renders a designed zero state.

## Requirements

- Every screen keeps its current behaviour, data, and validation exactly.
- Every screen renders from tokens, with no hardcoded colour, size,
  radius, shadow, or spacing.
- RTL layout with logical properties throughout; numerals, amounts,
  times, and references run LTR in Western Arabic digits.
- Every interactive control carries a text label.
- Fonts are self-hosted and bundled. No network request is introduced.
- Every screen holds without clipping at 1366×768 and 1920×1080.
- Visible keyboard focus, `prefers-reduced-motion` respected, no layout
  shift on load.
- Every existing test continues to pass. Where a test asserts a size or
  colour that the redesign legitimately changes, the assertion is
  updated — never deleted.
- Success criteria SC-003, SC-004, SC-010, SC-012a, SC-027, SC-028, and
  SC-029 from feature 002 continue to hold.

## Component approach

Component primitives may be introduced for behaviour that does not
currently exist in the codebase — dialog, select, tabs, popover, toast.
Where a primitive library is used, it must consume the existing token
system rather than installing a parallel one, and its default theme must
not survive. Two token systems is worse than none.

Components that already work are restyled, not rewritten.

## Verification

For each user story, capture screenshots at both resolutions, place them
beside the reference, and record the written difference list required by
Constitution Article XIII. A story is not complete while that list is
non-empty.

## Out of scope

Everything in Constitution Article XVI, plus: tax, tips, service charge,
tables, order statuses, kitchen display, card or QR payment, global
search, and any schema or command change whatsoever.