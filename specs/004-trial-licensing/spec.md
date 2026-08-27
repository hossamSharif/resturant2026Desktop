# Feature Specification: Free Trial and Offline Activation

**Feature Branch**: `004-trial-licensing`
**Created**: 2026-08-26
**Status**: Draft
**Input**: User description: "Add a free trial. When the app is installed a counter tracks orders. At 20 orders the trial ends, the user is notified and asked to open the wifi so there is an internet connection. A random number is generated and sent to the admin, who sends it to the user, who adds it in the app, and the app activates for a year."

## Overview

Every install of this application can trade forever. This feature introduces a
commercial gate: twenty completed orders are free, after which the till refuses
new sales until the shop obtains an activation code from the vendor. A code
grants a one-year term, after which the same exchange renews it.

The original description had the application email a code to the vendor. That is
not buildable here. **Constitution Principle I forbids network access
permanently** — restated as FR-100 and SC-030 of feature 002 — so no capability
in this application may send or receive anything. It is also not a lock: a code
the application generates and then checks against itself is a code sitting in
`pos.db` where anyone can read it.

This feature therefore inverts the exchange. The application derives and displays
a **request code**. The shop sends that code to the vendor over WhatsApp or email
**from a phone**, which is where the internet connection in the original
description actually lives. The vendor computes the matching **activation code**
with a key the shop does not have, and sends it back. The application verifies it
by recomputation, entirely offline.

The four user stories below are ordered by dependency: the counter must exist
before it can block, the block must exist before activation clears it, and
activation must exist before a term can expire.

Constitution v1.2.0 governs throughout. Its principles on permanent offline
operation, append-only sales records, authorization, the two interface registers,
design fidelity, and forward-only migrations are binding here and are not
restated in full.

## Clarifications

### Session 2026-08-26

- Q: How is the activation code produced and checked? → A: **Challenge and response.** The application derives a request code from a machine-bound identity and a licence term number. The vendor derives the activation code from the request code and a secret key. The application verifies by recomputing the same derivation. The application never stores a correct answer, and never transmits anything.
- Q: How does the request code reach the vendor, given the application cannot use the network? → A: **The shop sends it.** The application displays the code with the vendor's WhatsApp number and email address. The exchange happens on a person's phone. The application makes no network call at any point, so Principle I is untouched.
- Q: What counts toward the twenty free orders? → A: **Completed orders only.** The counter increments inside the same transaction that commits an order, so a refused or interrupted sale never consumes a free order. Voids do not decrement it — a void is a new record, not an erasure (Principle III).
- Q: What is refused when the trial is exhausted? → A: **New sales only.** Order history, all three reports, reprints, shift close, payouts, and settings remain fully usable so the shop can finish its books and close its day. Blocking those would trap money in an unreconciled drawer.
- Q: Is one activation good for a second till in the same shop? → A: **No, one machine one licence.** The request code is bound to a machine identity, so an activation code produced for one machine is refused on another. A second register is a second purchase.
- Q: A reinstall or a deleted database resets the counter. Is that accepted? → A: **No, an anchor outside the database holds.** A signed record in the per-user Windows registry carries the same counter. The effective state is whichever of the two is further along, so removing either one alone changes nothing.
- Q: The one-year term depends on the system clock, which can be set backwards. → A: **A high-water date holds.** The latest date ever observed is recorded, and a system clock reading earlier than it is disregarded for licence purposes. Rolling the clock back gains nothing. No clock reading ever locks the application.
- Q: What character set do the codes use? → A: **Digits only, twelve of them, grouped four-four-four.** Article XI requires an on-screen keypad for every numeric input on a till screen, and digits let the existing keypad serve. Digits are also unambiguous when read aloud over a phone, where letters are not.
- Q: Who may type the activation code? → A: **Anyone may read the request code, an administrator must enter the response.** A cashier alone during service can read the code to the vendor. Applying the result requires an administrator PIN, matching how Article VIII already gates an over-threshold discount.
- Q: Does this feature add a third full-screen takeover? → A: **No.** The licence surface is a till interruption occupying the item grid while the header and navigation rail stand, which is the pattern every other blocking flow in the application already uses.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - The trial counter (Priority: P1)

A shop installs the application and begins trading. Each completed sale consumes
one of twenty free orders. A quiet indicator on the till shows how many remain,
becoming insistent only as the end approaches, so the end of the trial is never
a surprise that lands in the middle of a busy service.

**Why this priority**: Nothing else in this feature can be built or demonstrated
until there is a count to act on. It is also the only story that touches the sale
path, so it must be proven safe before anything is layered on it.

**Independent Test**: Complete several sales and confirm the remaining count
falls by exactly one per completed sale, is unchanged by a refused sale, and
survives both a restart and a deletion of the database.

**Acceptance Scenarios**:

1. **Given** a freshly installed application, **When** the till is first reached, **Then** twenty free orders remain and the trial indicator says so.
2. **Given** an unactivated application, **When** a sale commits, **Then** exactly one free order is consumed.
3. **Given** an unactivated application, **When** a sale is refused for any reason, **Then** no free order is consumed.
4. **Given** an unactivated application, **When** a committed order is later voided, **Then** the consumed free order is not returned.
5. **Given** five or fewer free orders remain, **When** the till is shown, **Then** the indicator carries a warning tone rather than its resting tone.
6. **Given** exactly three free orders remain, **When** the till is shown, **Then** a dismissible notice explains what will happen and shows the request code, and that notice does not appear a second time.
7. **Given** an activated application, **When** the till is shown, **Then** no trial indicator appears at all.
8. **Given** a consumed trial, **When** the database is deleted and the application restarts, **Then** the trial is still consumed.

---

### User Story 2 - The block and the request code (Priority: P2)

The twentieth sale completes and the free trial is over. The next attempt to sell
is refused. In its place the till explains what has happened, displays the request
code, and names the two ways to send it to the vendor. Everything the shop needs
to finish its day still works.

**Why this priority**: The block is the whole point of the counter, and the
request code it displays is the input to activation. Both must exist before a code
can be issued against them.

**Independent Test**: With the trial exhausted, confirm a sale is refused with an
explanation and a request code, and confirm history, reports, payouts and shift
close all still operate.

**Acceptance Scenarios**:

1. **Given** twenty free orders are consumed, **When** a sale is attempted, **Then** it is refused, nothing is written, and the licence surface opens in place of the item grid.
2. **Given** the licence surface is open, **When** it is read, **Then** it states the trial has ended, shows the twelve-digit request code grouped for reading aloud, and gives the vendor's WhatsApp number and email address.
3. **Given** the licence surface is open, **When** the shop is told to obtain an internet connection, **Then** the instruction is addressed to their phone and the application itself makes no network call.
4. **Given** the trial is exhausted, **When** order history, any report, a reprint, a payout, or shift close is used, **Then** each works normally.
5. **Given** the trial is exhausted, **When** the licence surface is open, **Then** the header and the navigation rail remain visible and usable at full contrast.
6. **Given** the trial is exhausted, **When** the application is restarted, **Then** the block still holds.
7. **Given** the same machine, **When** the request code is read on two separate occasions with no activation between them, **Then** it is identical both times.

---

### User Story 3 - Activation (Priority: P3)

The vendor returns an activation code. An administrator enters it on the on-screen
keypad. The application verifies it, grants a one-year term, and the till returns
to normal service.

**Why this priority**: It clears the block that Story 2 establishes, and it creates
the dated term that Story 4 acts on.

**Independent Test**: Take a request code from a blocked machine, produce the
matching activation code with the vendor tool, enter it, and confirm the till
sells again and the expiry date is one year out.

**Acceptance Scenarios**:

1. **Given** the licence surface is open, **When** activation is chosen, **Then** an administrator PIN is required before any code may be entered, and the prompt states in a full sentence what is being authorized.
2. **Given** an authorized administrator, **When** the correct activation code for this machine is entered, **Then** the application is activated, an expiry date one year ahead is recorded and displayed, and selling resumes immediately without a restart.
3. **Given** an authorized administrator, **When** an incorrect code is entered, **Then** it is refused with an explanation, nothing is granted, and the entry may be retried.
4. **Given** five consecutive incorrect codes, **When** a sixth is attempted, **Then** entry is locked for sixty seconds and the remaining time is shown.
5. **Given** an activation code issued for a different machine, **When** it is entered, **Then** it is refused.
6. **Given** an activation code that has already been used on this machine, **When** it is entered again after that term, **Then** it is refused, because a new term derives from a new request code.
7. **Given** an activated application, **When** the database is deleted and the application restarts, **Then** the activation still holds.
8. **Given** an administrator in settings, **When** the licence section is opened at any time, **Then** the current status, the expiry date, and the request code are shown and activation may be performed there.

---

### User Story 4 - Expiry and renewal (Priority: P4)

A year passes. The shop is warned well ahead of the date, and on the day the term
ends the same exchange renews it for another year.

**Why this priority**: It closes the cycle and is the only story that can be
demonstrated solely by moving a date, so it depends on activation existing but on
nothing else.

**Independent Test**: Set an activated licence's expiry inside thirty days and
confirm the warning; move it past today and confirm the block and that a renewal
code clears it.

**Acceptance Scenarios**:

1. **Given** an activated application with more than thirty days remaining, **When** the till is shown, **Then** no licence warning appears.
2. **Given** thirty or fewer days remain, **When** the till is shown, **Then** a docked notice states how many days remain and how to renew, and dismissing it changes nothing but its own visibility.
3. **Given** an expired term, **When** a sale is attempted, **Then** it is refused exactly as an exhausted trial is refused, and everything else still works.
4. **Given** an expired term, **When** the licence surface is opened, **Then** the request code shown differs from the one shown before the previous activation.
5. **Given** an expired term, **When** a renewal code is entered by an administrator, **Then** a further year is granted from that day and selling resumes.
6. **Given** an activated application, **When** the system clock is set backwards by any amount, **Then** the expiry date does not move further away and the application does not lock.
7. **Given** a renewal, **When** the licence record is inspected, **Then** every activation this machine has ever accepted is still recorded.

---

### Edge Cases

- **Trial exhausted mid-order**: the twentieth sale completes while a shift is open and items are already on the next order. The built order is not destroyed; only its commit is refused, and the lines stand exactly as they were.
- **Blocked with an open shift and cash in the drawer**: the shop must still be able to record payouts, count the drawer, and close the shift, or the day's money cannot be reconciled.
- **Database deleted while activated**: the anchor outside the database restores the activation rather than dropping the shop back into a spent trial.
- **Anchor absent but database intact**: a machine whose registry has been cleared reads its state from the database alone and is unaffected.
- **Anchor edited by hand**: a record whose signature does not verify is disregarded entirely rather than trusted, and never treated as tampering that locks the application.
- **Application copied to a second machine**: the whole data directory is copied. The machine identity differs, so the request code differs and the copied activation does not verify. The second machine falls back to a fresh trial rather than locking.
- **Machine identity unreadable**: the application still operates, falling back to the install identity alone rather than refusing to start.
- **System clock far in the future**: a date read far ahead of the high-water date advances it, which is indistinguishable from time passing and is accepted.
- **Flat clock battery reading a date years in the past**: disregarded for licence purposes, and never a reason to lock the application.
- **Activation attempted with no administrator reachable**: the request code remains readable so a cashier can still start the exchange while the administrator is away.
- **Expiry falling on a day the application is not launched**: the term is evaluated on the date observed at launch, not on a timer, so a machine switched off across its expiry blocks on its next launch.
- **Term granted for a length other than one year**: the application accepts the term carried by the code it verifies rather than assuming a year, so a longer term needs no change to the installed application.

## Requirements *(mandatory)*

### The Trial Counter (User Story 1)

- **FR-001**: The application MUST grant twenty free completed orders per machine, counted from installation.
- **FR-002**: The free-order counter MUST increment inside the same transaction that commits an order, so that a sale and its consumption of a free order succeed or fail together.
- **FR-003**: A refused, interrupted, or rolled-back sale MUST consume zero free orders.
- **FR-004**: Voiding a committed order MUST NOT return a consumed free order.
- **FR-005**: The free-order counter MUST NOT be writable from the interface, and no command taking an arbitrary key MUST be able to set it.
- **FR-006**: While the trial is running, the till MUST display the number of free orders remaining.
- **FR-007**: The remaining-orders indicator MUST carry a resting tone above five remaining and a warning tone at five or fewer.
- **FR-008**: At three remaining, the application MUST show a dismissible notice stating what will happen and carrying the request code, and MUST NOT show it again on that term.
- **FR-009**: An activated application MUST show no trial indicator and no remaining-orders count.

### The Block and the Request Code (User Story 2)

- **FR-010**: When the trial is exhausted or a term has expired, the application MUST refuse to commit a new order and MUST write nothing.
- **FR-011**: A refusal under FR-010 MUST be distinguishable by the interface from every other refusal, so the licence surface can be opened in response rather than a generic message shown.
- **FR-012**: A refusal under FR-010 MUST NOT discard, alter, or clear the order that was being built.
- **FR-013**: While blocked, the application MUST continue to permit order history, all reports, receipt reprints, payouts, shift open, shift close, backups, and every settings capability.
- **FR-014**: The licence surface MUST state that the trial has ended, display the request code, and name both the vendor's WhatsApp number and the vendor's email address.
- **FR-015**: The licence surface MUST occupy the item grid of the till while the header and navigation rail remain visible and usable, and MUST NOT be a third full-screen takeover.
- **FR-016**: The request code MUST be twelve digits, displayed in three groups of four.
- **FR-017**: The request code MUST be derived from a machine-bound identity and the current licence term, and MUST be identical on every reading until an activation succeeds.
- **FR-018**: The request code MUST NOT reveal the vendor's key, and knowledge of any number of request codes MUST NOT permit an activation code to be produced.
- **FR-019**: Any instruction to obtain an internet connection MUST be addressed to the shop's own phone and MUST NOT imply that the application connects.

### Activation (User Story 3)

- **FR-020**: An activation code MUST be twelve digits, entered in three groups of four on the on-screen keypad.
- **FR-021**: Entering an activation code MUST require an active administrator to authorize by PIN first, and the authorization prompt MUST state in a full sentence what is being authorized.
- **FR-022**: The application MUST verify an activation code by recomputing it from the request code and the vendor key, and MUST NOT store, transmit, or display a correct activation code at any time.
- **FR-023**: A verified activation code MUST grant the term the code itself carries, and the application MUST NOT assume a fixed term.
- **FR-024**: On successful activation the application MUST record the grant date and the expiry date, and selling MUST resume without a restart.
- **FR-025**: An activation code produced for a different machine MUST be refused.
- **FR-026**: An activation code produced for a term already superseded MUST be refused, so no code can be replayed to extend a licence twice.
- **FR-027**: An incorrect activation code MUST be refused with an explanation, MUST grant nothing, and MUST leave the entry retryable.
- **FR-028**: Five consecutive incorrect activation codes MUST lock further entry for sixty seconds, and the interface MUST show the remaining time.
- **FR-029**: Every accepted activation MUST be recorded permanently with its date, its term, its expiry, and the administrator who authorized it, and no such record MUST ever be altered or removed.
- **FR-030**: An administrator MUST be able to reach licence status, expiry date, request code, and activation from settings at any time, whether or not the application is blocked.

### Expiry and Renewal (User Story 4)

- **FR-031**: An activated application MUST block new sales on and after its expiry date, under the same rules as FR-010 and FR-013.
- **FR-032**: With thirty or fewer days remaining, the application MUST display a docked notice giving the number of days remaining and how to renew.
- **FR-033**: The notice under FR-032 MUST be dismissible, MUST NOT take focus, and dismissing it MUST change nothing but its own visibility.
- **FR-034**: A renewal MUST follow the same request-and-response exchange as a first activation, and MUST produce a request code different from the one that preceded it.
- **FR-035**: A granted renewal MUST run from the day it is granted.

### Cross-Cutting Requirements

- **FR-036**: No capability in this feature MUST depend on, attempt, or permit any network connection. No code, identifier, count, or date MUST leave the machine by any means the application controls.
- **FR-037**: Licence state MUST be held both in the database and in a signed record outside it, and the effective state MUST be whichever of the two is further advanced.
- **FR-038**: A record outside the database whose signature does not verify MUST be disregarded, and MUST NOT lock the application or be treated as an error the operator must resolve.
- **FR-039**: The application MUST record the latest date it has ever observed, MUST disregard a system clock reading earlier than that record when evaluating a term, and MUST NOT lock the application on account of any clock reading.
- **FR-040**: An unreadable machine identity MUST degrade to the install identity alone rather than prevent the application from starting.
- **FR-041**: Every digit this feature displays MUST be a Western digit and MUST run left to right inside the application's single isolating primitive.
- **FR-042**: Every surface this feature adds MUST use logical directional properties only, MUST carry a text label on every interactive control, and MUST hold without clipping at 1366x768 and at 1920x1080.
- **FR-043**: Every colour, size, radius, shadow, and spacing this feature uses MUST come from an existing token, and this feature MUST introduce no hardcoded visual value.
- **FR-044**: This feature MUST change no existing command signature, no existing table, and no financial calculation.

### Key Entities

- **Licence**: the single record of a machine's commercial state, holding its install identity, its current term number, how many free orders it has consumed, when it was activated, when it expires, the latest date it has observed, and its recent failed-entry history.
- **Activation record**: a permanent entry written each time a code is accepted, naming the date, the term granted, the resulting expiry, and the authorizing administrator.
- **Anchor**: a signed copy of the licence state held outside the database, existing so that removing the database alone does not return the machine to a fresh trial.
- **Request code**: the twelve-digit number a machine displays, derived from its identity and its current term, which the shop sends to the vendor.
- **Activation code**: the twelve-digit number the vendor returns, derived from the request code and a key the shop does not hold.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A fresh install completes exactly twenty sales before the twenty-first is refused, on every run.
- **SC-002**: Zero free orders are consumed by refused or interrupted sales across a hundred induced failures.
- **SC-003**: Deleting the database and restarting returns zero free orders to a spent trial.
- **SC-004**: Deleting the database and restarting preserves an activation, with the same expiry date.
- **SC-005**: An activation code produced for one machine is accepted by that machine and refused by every other, in one hundred percent of attempts.
- **SC-006**: An activation code accepted once is refused on every subsequent term.
- **SC-007**: A blocked machine completes order history, all three reports, a reprint, a payout, and a shift close with zero refusals.
- **SC-008**: An operator whose sale is refused for licence reasons still has every line of that order in front of them.
- **SC-009**: From reading the request code aloud to selling again takes under two minutes once the activation code is to hand.
- **SC-010**: Zero network connections are opened by the application during a full trial, block, activation, and renewal cycle, observed with the machine disconnected from all networks.
- **SC-011**: Setting the system clock back by one year moves the expiry date by zero days and locks the application zero times.
- **SC-012**: Five wrong activation codes produce a sixty-second lock, and the lock clears on its own.
- **SC-013**: Every screen this feature adds renders without clipping or horizontal scrolling at 1366x768 and at 1920x1080.
- **SC-014**: Zero Arabic-Indic digits and zero physical directional properties appear on any screen this feature adds.
- **SC-015**: Zero existing command signatures, table definitions, and financial calculations are changed by this feature.
- **SC-016**: Every screen this feature adds appears in the screen registry and is covered by all six cross-cutting checks.

## Assumptions

- The vendor is reachable by WhatsApp or email within the working day, so a blocked shop is not blocked overnight. No grace period is provided on that basis.
- The shop has a phone with an internet connection. The machine running the application does not.
- One machine per shop is the normal case. A second register is a second purchase and a second request code.
- Windows is the only target, so a per-user registry location is available for the anchor. A different Windows user account on the same machine is a different install, because it already has a different database.
- The vendor key is held by the vendor alone and is never transmitted, committed, or shipped in a form usable for producing codes.
- Twenty free orders and a one-year term are values the vendor may wish to revisit, but they are fixed for this feature.

## Dependencies

- Feature 002 supplies the order commit path the counter hooks into, the administrator authorization the activation reuses, the settings screen the licence section joins, and the migration runner the new tables are added through.
- Feature 003 supplies the token surface and the interruption and notice patterns every surface here is built from.

## Out of Scope

- Any online licence server, remote revocation, or install telemetry. Principle I forbids all three.
- Any email, SMS, or messaging capability inside the application.
- Multi-machine or site licences covering more than one install with one code.
- A licence transfer or deactivation flow moving a term from one machine to another.
- Any measure intended to resist reverse engineering of the installed binary, such as obfuscation or anti-debugging. The key in the binary is a documented, accepted weakness.
- Trial lengths, term lengths, or pricing configurable by the shop.
