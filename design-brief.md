# Design brief — Restaurant POS (v2)

**Replaces the v1 brief entirely.** The v1 brief asked for an invented
visual direction and judged the result on originality. This brief has a
reference, and the result is judged on fidelity to it.

Reference images live at `design/reference/`. They are the target.

---

## What changed and why

v1 told the agent to avoid "card grids with soft shadows, muted greys, a
lone accent colour." The reference is exactly that, executed well. The
prohibition is lifted. Generic is no longer the failure mode —
**divergence from the reference is.**

The old success test was "does this look like something only this
product would look like." The new test is "place a screenshot beside the
reference; can you name a difference in palette, radius, shadow,
spacing, or type weight." If you can, it isn't done.

## What is being taken from the reference

The **visual language only**: colour, geometry, elevation, typography,
spacing rhythm, and component shape.

**Not the information architecture.** The reference is a table-service
dashboard with tax, tips, order statuses, and card payments. This
product is counter-service with cash and bank transfer. Nothing visible
in the reference that this application does not already do gets built.

## What is being kept from v1

These were right and are unchanged:

- Arabic-first, RTL. The reference is left-to-right; **the layout is
  mirrored, not copied.** Sidebar on the inline-start edge, which in RTL
  is the right. Order panel on the inline-end edge, which is the left.
- Western Arabic numerals, running LTR within the RTL layout.
- Every control carries a text label. Icon-only is a defect.
- Fixed positions. Controls do not move between states.
- The image-less item card is a first-class designed state, not a
  fallback.
- Change due is the loudest element on the payment screen.

---

## Two registers

The reference is a mouse-driven dashboard. The till is used by touch, at
speed, all day. One size scale cannot serve both, so there are two —
sharing identical colour, radius, shadow, and type tokens, differing
only in size and density.

**Till register** — till screen, payment, order history, shift open and
close, payout, PIN entry, all modals reached during service.

- Item cards ≥90px on the shorter side. Primary buttons ≥60px tall.
- On-screen numeric keypad for every numeric input.
- Comfortable spacing. The reference's density is explicitly *not*
  applied here.

**Admin register** — categories, items, users, bank accounts, settings,
and the three reports.

- The reference's density applies directly. Cards may be small, buttons
  ~40px, tables dense.
- Used with a mouse by the owner, not by a cashier mid-service.

A screen belongs to exactly one register. When in doubt, it is till.

---

## Token targets

Approximate values read from the reference. **Verify with an eyedropper
against the source images before committing them.**

**Colour**
- Primary teal — around `#0FA396`. Buttons, active states, prices, logo.
- Primary tint — around `#E4F5F2`. Active sidebar item, active category
  chip background.
- Surface — pure white. Cards, sidebar, panels.
- Canvas — around `#F7F8F9`. The page behind the cards.
- Ink — around `#1A1D1F`. Headings and item names.
- Muted — around `#9AA0A6`. The small label above an item name, counts,
  secondary text.
- Hairline — around `#EEF0F2`. Card borders and dividers.
- Category tints — the mint, peach, and lavender family visible on the
  reference's status cards, extended to cover every category. These
  replace feature 001's category ramp.

**Geometry**
- Cards: radius around 12px.
- Chips, pills, and search fields: fully rounded.
- Buttons: radius around 8px.

**Elevation**
- One shadow: very soft, low opacity, short offset. Paired with a 1px
  hairline border. Both together — the border is what makes it crisp.
- No second elevation level. Modals use the same shadow, larger.

**Type — Rubik**, self-hosted, subset, full Arabic coverage, tabular
figures enabled wherever amounts appear.
- Section heading: ~20px semibold.
- Item name: ~14px semibold ink.
- Micro-label above the item name: ~10px muted, and in this product that
  label is the **category name**.
- Price: ~14px bold, primary teal.
- Counts inside chips: small, in a filled circular badge.

**Spacing** — generous. Roughly 24px gutters between cards, 16px inside
them. The reference's whitespace is a large part of why it reads as
considered; compressing it is the fastest way to lose the look.

---

## Component shapes to match

- **Sidebar**: white, full height, icon plus label, active item on the
  primary tint with teal text and a teal icon.
- **Category chips**: pill, white with hairline border, a small
  illustration, the name, and a count badge. Active state fills with
  primary tint and the badge turns teal.
- **Item card**: image or designed fallback on top, micro-label, name,
  then a row with the price on one side and the quantity stepper on the
  other. The stepper is an outlined circular minus, the number, and a
  filled teal circular plus.
- **Order panel**: white, quantity prefix on each line (`2x`), price
  aligned to the inline-end edge, a totals block, then payment method as
  a segmented pill row, then the primary action button in full-width
  teal.
- **Empty-state tile**: dashed hairline border with a centred teal plus,
  used for "add new" in the admin register.

---

## The photography problem

The reference derives most of its quality from professional food
photography. This client will supply few images or none.

**The image-less card must therefore be designed to a standard the
reference never had to meet.** Use the category tint as the card's image
area, with a small illustration and the item name set large. A grid
where two thirds of cards use this treatment must still look
deliberate — not like a grid of failures.

This is the hardest single requirement in the redesign, and the one to
solve first, because it determines whether the whole look survives
contact with the client's actual data.

## Copy

Unchanged from v1. Arabic, plain, active. Buttons say what happens when
pressed, and the confirmation uses the same word.

## Verification

For every screen: capture a Playwright screenshot, place it beside the
corresponding reference image, and write down the specific differences —
radius, shadow depth, label size, spacing, type weight, colour. Fix
them. Repeat until the list is empty.

That written comparison replaces v1's genericness critique. "Looks
good" is not a verification.