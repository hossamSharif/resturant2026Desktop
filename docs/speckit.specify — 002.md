 

Covers every remaining v1 capability. Structured as seven prioritized,
independently testable user stories so implementation can proceed in
bounded increments, each ending at a working application.

---

Build the complete working point-of-sale system on top of the design
system and till screen shell delivered by feature 001.

Feature 001 produced design tokens and a presentational till screen
driven by fixture data. This feature makes the application real: it
persists data, manages the menu and the people using it, records and
settles sales, prints, and reports.

Constitution v1.0.0 governs throughout. Its principles on integer money,
append-only sales, price snapshots, the payments table shape, shift
reconciliation, and printing decoupled from the sale are binding and are
not restated in full here.

The seven user stories below are strictly ordered by dependency. Each
must be independently demonstrable on completion, leaving the
application in a working state.

---

## User Story 1 — Data foundation (P1)

The application starts for the first time on the client's machine. An
empty database is created, migrations apply, and a first-run wizard asks
for the restaurant's name and creates the first administrator with a
PIN. From then on the till screen reads its categories and items from
the database instead of fixtures.

**Why first**: nothing else can exist without persistence, and every
later story writes to this schema.

**Independent test**: delete the database file, launch, complete the
wizard, and confirm the till screen loads from SQLite with an empty
menu and a working admin account.

Includes:
- SQLite schema and forward-only versioned migrations applied on startup
- First-run wizard: restaurant name, then first admin with PIN. No
  seeded or default PIN exists at any point
- A settings store holding restaurant name, logo, discount threshold,
  paper width, printer address, and backup path. Later stories add their
  own keys to it
- Nightly automatic backup via SQLite's online backup API, 30-day
  retention, configurable destination path, plus a manual backup action
  and a documented, verified restore procedure
- The till screen switched from fixtures to live queries

The fixture layer is retained for testing. It is not deleted.

---

## User Story 2 — Menu and money destinations (P2)

An administrator sets up what the restaurant sells and where money
arrives. They create categories, add items with Arabic names, prices,
category, and an optional photograph, and register the bank accounts
that can receive customer transfers.

**Independent test**: create categories, items with and without images,
and bank accounts; confirm they appear correctly on the till screen and
that the category ramp assigns each category its identity.

Includes:
- Category management: create, rename, reorder, deactivate
- Item management: create and edit with Arabic name, price, category,
  optional image, and an availability toggle
- Image upload stored as a file in the app data directory with the
  filename in the database, resized to a maximum of 400×400 and encoded
  as WebP
- Unavailable items render visibly dimmed and are not tappable on the
  till screen
- Bank account management: display name, account identifier, active
  toggle
- Nothing is ever hard deleted. Deactivation only, so historical orders
  remain intact

---

## User Story 3 — People and access (P3)

An administrator adds the staff who will use the till, each with a name,
a role, and a PIN. Staff sign in by PIN at the start of their duty and
the application knows who performed every action.

**Independent test**: create a cashier, sign in as them by PIN, confirm
they can reach the till but not the admin sections, and confirm a wrong
PIN is rejected and rate-limited.

Includes:
- User management: create, edit, deactivate, reset PIN
- Two roles: administrator and cashier
- PIN sign-in and sign-out. Five failed attempts locks that user for 60
  seconds
- Cashiers reach the till and their own shift report only.
  Administrators reach everything
- Every financial mutation from here on records the acting user

---

## User Story 4 — Shifts and the cash drawer (P4)

A cashier begins their duty by opening a shift and counting the cash
float in the drawer. During service they may take cash out for a
purchase, recording why. At the end they count the drawer, and the
application shows what it expected and the difference.

**Independent test**: open a shift with a float, record a payout, close
with a counted amount, and confirm the expected figure and variance are
calculated correctly.

Includes:
- Shift open with a counted opening float, recording the user and time
- Payout entry during a shift: amount, reason, user
- Shift close with a counted cash amount, showing expected, counted, and
  variance
- The till is unavailable when no shift is open
- Two shifts cannot be open at once
- A shift cannot close while any order on it is unpaid
- **Bank transfers never enter the drawer reconciliation.** Cash in
  drawer and bank received are presented as two separate figures
  throughout

---

## User Story 5 — Selling (P5)

A cashier builds an order on the till screen, applies a discount if the
customer is owed one, takes payment in cash or by bank transfer, and the
sale is recorded. Later they can look back over the shift's orders and
void one if it was a mistake.

**Independent test**: complete a cash sale with change due and a bank
sale with a reference number; confirm both appear in order history with
correct totals, and that voiding one removes it from the shift's totals.

This story implements the previously specified order lifecycle in full:
order building, order-level discount with administrator authorization
above the configured threshold, payment recording to the payments table
with cash or a selected bank account, daily-resetting order numbers
assigned inside the commit transaction, order history for the current
shift, and administrator-authorized voids with a reason.

Payments are confirmed at entry. There is no pending or verification
state.

---

## User Story 6 — Printing (P6)

Every completed sale produces a customer receipt and a kitchen ticket on
the thermal printer. The cashier can preview a receipt and reprint it
from order history.

**Independent test**: complete a sale and confirm both documents print
with correctly shaped Arabic; unplug the printer, complete another sale,
and confirm the sale is still recorded and a retry is offered.

Includes:
- A single canvas renderer producing the bitmap for both the on-screen
  preview and the printed output, so the two cannot diverge
- Rendered at the configured dot width, thresholded to one-bit
  monochrome, transmitted as an ESC/POS raster
- Customer receipt: restaurant name and logo, order number, lines,
  subtotal, discount, total, payment method, bank reference where
  applicable, received and change for cash
- Kitchen ticket: order number very large, item names and quantities
  only, no prices
- Cash drawer kick on cash payments
- Printing is queued only after the sale has committed. A printer
  failure surfaces a non-blocking retry banner, never blocks the till,
  and never alters order or payment state
- Preview and reprint available from order history. Preview is never
  mandatory in the payment flow

---

## User Story 7 — Reports (P7)

At the end of a shift a cashier prints their reconciliation to hand to
the owner with the cash. The owner reviews the day's income, split
between cash and each bank account, and sees which items the kitchen
produced.

**Independent test**: record sales across both payment methods, close a
shift, and confirm all three reports show correct figures with voided
orders excluded.

Three reports:
- **Shift report** — cash expected against counted with variance, bank
  received broken out per account, discounts and voids for that shift.
  Prints on the thermal printer
- **Daily sales** — total income split cash against each bank account,
  gross, discounts, net, order count, average ticket
- **Product report** — quantity sold per item and per category with an
  hourly breakdown, so the owner can plan preparation and staffing

Date selection: today, yesterday, and a custom range. Voided orders are
excluded from all three. No file export in v1.

---

## Assumptions requiring confirmation

These are recorded defaults. Two need real-world verification before the
stories that depend on them are implemented:

- **The thermal printer is an Ethernet model addressed by IP over TCP
  port 9100.** If it is USB, story 6's native layer changes
  substantially. Confirm before implementing story 6.
- **The menu has no sizes, variants, or modifiers.** Where the
  restaurant sells a small and a large of something, these are two
  separate items. Confirm against the client's actual menu before
  implementing story 2.

Further recorded assumptions: settings are key-value with an
administrator screen; the first administrator is created only by the
first-run wizard; records are deactivated and never hard deleted; the
shift report prints while the other two are on-screen with an optional
print; report data is read-only.

---

## Out of scope

Constitution Article XVI still governs. Excluded entirely: tables and
floor plan, customer accounts, inventory depletion, kitchen display
screen, multi-terminal or LAN access, cloud sync, loyalty, online
ordering, supplier records, line-level discounts, payment verification
workflow, and split payments in the interface — the payments table
supports several rows per order, but the till records one.