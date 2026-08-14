 

Deliverable is a design system and a static till screen shell. No
business logic, no database, no payment flow. Feature 02 (order
lifecycle) builds on top of what this produces.

---

Establish the visual system for the point-of-sale terminal and prove it
by building the till screen as a static shell with fixture data.

This is the foundation every later screen inherits, so the outcome is
two things: an agreed set of design tokens, and one real screen built
from them that demonstrates the system works under realistic content.

**Read `design-brief.md` in the repository root before starting. It is
binding.** Follow its two-pass process: produce the token plan, critique
it for genericness against the brief, revise and state what changed, and
only then write code.

## What must exist when this is done

**A token system**, defined once and referenced everywhere:

- A palette of 4–6 named values, including a system for distinguishing
  categories at a glance. Category identity must be readable without
  reading the label.
- A type scale with a display face, a body face, and a numeric face,
  all with full Arabic coverage. The numeric face is the important one
  — amounts are read under pressure, at speed, and a misread digit costs
  the owner money.
- A spacing scale and the touch-target sizes from the constitution.
- Tokens live in the Tailwind config. Tailwind's default palette and
  default type scale are not used.

**The till screen shell**, laid out right-to-left:

- A category tab row. Tapping a tab filters the item grid.
- An item grid of cards. Each card shows the item name, its price, and
  its image where one exists.
- An order summary panel pinned to the inline-end side at a fixed width,
  showing line items with quantity controls, and a footer carrying
  subtotal, discount, and total.
- A payment area in the panel footer with a method selector, cash
  default, received amount, and change due.

Tapping an item adds it to the summary panel. Quantity controls work.
Everything else is presentational — no persistence, no payment
processing, no printing.

**A screenshot review.** Before this is marked complete, capture the
till screen and critique it against the design brief in writing.

## What this must prove

- **The image-less state holds up.** Build the fixture set with roughly
  a third of items having no image. If the grid only looks right when
  every item has a photograph, the design has failed — the client will
  upload fifteen images and stop.
- **Arabic renders correctly throughout** — item names, category labels,
  button text — with numerals, prices, and change amounts running
  left-to-right inside the right-to-left layout.
- **Long names don't break the grid.** Include fixture items with names
  long enough to wrap to two lines and one that must truncate.
- **Amounts don't break the panel.** Include a five-digit total and a
  five-digit change amount.
- **The layout holds at 1366×768 and 1920×1080.** 1366×768 is the
  constraint that matters — it is what cheap terminals ship with.
- **Change due is the most prominent element** in the payment area.
- **Nothing moves between states.** Controls stay in fixed positions as
  the order grows, empties, and refills. Muscle memory is the primary
  interaction model.

## Fixture data

Use realistic restaurant content: Arabic item names, plausible Sudanese
Pound prices, and enough items that the grid scrolls. Six to eight
categories with uneven item counts — one category with three items and
one with more than twenty — so the layout is tested against real
imbalance rather than a tidy average.

Do not use placeholder text. Layout bugs in Arabic only surface with
real Arabic.

## Explicitly out of scope

Database, persistence, authentication, shifts, discounts logic, printing,
reports, settings, item management. Any screen other than the till.

## Acceptance

- Tokens are defined in one place and no component hardcodes a colour,
  font size, or spacing value.
- The till screen is fully operable by touch with no keyboard.
- Keyboard focus is visible; reduced-motion preference is respected.
- Playwright screenshots at both resolutions are captured and reviewed
  against the design brief, with the critique written down.