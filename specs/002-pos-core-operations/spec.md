# Feature Specification: POS Core Operations

**Feature Branch**: `002-pos-core-operations`
**Created**: 2026-08-15
**Status**: Draft
**Input**: User description: "Build the complete working point-of-sale system on top of the design system and till screen shell delivered by feature 001. Covers every remaining v1 capability, structured as seven prioritized, independently testable user stories."

## Overview

Feature 001 delivered design tokens and a presentational till screen driven by
fixture data. This feature makes the application real: it persists data, manages
the menu and the people using it, records and settles sales, prints, and
reports.

The seven user stories below are **strictly ordered by dependency**. Each must be
independently demonstrable on completion, leaving the application in a working
state. A story is not a slice that can be reordered — Story 4 cannot be built
before Story 3, because a shift records the user who opened it.

Constitution v1.0.0 governs throughout. Its principles on integer money,
append-only sales, price snapshots, the payments table shape, shift
reconciliation, and printing decoupled from the sale are binding here and are
not restated in full.

## Clarifications

### Session 2026-08-15

- Q: How is the thermal printer connected? → A: **Both Ethernet and USB must be supported.** Connection type becomes a setting, and the native layer implements two transports behind one interface. This widens Story 6 relative to the originally recorded Ethernet-only assumption.
- Q: Does the menu need sizes, variants, or modifiers? → A: **No — flat items only.** Where the restaurant sells a small and a large of something, those are two separate items. Confirmed against the client's menu; this is no longer a deferred assumption.
- Q: FR-058 commits every order with its payment atomically, yet FR-045 blocks shift close on an unpaid order. Which holds? → A: **No unpaid order can exist by construction.** The atomic commit stands; there are no held or parked orders in v1. FR-045 remains as a defensive integrity check that surfaces a data error at shift close, not a normal workflow.
- Q: How does sign-in resolve identity, given hashed PINs and possible PIN collisions? → A: **Pick your name, then enter your PIN.** The sign-in screen lists active users as tappable tiles; the PIN verifies the chosen identity rather than selecting it. PINs need no uniqueness rule and collisions are harmless.
- Q: What currency is the system priced in, and how many minor digits does it have? → A: **Sudanese Pound (SDG), zero decimals.** The minor unit is one whole pound, so every stored integer is a pound. No decimal separator appears anywhere and the numeric keypad carries no decimal key.
- Q: A nightly backup at a fixed time never runs if the machine is off overnight. What triggers it? → A: **A day boundary the application observes.** If no backup exists for the current day, one is taken at first launch of that day and again at shift close; a fixed nightly time remains a third opportunity rather than the only one. At most one backup is kept per day.
- Q: Can a cashier reach the shift report for a shift they have already closed? → A: **Current shift only.** A cashier sees the report for the shift they have open, and for the shift they have just closed until they sign out. Every past shift is administrator-only, so no cashier can read another's takings and none browses a shift picker.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Data foundation (Priority: P1)

The application starts for the first time on the client's machine. An empty
database is created, migrations apply, and a first-run wizard asks for the
restaurant's name and creates the first administrator with a PIN. From then on
the till screen reads its categories and items from the database instead of
fixtures.

**Why this priority**: Nothing else can exist without persistence, and every
later story writes to this schema. It is also where data safety is established —
backup and restore must exist before there is anything worth losing.

**Independent Test**: Delete the database file, launch the application, complete
the wizard, and confirm the till screen loads from the database with an empty
menu and a working administrator account.

**Acceptance Scenarios**:

1. **Given** no database file exists, **When** the application launches, **Then** a database is created, every migration applies in order, and the first-run wizard is presented.
2. **Given** the first-run wizard is showing, **When** the operator enters a restaurant name and creates the first administrator with a PIN, **Then** both are persisted and the application proceeds to normal operation.
3. **Given** the wizard has been completed once, **When** the application launches again, **Then** the wizard is never shown again and no default or seeded PIN exists at any point.
4. **Given** a database at an older schema version, **When** the application launches, **Then** only the migrations not yet applied run, in order, and the recorded schema version advances.
5. **Given** a populated database and no backup yet for today, **When** the application is first launched that day or a shift is closed, **Then** a consistent copy is written to the configured destination, any earlier copy for the same day is replaced, and copies older than 30 days are removed.
6. **Given** the machine was powered off through the configured nightly time, **When** it is next switched on, **Then** the missed backup is taken at launch rather than skipped.
7. **Given** a backup file, **When** the documented restore procedure is followed, **Then** the application starts on the restored data with no loss of committed records.
8. **Given** the database contains categories and items, **When** the till screen renders, **Then** it displays those records and no fixture content.

---

### User Story 2 - Menu and money destinations (Priority: P2)

An administrator sets up what the restaurant sells and where money arrives. They
create categories, add items with Arabic names, prices, a category, and an
optional photograph, and register the bank accounts that can receive customer
transfers.

**Why this priority**: An empty till sells nothing. The menu is the first thing
that makes the application useful, and bank accounts must exist before a bank
payment can name one.

**Independent Test**: Create categories, items with and without images, and bank
accounts; confirm they appear correctly on the till screen and that each
category carries its own visual identity.

**Acceptance Scenarios**:

1. **Given** the administrator is on the category screen, **When** they create, rename, reorder, and deactivate categories, **Then** the till screen's category band reflects each change and deactivated categories no longer appear there.
2. **Given** the administrator is creating an item, **When** they supply an Arabic name, a price, and a category, **Then** the item is saved and appears in that category on the till screen.
3. **Given** the administrator attaches a photograph to an item, **When** the item is saved, **Then** the image is stored as a file in the application data directory, resized to at most 400×400, encoded as WebP, and only its filename is held in the database.
4. **Given** an item with no image, **When** its card renders on the till screen, **Then** the designed category-coloured fallback from feature 001 is used and the card remains fully legible and tappable.
5. **Given** an item marked unavailable, **When** the till screen renders it, **Then** it is visibly dimmed and cannot be tapped to add to an order.
6. **Given** an item that appears on historical orders, **When** the administrator deactivates it, **Then** it disappears from the till screen while every historical order still shows it with its original name and price.
7. **Given** the administrator is on the bank accounts screen, **When** they add an account with a display name and account identifier, **Then** it becomes selectable as a destination when recording a bank payment.
8. **Given** any category, item, user, or bank account, **When** the administrator removes it, **Then** it is deactivated and never hard deleted.

---

### User Story 3 - People and access (Priority: P3)

An administrator adds the staff who will use the till, each with a name, a role,
and a PIN. Staff sign in by PIN at the start of their duty, and the application
knows who performed every action.

**Why this priority**: Every financial record from Story 4 onwards must name an
acting user. Accountability cannot be retrofitted onto records already written.

**Independent Test**: Create a cashier, sign in as them by PIN, confirm they can
reach the till but not the administrative sections, and confirm a wrong PIN is
rejected and rate-limited.

**Acceptance Scenarios**:

1. **Given** the administrator is on the users screen, **When** they create a user with a name, a role, and a PIN, **Then** the user can sign in with that PIN and the PIN is never stored or displayed in a readable form.
2. **Given** an existing user, **When** the administrator edits them, deactivates them, or resets their PIN, **Then** the change takes effect at the next sign-in attempt and a deactivated user cannot sign in.
3. **Given** the sign-in screen listing the active users, **When** a user taps their own name and enters the correct PIN, **Then** they are signed in and their name is visible in the interface for the duration of the session.
4. **Given** a user enters an incorrect PIN five times, **When** they attempt a sixth, **Then** that user is locked out for 60 seconds and told how long remains.
5. **Given** a signed-in cashier, **When** they attempt to reach user management, item management, category management, bank accounts, settings, or any report other than the shift report for their current shift, **Then** access is refused.
6. **Given** a signed-in administrator, **When** they navigate the application, **Then** every section is reachable.
7. **Given** any signed-in user, **When** they sign out, **Then** the session ends and the till is unreachable until someone signs in again.

---

### User Story 4 - Shifts and the cash drawer (Priority: P4)

A cashier begins their duty by opening a shift and counting the cash float in
the drawer. During service they may take cash out for a purchase, recording why.
At the end they count the drawer, and the application shows what it expected and
the difference.

**Why this priority**: An order cannot exist without a shift to belong to, so
shifts must precede selling. It is also the story that establishes the
cash-versus-bank separation that every later figure depends on.

**Independent Test**: Open a shift with a float, record a payout, close with a
counted amount, and confirm the expected figure and the variance are calculated
correctly.

**Acceptance Scenarios**:

1. **Given** no shift is open, **When** a cashier opens one with a counted opening float, **Then** the shift records that float, the opening user, and the opening time.
2. **Given** no shift is open, **When** anyone reaches the till screen, **Then** it is unavailable and the only offered action is to open a shift.
3. **Given** a shift is already open, **When** anyone attempts to open another, **Then** it is refused.
4. **Given** an open shift, **When** the cashier records a payout with an amount and a reason, **Then** it is stored against that shift with the acting user and reduces the expected cash.
5. **Given** an open shift with sales and payouts, **When** the cashier closes it with a counted cash amount, **Then** the application displays expected cash, counted cash, and the variance between them.
6. **Given** an open shift that somehow carries an order with no payment, **When** the cashier attempts to close it, **Then** closing is refused as a data-integrity failure and the offending order is identified. In normal operation this can never occur, because an order and its payment commit together.
7. **Given** a shift with both cash and bank sales, **When** any reconciliation figure is shown, **Then** cash in drawer and bank received are presented as two separate figures and bank amounts never enter the drawer calculation.

---

### User Story 5 - Selling (Priority: P5)

A cashier builds an order on the till screen, applies a discount if the customer
is owed one, takes payment in cash or by bank transfer, and the sale is
recorded. Later they can look back over the shift's orders and void one if it
was a mistake.

**Why this priority**: This is the product. Every story before it exists to make
this one possible, and the two after it describe what happens to a sale once it
exists.

**Independent Test**: Complete a cash sale with change due and a bank sale with a
reference number; confirm both appear in order history with correct totals, and
that voiding one removes it from the shift's totals.

**Acceptance Scenarios**:

1. **Given** an open shift, **When** the cashier taps items on the till screen, **Then** the order accumulates lines exactly as feature 001 established, now sourced from stored menu data.
2. **Given** an order under construction, **When** the cashier applies a discount below the configured threshold, **Then** it is accepted and the total updates.
3. **Given** an order under construction, **When** the cashier applies a discount above the configured threshold, **Then** an administrator PIN is required at that moment, and without it the discount is not applied.
4. **Given** a discount is applied, **When** the order is committed, **Then** the discount type, value, resolved amount, and the authorizing user are all recorded.
5. **Given** a completed order, **When** the cashier takes cash payment, **Then** they enter the amount received, the change due is shown, and a cash payment row is written.
6. **Given** a completed order, **When** the cashier takes a bank transfer, **Then** they select one of the registered bank accounts and enter a reference number, both of which are required before the payment can be recorded.
7. **Given** a payment is recorded, **When** the sale commits, **Then** the order, its lines, and its payment are written in a single transaction and the order number is assigned inside that transaction.
8. **Given** the first order after midnight, **When** its number is assigned, **Then** numbering has reset for the new day.
9. **Given** an order is committed, **When** its lines are inspected, **Then** each carries the item's name, unit price, and category name as they were at the moment of sale.
10. **Given** a menu price is later changed, **When** a historical order is viewed or reprinted, **Then** it shows the price that was charged, not the current one.
11. **Given** the current shift has orders, **When** the cashier opens order history, **Then** they see that shift's orders with their numbers, totals, payment methods, and status.
12. **Given** an order in history, **When** an administrator voids it with a reason, **Then** the void is recorded with the authorizing user, the time, and the reason, no original row is deleted or altered, and the order is excluded from every total.
13. **Given** a cashier without administrator authorization, **When** they attempt a void, **Then** it is refused.

---

### User Story 6 - Printing (Priority: P6)

Every completed sale produces a customer receipt and a kitchen ticket on the
thermal printer. The cashier can preview a receipt and reprint it from order
history.

**Why this priority**: A sale is complete and correct without a printed
document; the ledger is already right. Printing is what makes the sale usable in
the room, so it follows selling rather than blocking it.

**Independent Test**: Complete a sale and confirm both documents print with
correctly shaped Arabic; disconnect the printer, complete another sale, and
confirm the sale is still recorded and a retry is offered.

**Acceptance Scenarios**:

1. **Given** a sale has committed, **When** the print job is queued, **Then** it is queued only after the commit succeeded and never as part of the sale transaction.
2. **Given** a printed receipt and its on-screen preview, **When** they are compared, **Then** they are the same rendered image, one scaled, produced by a single renderer.
3. **Given** a customer receipt, **When** it prints, **Then** it carries the restaurant name and logo, the order number, the lines, subtotal, discount, total, the payment method, the bank reference where applicable, and the received and change amounts for a cash sale.
4. **Given** a kitchen ticket, **When** it prints, **Then** the order number is very large and only item names and quantities appear, with no prices.
5. **Given** Arabic text on either document, **When** it prints, **Then** it is correctly shaped and joined, having been rendered as an image rather than sent as printer text.
6. **Given** a cash payment, **When** printing occurs, **Then** the cash drawer is kicked open.
7. **Given** the printer is unreachable, **When** a sale completes, **Then** the sale and its payment remain committed, a non-blocking retry banner appears, the till stays fully usable, and no order or payment state changes.
8. **Given** a failed print job, **When** the cashier retries from the banner or reprints from order history, **Then** the document prints without any new financial record being created.
9. **Given** an order in history, **When** the cashier chooses preview, **Then** the receipt image is displayed, and preview is never a required step in the payment flow.
10. **Given** the configured paper width changes, **When** a document renders, **Then** it renders at the corresponding dot width with no other change.
11. **Given** the printer is connected over the network, or over USB, **When** a document is sent, **Then** it transmits over the configured connection type and the rest of the printing path is identical.

---

### User Story 7 - Reports (Priority: P7)

At the end of a shift a cashier prints their reconciliation to hand to the owner
with the cash. The owner reviews the day's income, split between cash and each
bank account, and sees which items the kitchen produced.

**Why this priority**: Reports read data the earlier stories write. They are last
because none of them can be meaningful until sales exist, and the business can
operate for a day without them.

**Independent Test**: Record sales across both payment methods, close a shift,
and confirm all three reports show correct figures with voided orders excluded.

**Acceptance Scenarios**:

1. **Given** a closed shift, **When** the shift report is produced, **Then** it shows expected cash against counted cash with the variance, bank received broken out per account, and the discounts and voids for that shift.
2. **Given** a shift report, **When** the cashier chooses to print it, **Then** it prints on the thermal printer through the same path as a receipt.
3. **Given** a selected date, **When** the daily sales report is produced, **Then** it shows total income split between cash and each bank account, plus gross, discounts, net, order count, and average ticket.
4. **Given** a selected date range, **When** the product report is produced, **Then** it shows quantity sold per item and per category with an hourly breakdown.
5. **Given** the daily sales or product report, **When** the date selection is set to today, yesterday, or a custom range, **Then** the figures recalculate for that period.
6. **Given** voided orders exist in the period, **When** any report is produced, **Then** those orders are excluded from every figure by filtering, and the void count is still reported on the shift report.
7. **Given** a signed-in cashier, **When** they open reports, **Then** they reach only the shift report for their current or just-closed shift, with no shift picker and no route to any earlier shift or another user's shift.
8. **Given** any report on screen, **When** the user interacts with it, **Then** no report action modifies any stored record.

---

### Edge Cases

- **Interrupted first run**: the application is closed part-way through the wizard. The next launch resumes the wizard rather than leaving a half-configured system or a database with no administrator.
- **Power loss mid-sale**: the machine loses power between building an order and committing it. On restart no partial order exists, no order number has been consumed, and the drawer reconciliation is unaffected.
- **Two sales in the same second**: order numbers remain unique and sequential because they are assigned inside the commit transaction.
- **Midnight crossing during a shift**: a shift opened before midnight and closed after it. Order numbers reset for the new day while the shift's own totals stay whole across the boundary.
- **Backup destination unavailable**: the configured path points at removable media that is not present. The failure is surfaced without preventing the application from operating or corrupting the live database.
- **Image upload of a very large or unsupported file**: rejected or resized rather than stored raw, and never written into the database.
- **Deactivated bank account with historical payments**: the account stops being selectable but every historical payment still names it, and it still appears in reports covering that period.
- **Last administrator**: the only remaining administrator cannot be deactivated or demoted, or the system becomes unadministrable.
- **PIN collision**: two users choosing the same PIN. Harmless, because the user picks their name before entering the PIN, so identity is never inferred from the PIN value.
- **Lockout during service**: a locked-out cashier during a busy period. The lockout is per user, so another user can sign in immediately.
- **Discount larger than the order total**: refused, so no order can total less than zero.
- **Payment less than the total in cash**: change due is negative; the sale cannot be committed as settled.
- **Void of an already voided order**: refused, and the original void stands.
- **Printer disconnected for an extended period**: queued jobs accumulate without blocking the till or consuming the interface, and the cashier can discard or retry them.
- **Receipt longer than the paper**: a long order's receipt renders in full and prints continuously rather than clipping.
- **Report over a period with no sales**: renders a deliberate zero state rather than a blank or broken layout.
- **Report over a shift where every order was voided**: all figures read zero and the void count is non-zero.

## Requirements *(mandatory)*

### Persistence and First Run (User Story 1)

- **FR-001**: The system MUST create its database on first launch and apply all schema migrations on every launch, in version order, forward only.
- **FR-002**: Migrations MUST be delivered as versioned files. An already-applied migration MUST never be edited; a correction is a new migration.
- **FR-003**: The system MUST record the applied schema version and MUST apply only the migrations not yet applied.
- **FR-004**: On first launch with no configured restaurant, the system MUST present a first-run wizard capturing the restaurant name and creating the first administrator with a PIN.
- **FR-005**: No default, seeded, or fallback PIN or account MUST exist at any point. The first administrator is created only by the wizard.
- **FR-006**: An interrupted first run MUST resume the wizard on next launch and MUST NOT leave the system with zero administrators.
- **FR-007**: The system MUST hold a settings store keyed by name, containing at least the restaurant name, logo, discount authorization threshold, paper width, printer connection type, printer address, and backup destination path. Later capabilities add keys to this same store.
- **FR-008**: An administrator MUST be able to view and change every setting through a settings screen.
- **FR-009**: The system MUST take an automatic daily backup of the database using a mechanism that produces a consistent copy while the application is running.
- **FR-009a**: The backup MUST be triggered by a day boundary the application itself observes, not by a wall-clock instant alone, because the machine is routinely powered off overnight. If no backup exists for the current calendar day, one MUST be taken at first launch of that day and again at shift close. A fixed nightly time MUST remain a third opportunity, not the only one.
- **FR-009b**: At most one backup MUST be retained per calendar day. A later trigger on a day that already has a backup MUST replace it rather than accumulate copies.
- **FR-010**: Backups MUST be retained for 30 days and older copies removed automatically.
- **FR-011**: The backup destination MUST be configurable so it can point at removable media, and a manual backup action MUST be available to an administrator.
- **FR-012**: A restore procedure MUST be documented and verified against a real backup before client handover.
- **FR-013**: An unavailable or unwritable backup destination MUST be surfaced to the user and MUST NOT prevent normal operation or affect the live database.
- **FR-014**: The till screen MUST read its categories and items from stored data rather than fixtures.
- **FR-015**: The fixture layer MUST be retained for testing and MUST NOT be deleted.

### Menu and Money Destinations (User Story 2)

- **FR-016**: Administrators MUST be able to create, rename, reorder, and deactivate categories.
- **FR-017**: Category order MUST be explicit and MUST determine the order of the till screen's category band.
- **FR-018**: Administrators MUST be able to create and edit items with an Arabic name, a price, a category, an optional image, and an availability toggle.
- **FR-019**: Item prices MUST be captured and held as integer minor units and formatted for display only at the presentation boundary.
- **FR-020**: An uploaded item image MUST be resized to a maximum of 400×400, encoded as WebP, and stored as a file in the application data directory, with only its filename held in the database.
- **FR-021**: An item with no image MUST render the designed category-coloured fallback established by feature 001 and MUST remain fully legible and tappable.
- **FR-022**: An item marked unavailable MUST render visibly dimmed on the till screen and MUST NOT be tappable.
- **FR-023**: Administrators MUST be able to create, edit, and deactivate bank accounts, each with a display name, an account identifier, and an active flag.
- **FR-024**: Only active bank accounts MUST be selectable when recording a payment; deactivated accounts MUST still resolve on historical payments and in reports covering periods when they were active.
- **FR-025**: No category, item, user, or bank account MUST ever be hard deleted. Removal is deactivation, so historical orders remain intact.
- **FR-026**: Items have no sizes, variants, or modifiers. A small and a large of the same product are two separate items.

### People and Access (User Story 3)

- **FR-027**: Administrators MUST be able to create, edit, deactivate, and reset the PIN of users.
- **FR-028**: Each user MUST have a name and exactly one of two roles: administrator or cashier.
- **FR-029**: A PIN MUST be 4 to 6 digits and MUST be stored only in an irreversibly hashed form. A PIN MUST never be stored, displayed, or written to any log in plaintext.
- **FR-030**: Sign-in MUST be a two-step act: the user selects their own name from the list of active users, then enters their PIN, which verifies that chosen identity. A PIN MUST NOT be used to search for or select a user. Users MUST be able to sign out, after which the till is unreachable until someone signs in.
- **FR-030a**: PINs MUST NOT be required to be unique across users, and the system MUST NOT refuse a PIN on the grounds that another user already holds it. Because identity is chosen before the PIN is entered, a shared PIN value MUST NOT allow either user to sign in as the other.
- **FR-031**: Five consecutive failed PIN attempts MUST lock that user for 60 seconds. The lockout MUST be per user and MUST NOT prevent another user from signing in.
- **FR-032**: PIN entry MUST be possible by touch alone, using an on-screen keypad, with no physical keyboard assumed.
- **FR-033**: Cashiers MUST reach only the till, order history for the current shift, shift open and close, payouts, and the shift report for their current shift as defined by FR-090a.
- **FR-034**: Administrators MUST reach every section, including user, category, item, and bank account management, settings, and all reports.
- **FR-035**: A restricted section MUST be unreachable rather than visible-but-failing, and MUST NOT be reachable by any alternative route.
- **FR-036**: The system MUST NOT allow the last active administrator to be deactivated or changed to a cashier.
- **FR-037**: Every financial mutation — order commit, payment, discount, void, payout, shift open, shift close — MUST record the acting user.

### Shifts and the Cash Drawer (User Story 4)

- **FR-038**: A cashier MUST be able to open a shift by entering a counted opening float, recording the opening user and time.
- **FR-039**: At most one shift MUST be open at any moment. Opening a second MUST be refused.
- **FR-040**: The till MUST be unavailable when no shift is open, and the interface MUST direct the user to open one.
- **FR-041**: Every order MUST belong to exactly one shift, fixed at commit.
- **FR-042**: A cashier MUST be able to record a payout during a shift with an amount and a reason, stored against that shift with the acting user.
- **FR-043**: Expected cash MUST be calculated as opening float plus cash sales, minus cash refunds, minus payouts.
- **FR-044**: Shift close MUST capture a counted cash amount and display expected, counted, and the variance between them, recording the closing user and time.
- **FR-045**: A shift MUST NOT close while any order on it carries no payment, and the blocking order MUST be identified to the user. This is a defensive integrity check, not a workflow: because FR-058 commits every order together with its payment, an order with no payment indicates corruption rather than an unsettled sale.
- **FR-045a**: The system MUST NOT provide any way to hold, park, or save an order without payment. There are no open tabs in v1.
- **FR-046**: Bank payments MUST NOT enter the cash drawer reconciliation under any circumstance.
- **FR-047**: Cash in drawer and bank received MUST be presented as two separate figures wherever either appears, and MUST NOT be combined into a single revenue figure unless both components are shown alongside it.

### Selling (User Story 5)

- **FR-048**: A cashier MUST be able to build an order on the till screen using the interaction established by feature 001, now driven by stored menu data.
- **FR-049**: Order-level discounts MUST be supported as either a percentage or a fixed amount. Line-level discounts MUST NOT exist.
- **FR-050**: A discount MUST record its type, its entered value, and the resolved discount amount in minor units. A percentage MUST round half-up to the nearest minor unit — under FR-093a, the nearest whole pound — and the rounded result is what is stored.
- **FR-051**: A discount whose resolved amount exceeds the configured threshold MUST require administrator authorization at the point of application, given by naming an administrator and entering that administrator's PIN, consistent with FR-030. A cashier MUST NOT be able to self-authorize.
- **FR-052**: Every discount MUST record the authorizing user.
- **FR-053**: A discount MUST NOT reduce an order total below zero.
- **FR-054**: Payment MUST be recordable as cash or as a bank transfer. A bank payment MUST require both a selected active bank account and a reference number.
- **FR-055**: Payments MUST be written to a payments store that permits several payments per order, even though the interface records exactly one.
- **FR-056**: Payments MUST be confirmed at the moment of entry. No pending or verification state MUST exist in the interface.
- **FR-057**: A cash payment MUST capture the amount received and display the change due. An order MUST NOT be settled with a received amount below the total.
- **FR-058**: The order, its lines, its discount, and its payment MUST be committed in a single atomic transaction. A failure MUST leave no partial order and MUST NOT consume an order number.
- **FR-059**: Order numbers MUST be assigned inside the commit transaction, MUST be unique, and MUST reset daily.
- **FR-060**: Each order line MUST store the item reference plus the item's name, unit price, and category name as they were at the moment of sale.
- **FR-061**: Receipts, order history, and every report MUST read the stored snapshot values, never the current menu record, for names and prices.
- **FR-062**: Changing a menu price or name MUST NOT alter any historical order, receipt, or report figure.
- **FR-063**: A cashier MUST be able to view order history for the current shift, showing order number, total, payment method, and status.
- **FR-064**: An order MUST be voidable only with administrator authorization and a recorded reason, capturing the voiding user and the time.
- **FR-065**: A void MUST be recorded additively. No order, line, or payment record MUST be updated to change financial meaning or deleted.
- **FR-066**: A voided order MUST be excluded from every total and report by filtering, and MUST NOT be voidable a second time.

### Printing (User Story 6)

- **FR-067**: A single renderer MUST produce the image used for both the on-screen preview and the printed output, so the two cannot diverge.
- **FR-068**: Documents MUST render at the configured printer dot width, be reduced to one-bit monochrome, and be transmitted as a raster image.
- **FR-069**: Arabic text MUST be rendered as part of the document image. Printer text modes and codepages MUST NOT be relied upon for Arabic.
- **FR-070**: The system MUST support both a network-connected printer addressed over the network and a USB-connected printer. The connection type MUST be a setting, and both MUST be driven through one common path so that only the transport differs.
- **FR-071**: Every completed sale MUST produce a customer receipt and a kitchen ticket.
- **FR-072**: The customer receipt MUST carry the restaurant name and logo, the order number, the order lines, subtotal, discount, total, the payment method, the bank reference where applicable, and the amount received and change due for a cash sale.
- **FR-073**: The kitchen ticket MUST show the order number at a very large size and item names and quantities only, with no prices.
- **FR-074**: A cash payment MUST trigger the cash drawer to open.
- **FR-075**: A print job MUST be queued only after the sale has committed. Printing MUST NOT be part of the sale transaction.
- **FR-076**: A printer failure MUST surface a non-blocking retry banner, MUST NOT block or delay the till, and MUST NOT alter, roll back, or delay any order or payment record.
- **FR-077**: Queued jobs MUST survive a prolonged printer outage without blocking the interface, and the cashier MUST be able to retry or discard them.
- **FR-078**: Preview and reprint MUST be available from order history, and a reprint MUST NOT create any new financial record.
- **FR-079**: Preview MUST NOT be a mandatory step in the payment flow.
- **FR-080**: A receipt longer than one screen MUST render and print in full without clipping.

### Reports (User Story 7)

- **FR-081**: The system MUST provide a shift report showing expected cash, counted cash, and variance; bank received broken out per bank account; and the discounts and voids for that shift.
- **FR-082**: The shift report MUST be printable on the thermal printer through the same rendering and transmission path as a receipt.
- **FR-083**: The system MUST provide a daily sales report showing total income split between cash and each bank account, plus gross sales, total discounts, net sales, order count, and average ticket.
- **FR-084**: The system MUST provide a product report showing quantity sold per item and per category, with an hourly breakdown.
- **FR-085**: The daily sales and product reports MUST offer date selection of today, yesterday, and a custom range. On the shift report, selecting a shift MUST be available to an administrator only; a cashier's shift report carries no selection at all, per FR-090a.
- **FR-086**: Voided orders MUST be excluded from every figure in all three reports, while the shift report still reports the count of voids.
- **FR-087**: Gross sales, total discounts, and net sales MUST be presented as three distinct lines.
- **FR-088**: Cash and per-bank-account figures MUST remain separately identifiable in every report.
- **FR-089**: Reports MUST be read-only. No report action MUST modify any stored record.
- **FR-090**: A cashier MUST reach only the shift report. All three reports MUST be reachable by an administrator.
- **FR-090a**: A cashier's shift report MUST be scoped to the shift they currently have open, and after closing, to the shift they have just closed until they sign out. A cashier MUST NOT be offered a shift picker, a date selection on the shift report, or any route to a shift belonging to another user or to an earlier session. Reports for past shifts MUST be reachable by an administrator only.
- **FR-091**: A report over a period with no qualifying orders MUST render a deliberate zero state.
- **FR-092**: No file export of any report MUST be provided in v1.

### Cross-Cutting Requirements

- **FR-093**: All monetary values MUST be held and calculated as integer minor units. Formatting to a display string MUST happen only at the presentation boundary.
- **FR-093a**: The currency is the Sudanese Pound (SDG) with zero decimal places. One minor unit is one whole pound, so a stored integer of 250 is 250 SDG.
- **FR-093b**: No monetary input or display MUST offer or accept a decimal separator. The on-screen numeric keypad for money MUST NOT carry a decimal key, and every amount MUST render as a whole number with a thousands separator and the SDG currency label.
- **FR-094**: Every new screen MUST inherit the token system delivered by feature 001 and MUST NOT introduce a hardcoded colour, font size, or spacing value.
- **FR-095**: Every new screen MUST lay out right-to-left using logical directional properties, with numerals, amounts, times, and reference numbers running left-to-right within it, in Western Arabic digit forms.
- **FR-096**: Every new screen MUST be fully operable by touch alone, with an on-screen numeric keypad available for every numeric input and no physical keyboard assumed.
- **FR-097**: Every new screen MUST hold without clipping or horizontal scrolling at 1366×768 and at 1920×1080.
- **FR-098**: Every interactive control MUST carry a text label; icon-only controls are a defect. Copy MUST be Arabic, plain, and active.
- **FR-099**: Every interactive element MUST show visible keyboard focus, `prefers-reduced-motion` MUST be respected, and no layout shift MUST occur as data loads.
- **FR-100**: The application MUST function with no network connection at all times. No capability in this feature MUST depend on internet access, and no telemetry or remote call MUST exist.

### Key Entities

- **Setting**: a named configuration value. Holds the restaurant name, logo, discount threshold, paper width, printer connection type, printer address, and backup path. Extended by later capabilities.
- **Category**: a named grouping of menu items with an explicit display order, a visual identity, and an active flag.
- **Item**: a sellable menu entry with an Arabic name, a price in minor units, a parent category, an optional image filename, an availability flag, and an active flag.
- **Bank Account**: a destination that can receive a customer transfer, with a display name, an account identifier, and an active flag.
- **User**: a person who operates the application, with a name, a role of administrator or cashier, a hashed PIN, and an active flag.
- **Shift**: a period of duty, with an opening float, opening user and time, closing counted cash, closing user and time, and its derived expected cash and variance.
- **Payout**: cash removed from the drawer during a shift, with an amount, a reason, the acting user, and a time.
- **Order**: a sale belonging to exactly one shift, with a daily-resetting order number, a discount type, value and resolved amount, the discount authorizer, totals, a status, the acting user, and a time.
- **Order Line**: an item on an order, carrying the item reference plus the name, unit price, and category name snapshotted at the moment of sale, with a quantity and a line total.
- **Payment**: an amount received against an order, with a method of cash or bank, a bank account and reference number where the method is bank, an unused verification timestamp reserved for a later capability, and a time.
- **Void**: the record that an order no longer counts, referencing the original order and carrying the voiding user, the time, and a reason.
- **Print Job**: a queued document awaiting transmission, with its kind, its source order where applicable, and its state.
- **Backup**: a copy of the database at the configured destination, identified by its calendar day, at most one per day, subject to 30-day retention.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Starting from no database, an operator reaches a working till with an administrator account in under 2 minutes, entering only a restaurant name and a PIN.
- **SC-002**: 100% of launches leave the database at the current schema version, and no already-applied migration is ever re-run.
- **SC-002a**: Every calendar day on which the application was used at all ends with exactly one backup, including days when the machine was switched off through the configured nightly time.
- **SC-003**: A backup taken while the application is running restores to a database that opens and contains every record committed before the backup, verified at least once before handover.
- **SC-004**: An administrator can add a category, three items, and a bank account and see all of them on the till screen in under 5 minutes without assistance.
- **SC-005**: 100% of item images stored are at most 400×400, and zero image data is held in the database.
- **SC-006**: Zero records are removed from the system by deletion; every removal is a deactivation and every historical order remains complete.
- **SC-007**: A wrong PIN is rejected in every case, and the sixth consecutive wrong attempt locks that user for 60 seconds while other users remain able to sign in.
- **SC-008**: Zero readable PINs appear in stored data or in any log.
- **SC-009**: A cashier can reach zero administrative sections by any route, and an administrator can reach all of them.
- **SC-009a**: A cashier can reach zero shift reports other than their current or just-closed shift, by any route.
- **SC-010**: 100% of financial records name the user who created them.
- **SC-011**: For any shift, expected cash equals opening float plus cash sales minus cash refunds minus payouts, and the variance equals counted minus expected, verified against hand-calculated figures.
- **SC-012**: Bank amounts appear in zero cash drawer reconciliation figures.
- **SC-012a**: Zero decimal separators appear in any monetary input or display, and every money keypad in the application offers digits only.
- **SC-013**: A cashier completes a cash sale from first item tap to committed sale in under 30 seconds using touch only.
- **SC-014**: Order numbers are unique for the day and restart at the first number after midnight, across at least 100 consecutive sales.
- **SC-015**: Changing a menu price changes zero figures on any previously committed order, receipt, or report.
- **SC-016**: A discount above the threshold is applied in zero cases without an administrator PIN.
- **SC-017**: A voided order contributes zero to every shift and report figure, while its original records remain present and unmodified.
- **SC-018**: An interrupted commit leaves zero partial orders and consumes zero order numbers.
- **SC-019**: The on-screen preview and the printed receipt are the same image, verified by comparing the preview against a scan or photograph of the print.
- **SC-020**: 100% of Arabic text on printed documents is correctly shaped and joined.
- **SC-021**: With the printer disconnected, 100% of sales still commit, the till remains usable throughout, and a retry is offered for every failed job.
- **SC-022**: A receipt reprinted from history creates zero new financial records and matches the original document exactly.
- **SC-023**: All three reports reconcile to hand-calculated figures for a test day containing cash sales, bank sales across two accounts, discounts, payouts, and at least one void.
- **SC-024**: Voided orders appear in zero report figures across all three reports.
- **SC-025**: A report over an empty period renders a designed zero state rather than a blank or broken layout in 100% of cases.
- **SC-026**: Zero hardcoded colour, font size, or spacing values exist across every screen added by this feature.
- **SC-027**: Every screen added by this feature renders without clipping or horizontal scrolling at 1366×768 and at 1920×1080.
- **SC-028**: Every screen added by this feature is completable by touch alone, with zero actions requiring a physical keyboard.
- **SC-029**: Zero controls added by this feature are icon-only.
- **SC-030**: The application completes every capability in this feature with the machine disconnected from all networks, except transmission to a network-connected printer on the local network.

## Assumptions

- **Both printer connection types are in scope**, per the 2026-08-15 clarification. Connection type is a setting and both transports sit behind one interface. This widens the originally recorded Ethernet-only assumption.
- **The menu is flat**, confirmed 2026-08-15. No sizes, variants, or modifiers exist; a small and a large are two items.
- **The currency is SDG with zero decimals**, confirmed 2026-08-15. It is fixed, not configurable; no multi-currency support exists in v1.
- **Settings are a key-value store** with an administrator screen, extended by later capabilities rather than by a new store per capability.
- **The first administrator is created only by the first-run wizard.** There is no recovery path for a lost administrator PIN beyond another administrator resetting it, and none is in scope for v1.
- **Records are deactivated, never hard deleted**, so every historical order remains resolvable.
- **The shift report prints; the daily sales and product reports are on-screen** with printing optional.
- **A cashier's shift report is the shift in front of them**, confirmed 2026-08-15. It covers the open shift, and the just-closed shift until sign-out, and nothing else. Historical shift reports are an administrator capability.
- **Report data is read-only.** No report screen offers an action that writes.
- **Order numbers reset on calendar date**, not on shift boundary, so a shift crossing midnight contains two number ranges.
- **An order never exists unpaid**, confirmed 2026-08-15. Payment commits with the order, so there are no held orders or open tabs. FR-045 survives only as a corruption guard.
- **Refunds are not a v1 interface capability.** Expected cash includes a cash refunds term because the constitution defines it, but the only way an order stops counting in v1 is a void.
- **Change due for a cash payment is informational.** The drawer figure is derived from the order total, not from the received amount.
- **The logo is an image supplied through settings** and is subject to the same storage rules as item images.
- **Verification runs against the development server with native calls mocked** for interface work, with native-layer behaviour covered by its own tests, per Constitution Principle XIV.

## Dependencies

- **Feature 001** must be complete. This feature builds on its token system, its till screen, and its fixture shapes.
- **Constitution v1.0.0** governs. Principles I through XVI all bind; II, III, IV, V, VI, VII, VIII, IX, XII, and XV bind especially directly on this feature.
- **`design-brief.md` in the repository root** remains the binding design brief for every screen added here, and Principle XIII's two-pass design process applies to each of them.
- **A physical thermal printer of the client's model** must be available to verify Story 6 against real output, in both connection modes if both are to be shipped.
- **The client's actual menu** was used to confirm the flat item model and is the source of the real category and item content.

## Out of Scope

Constitution Article XVI governs. Excluded entirely from v1:

- Tables and floor plan
- Customer accounts
- Inventory depletion
- Kitchen display screen
- Multi-terminal or LAN access between terminals
- Cloud sync
- Loyalty
- Online ordering
- Supplier or purchasing records
- Line-level discounts
- Payment verification workflow
- Split payments in the interface — the payments store supports several rows per order, but the till records one
- Refunds as a distinct interface capability
- Held or parked orders and open tabs — an order is always committed together with its payment
- File export of reports
- Item sizes, variants, and modifiers
