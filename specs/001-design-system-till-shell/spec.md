# Feature Specification: Design System & Till Screen Shell

**Feature Branch**: `001-design-system-till-shell`
**Created**: 2026-08-14
**Status**: Draft
**Input**: User description: "Establish the visual system for the point-of-sale terminal and prove it by building the till screen as a static shell with fixture data."

## Overview

This feature delivers two things and nothing more:

1. **A design token system** — the palette, type scale, spacing scale, and touch-target sizes that every later screen inherits, defined in exactly one place.
2. **The till screen shell** — one real screen built entirely from those tokens, driven by realistic fixture content, proving the system survives contact with actual restaurant data.

The till screen is presentational. Tapping an item adds a line; quantity controls change quantities; the totals and change-due figures recalculate for display. Nothing is saved, nothing is paid, nothing is printed.

Feature 02 (order lifecycle) builds on top of what this produces.

## Clarifications

### Session 2026-08-14

- Q: Which digit glyphs render for prices, quantities, totals, and change due? → A: Western Arabic numerals (`0123456789`) everywhere
- Q: How can a 4–6 value palette identify 6–8 categories at a glance? → A: Core palette stays 4–6; a separate named category ramp, derived from it, carries category identity
- Q: Where does the on-screen numeric keypad live? → A: Permanently visible in the payment area, occupying fixed space in every state
- Q: What happens when category tabs do not fit at 1366×768? → A: Single fixed-height band, all categories always visible; tabs compress to fit — no wrap, no scroll
- Q: How are money amounts formatted for display? → A: Whole pounds with a thousands separator and the short Arabic marker `ج.س` (e.g. `12,500 ج.س`); minor units never displayed

### Session 2026-08-15 — design revision 2

The owner supplied a reference screenshot of a light, teal-accented POS layout and asked for its design to be applied without changing the app's approach. Five answers were settled before `design-plan.md` revision 2 was written. Requirements amended by this session carry an *(amended 2026-08-15)* marker below.

- Q: How far should the reference's visual language be followed? → A: Light theme, instrument rules kept — a light ground, but zero radius, no shadows, flat saturated colour fields and arm's-length type all survive. The reference's rounded, soft-shadowed card vocabulary is not adopted.
- Q: The reference has no amount-received or change-due; the keypad is also absent. Where does the keypad live now? → A: It floats, anchored to the amount-received field, appearing on focus. **FR-031 and FR-031a are amended.** The received field itself keeps fixed reserved space.
- Q: Which of the reference's structural ideas are adopted? → A: All four — a top header, an inline-start nav rail, category tiles carrying item counts, and in-grid quantity steppers. **FR-051 through FR-054 are added.**
- Q: What changes about the type? → A: A new bundled Arabic display face and body face, with the scale retuned. The numeric face is kept.
- Q: The reference is built around tables and shows a tax line. Are they in scope? → A: No. Tables remain out of scope per Constitution XVI, and no tax concept enters this feature. The panel footer keeps subtotal, discount and total (FR-026) unchanged.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Build an order by browsing and tapping (Priority: P1)

A cashier stands at the terminal during service. They see the menu laid out as a grid of item cards on the inline-start side, grouped behind a row of category tabs. They tap a category to narrow the grid, then tap items to build the customer's order. Each tap puts a line into the order summary panel on the inline-end side.

**Why this priority**: This is the till. If a cashier cannot find an item and add it to an order, no other part of the screen has a reason to exist. It is also the interaction that stress-tests the token system hardest, because it renders every category colour, every item name length, and both the with-image and without-image card states at once.

**Independent Test**: Load the till screen with the fixture menu, tap through every category tab, and tap a selection of items. Verify the grid filters correctly and the summary panel accumulates the tapped lines. Delivers a demonstrable, fully navigable menu browser.

**Acceptance Scenarios**:

1. **Given** the till screen has loaded with all categories available, **When** the cashier taps a category tab, **Then** the item grid shows only the items in that category and the tapped tab is visibly the selected one.
2. **Given** a category with more items than fit on screen is selected, **When** the cashier scrolls the grid, **Then** the category tab row, the order summary panel, and the payment area all stay fixed in place.
3. **Given** an empty order, **When** the cashier taps an item card, **Then** a line for that item appears in the order summary with quantity 1 and the line total showing that item's price.
4. **Given** an order already containing an item, **When** the cashier taps that same item card again, **Then** the existing line's quantity increases rather than a duplicate line being added.
5. **Given** an item that has no image in the fixture set, **When** its card renders in the grid, **Then** the card presents a deliberate category-coloured fallback with the item name set large — legible and tappable, not a broken-image placeholder.
6. **Given** the cashier is looking at the grid without reading any labels, **When** they scan the cards, **Then** each item's category is identifiable from its visual treatment alone.

---

### User Story 2 - Adjust quantities and watch the order total settle (Priority: P2)

The customer changes their mind. The cashier adjusts quantities directly on the order summary lines — increasing, decreasing, and removing lines entirely — and reads the subtotal, discount, and total in the panel footer as they change.

**Why this priority**: Order correction is the second-most-frequent action at a till after adding items, and it is what proves the summary panel holds its shape as content changes. It depends on User Story 1 having placed lines in the panel.

**Independent Test**: Add several lines, then increase, decrease, and zero out quantities. Verify line totals and the footer figures recalculate and that no control moves position during any of it.

**Acceptance Scenarios**:

1. **Given** a line with quantity 1, **When** the cashier taps its increase control, **Then** the quantity becomes 2 and the line total, subtotal, and total all update to match.
2. **Given** a line with quantity 1, **When** the cashier taps its decrease control, **Then** the line is removed from the order.
3. **Given** an order with lines, **When** the cashier removes every line, **Then** the panel shows a deliberate empty state and the footer figures read zero — with the footer, the payment area, and every control still in exactly the positions they occupied when the order was full.
4. **Given** the order summary contains more lines than the panel's visible height, **When** the cashier scrolls the line list, **Then** the panel footer and the payment area remain pinned and fully visible.
5. **Given** an order whose total reaches five digits, **When** the footer renders, **Then** the subtotal, discount, and total figures are fully legible with no truncation, overflow, or change in the panel's width.

---

### User Story 3 - Read the payment area and the change due (Priority: P3)

The cashier is handed cash. They confirm the payment method, enter the amount received, and read back the change to hand over. The change-due figure is the thing they look at, and it is unmistakably the largest, most prominent element in the payment area.

**Why this priority**: This is the moment where a misread digit costs the owner money, so it is the sharpest test of the numeric type face. It is third because a cashier can demonstrate the till's menu and order-building value without it, and the real payment flow arrives in a later feature.

**Independent Test**: With an order on screen, enter a range of received amounts and read the resulting change due. Verify prominence, legibility at five digits, and that the method selector defaults to cash.

**Acceptance Scenarios**:

1. **Given** the till screen has just loaded, **When** the payment area renders, **Then** the payment method selector is already set to cash without the cashier choosing it.
2. **Given** an order with a total, **When** the cashier enters an amount received, **Then** the change due is displayed as received minus total, recalculating as the entry changes.
3. **Given** any state of the payment area, **When** a cashier glances at it, **Then** the change-due figure is the largest text present — larger than the total, the received amount, and every label.
4. **Given** a change-due figure of five digits, **When** it renders, **Then** it is fully visible within the panel with no truncation and no widening of the panel.
5. **Given** the amount received is less than the total, **When** the change due renders, **Then** the shortfall is presented in a way that is visually distinct from a positive change amount.
6. **Given** no physical keyboard is attached, **When** the cashier needs to enter the amount received, **Then** an on-screen numeric keypad is already present in the payment area — in the same position it occupies in every other state — and is sufficient to complete the entry with no step to summon or dismiss it.

---

### User Story 4 - Inherit the system on the next screen (Priority: P4)

A developer starts the next screen. They reach for the token system, find the palette, type scale, spacing scale, and touch-target sizes defined in one central place, and build without inventing a single new colour or size.

**Why this priority**: This is the feature's actual long-term deliverable — the till screen is the proof, not the product. It is last in priority only because it cannot be demonstrated until the till screen has exercised the tokens.

**Independent Test**: Search the till screen's implementation for hardcoded colour, font-size, and spacing values. Zero results is a pass. Confirm every token resolves from the single central definition.

**Acceptance Scenarios**:

1. **Given** the token system is defined, **When** any component in the till screen is inspected, **Then** it references named tokens and hardcodes no colour, font size, or spacing value.
2. **Given** the token definitions, **When** they are reviewed, **Then** the core palette contains 4–6 named values and a separate named category ramp carries one distinct value per category.
3. **Given** the type scale, **When** it is reviewed, **Then** it defines a display face, a body face, and a numeric face, each with full Arabic coverage, and each font is bundled with the application rather than inherited from the operating system.
4. **Given** a single category colour is changed in the token definition, **When** the till screen is re-rendered, **Then** every place that category appears reflects the change with no other edit.

---

### Edge Cases

- **Item with no image**: roughly one third of the fixture set has no image. The fallback tile is a designed first-class state, not a degradation.
- **Long item name**: a name long enough to wrap to two lines must wrap cleanly without changing card height relative to its neighbours; a name longer still must truncate with a clear visual signal rather than overflowing or pushing the grid.
- **Five-digit amounts**: totals and change-due amounts of five digits must not widen the panel or truncate — measured on the full rendered string including the thousands separator, not on the digits alone. *(Ruling D removed the `ج.س` marker from the screen; it remains on printed documents.)*
- **Negative change (underpayment)**: received less than total must read distinctly from a positive change amount.
- **Category imbalance**: one fixture category has three items and one has more than twenty. The grid must look deliberate in both cases — the three-item category must not look broken, and the twenty-plus category must scroll without disturbing anything outside the grid.
- **Empty order**: the summary panel's empty state must occupy the same footprint as a populated panel, leaving every control in place.
- **Mixed-direction text**: Arabic names and labels in a right-to-left layout with numerals, prices, times, and change amounts running left-to-right inside it.
- **Smallest supported viewport**: 1366×768 is the binding constraint. Nothing may require horizontal scrolling or clip at that size.
- **Full category count in the tab band**: eight labelled Arabic tabs must fit the single fixed-height band at 1366×768 without wrapping, scrolling, or dropping below the touch minimum. This is the tightest horizontal constraint on the screen and is resolved at design time, not at runtime.
- **Reduced motion**: a cashier with `prefers-reduced-motion` set must get the full screen with animation suppressed, not a broken one.

## Requirements *(mandatory)*

### Design Token Requirements

- **FR-001**: The system MUST define a **core palette** of 4–6 named colour values in a single central definition. The core palette carries the interface's structural colour — surfaces, text, and states. Category identity colours are counted separately, under FR-002a.
- **FR-002**: The token system MUST include a system for distinguishing item categories at a glance, such that a category is identifiable from a card's visual treatment without reading its label.
- **FR-002a**: Category identity MUST be carried by a **named category ramp** — one distinct named value per category, so 6–8 values for the 6–8 categories of FR-038. The ramp MUST be derived from the core palette so the two read as one system, MUST be defined in the same central definition alongside the core palette, and MUST be addressed by category name rather than by index or position.
- **FR-003**: The system MUST define a type scale with three distinct faces — a display face, a body face, and a numeric face.
- **FR-004**: All three faces MUST have full Arabic glyph coverage and MUST be bundled with the application, never inherited from the operating system.
- **FR-005**: The numeric face MUST be selected for unambiguous digit legibility at speed, with visually distinct forms for digits commonly confused at a glance.
- **FR-005a**: All digits MUST render as Western Arabic numerals (`0123456789`) — prices, quantities, totals, and change due alike. Arabic-Indic digit forms (`٠١٢٣٤٥٦٧٨٩`) MUST NOT be used anywhere in the interface or the fixture data.
- **FR-006**: The system MUST define a spacing scale and MUST define touch-target sizes of at least 90px on the shorter side for item cards and at least 60px height for primary action buttons.
- **FR-007**: All tokens MUST be defined once and referenced everywhere. No component may hardcode a colour, font size, or spacing value.
- **FR-008**: The framework's default palette and default type scale MUST NOT be used.
- **FR-009**: Before any component code is written, a first-pass design plan MUST be produced and agreed, covering all four of the brief's required deliverables: the palette (the 4–6 core named values with reasoning tied to the brief, plus the derived category ramp of FR-002a), the type plan (display, body, and numeric faces with full Arabic coverage), the layout (wireframe of the till screen at both 1366×768 and 1920×1080), and the named signature element. That plan MUST then be critiqued for genericness against the brief, revised, and the changes stated in writing with reasons. Only then is code written.

### Layout Requirements

- **FR-010**: The till screen MUST lay out right-to-left, with direction set at the document root.
- **FR-011**: Directional styling MUST use logical properties (inline-start / inline-end) exclusively. Physical left/right properties are a defect.
- **FR-012**: Numerals, currency amounts, and reference numbers MUST render left-to-right within the right-to-left layout, using the Western Arabic digit forms fixed by FR-005a.
- **FR-012a**: Money MUST be displayed as whole Sudanese Pounds with a comma thousands separator. **Amended 2026-08-22 by Ruling D** in `specs/003-visual-redesign/design-plan-003.md`: the short Arabic currency marker `ج.س` is required on PRINTED DOCUMENTS and MUST NOT be rendered on screen. `formatSDG` still emits it and the receipt renderers still call it directly; `<Amount>`, the only component that renders money on screen, strips it. A receipt leaves the building and has to name its currency to somebody who may be holding several; a till screen where every figure is money in one currency, read by one person who knows it, does not. Minor units MUST NOT be displayed, and no amount may render a decimal fraction. Formatting MUST happen only at the presentation boundary; the integer minor-unit value is what is held and calculated on, per Constitution Principle II.
- **FR-013**: The layout MUST hold without clipping or horizontal scrolling at 1366×768 and at 1920×1080.
- **FR-014**: The order summary panel MUST be pinned to the inline-end side at a fixed width that does not change with content.
- **FR-015**: No control may change position as the order grows, empties, or refills. Position stability is a hard requirement, not a preference.

### Till Screen Requirements

- **FR-016**: The screen MUST present a category tab row showing every category in the fixture set simultaneously, in a single band of fixed height. The band MUST NOT wrap to a second row and MUST NOT scroll — every category is one tap away at all times, at both 1366×768 and 1920×1080.
- **FR-016a** *(amended 2026-08-15)*: Accommodating the full category count within the fixed band is a design constraint on tab width and label sizing, absorbed at design time. The band's height MUST be identical at both supported resolutions and MUST NOT vary with category count. The band MUST span the full screen width rather than sitting within a content column, because a column-width band cannot hold the full category count at a readable label size once a nav rail and the order panel are subtracted.
- **FR-017**: Tapping a category tab MUST filter the item grid to that category, and the selected tab MUST be visually distinguishable from the unselected tabs.
- **FR-018**: The item grid MUST present each item as a card showing the item name, its price, and its image where one exists.
- **FR-019**: An item card with no image MUST render a designed fallback — a category-coloured tile with the item name set large — that is fully legible and tappable.
- **FR-020**: The item grid MUST scroll independently, without moving the category tab row, the order summary panel, or the payment area.
- **FR-021**: Tapping an item card MUST add that item to the order summary panel; tapping an item already in the order MUST increase that line's quantity rather than creating a second line.
- **FR-022**: Each order summary line MUST show the item name, unit price, quantity, and line total, with increase and decrease quantity controls.
- **FR-023**: Decreasing a line's quantity below 1 MUST remove that line from the order.
- **FR-024**: The order summary line list MUST scroll independently while the panel footer and payment area remain pinned and visible.
- **FR-025**: The order summary panel MUST present a deliberate empty state that occupies the same footprint as a populated panel.
- **FR-026**: The panel footer MUST display subtotal, discount, and total as three distinct figures.
- **FR-027**: The payment area MUST present a payment method selector defaulting to cash, an amount-received entry, and a change-due figure.
- **FR-028**: The change-due figure MUST be the largest and most prominent text in the payment area, larger than the total and the amount received.
- **FR-029**: Change due MUST be displayed as amount received minus total and MUST recalculate as the amount received changes.
- **FR-030**: An underpayment (received less than total) MUST be presented visually distinctly from a positive change amount.
- **FR-031** *(amended 2026-08-15)*: An on-screen numeric keypad MUST be available for the amount-received entry, and physical keyboard presence MUST NOT be assumed. The keypad MUST appear when the entry field receives focus and MUST be anchored to that field at a position that does not vary between appearances. The amount-received entry field itself MUST occupy fixed reserved space in every state, whether the keypad is open or closed.
  - *Superseded wording, recorded because the dark build satisfied it*: "An on-screen numeric keypad MUST be permanently visible in the payment area, occupying the same fixed space in every state. It MUST NOT appear on demand, overlay other content, or be dismissible."
- **FR-031a** *(amended 2026-08-15)*: The keypad's keys MUST meet the primary-action touch-target minimum of FR-006, and the keypad MUST be fully visible without scrolling at 1366×768 whenever it is open.
- **FR-031b** *(added 2026-08-15)*: Opening or closing the keypad MUST NOT displace, resize, or reflow any other element. The keypad is rendered out of the document flow, and every other control holds the identical screen position in both states.
- **FR-032**: The screen MUST be fully operable by touch alone, with no keyboard required for any action. The keypad MUST therefore be summonable by tapping the amount-received field, not only by keyboard focus.

The following four requirements were added on 2026-08-15, adopting structural ideas from the owner's reference screenshot.

- **FR-051**: The screen MUST present a persistent navigation rail pinned to the inline-start edge, spanning the content area below the header. Destinations that are out of scope for v1 MUST be rendered as visibly and programmatically disabled rather than omitted or made to appear functional. Every rail item MUST carry a text label; an icon-only rail is a defect under FR-048.
- **FR-052**: The screen MUST present a header spanning the full width above the category band, carrying a wordmark, a search field, and a user identity block. The search field MUST perform a real filter over the item set by item name, across all categories, and MUST present a designed empty state when nothing matches. Decorative or non-functional header controls are a defect.
- **FR-053**: Each item card MUST carry quantity controls that adjust that item's quantity in the order directly from the grid. Tapping the card body MUST still add the item per FR-021, and operating a card's quantity control MUST NOT also trigger the card's add behaviour.
- **FR-054**: Each category tab MUST display the count of items in that category alongside its name, as a second identity cue that does not depend on colour.

### Quality Floor Requirements

- **FR-033**: Keyboard focus MUST be visible on every interactive element.
- **FR-034**: The `prefers-reduced-motion` preference MUST be respected, suppressing animation without degrading the screen.
- **FR-035**: There MUST be no layout shift as fixture data renders.
- **FR-036**: Screenshots of the till screen MUST be captured at both 1366×768 and 1920×1080 and critiqued in writing against the design brief before this feature is marked complete.

### Fixture Data Requirements

- **FR-037**: The fixture set MUST use realistic restaurant content — genuine Arabic item names and plausible Sudanese Pound prices. Placeholder or lorem-ipsum text is a defect, because layout bugs in Arabic surface only with real Arabic.
- **FR-038**: The fixture set MUST contain six to eight categories with deliberately uneven item counts, including one category with exactly three items and one with more than twenty.
- **FR-039**: Approximately one third of fixture items MUST have no image.
- **FR-040**: The fixture set MUST include at least one item name long enough to wrap to two lines and at least one long enough to require truncation.
- **FR-041**: The fixture set MUST be capable of producing a five-digit order total and a five-digit change-due amount.
- **FR-042**: The fixture set MUST contain enough items that the grid scrolls.

### Design Brief Conformance Requirements

These derive directly from `design-brief.md` and are binding on equal terms with the rest.

- **FR-043**: The interface MUST read as an instrument, not as a dashboard or web page. Stock SaaS vocabulary — soft-shadowed card grids, muted greys, a lone accent colour on primary buttons — is a defect, as is density borrowed from desktop web.
- **FR-044**: The palette MUST NOT be any of the three AI-default looks the brief names: cream-and-terracotta, black-with-acid-accent, or hairline broadsheet.
- **FR-045**: A single signature element MUST be identified and MUST live in either the item grid or the payment area. Signature treatment MUST NOT be scattered across the screen.
- **FR-046**: The payment area MUST read as a different register from the rest of the screen — quieter, larger, unmistakable.
- **FR-047**: Motion is permitted only where it confirms an action, such as an item landing in the order panel. Ambient motion and any motion on load are defects.
- **FR-048**: No control may rely on an icon alone. Every interactive element MUST carry a text label, because nothing may require prior knowledge of the software. **Amended 2026-08-21 by Ruling A** in `specs/003-visual-redesign/design-plan-003.md`: arithmetic (`+`/`−`), directional (scroll) and single-order-line destructive controls are exempt from the visible-label requirement, provided each carries an `aria-label` and sits inside a region named in words. Arithmetic is not prior knowledge of this software.
- **FR-049**: All text MUST remain legible at arm's length, viewed at an angle, under fluorescent light, on a low-contrast panel.
- **FR-050**: Copy MUST be Arabic, plain, and active, naming things as restaurant staff name them rather than as the data model does. A control states what happens when it is pressed, and any resulting confirmation uses the same word.

### Key Entities

These are fixture shapes for this feature only. No database, no persistence — the real schema arrives with the order lifecycle feature.

- **Category**: a named grouping of menu items carrying a visual identity that makes its items recognisable at a glance in the grid.
- **Item**: a sellable menu entry with an Arabic display name, a price in Sudanese Pounds, a parent category, and optionally an image.
- **Order Line**: an item currently in the order under construction, with a quantity and a resulting line total.
- **Order Summary**: the current collection of order lines with its derived subtotal, discount, and total.
- **Payment Entry**: the selected payment method, the amount received, and the derived change due.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A cashier can locate any item in the fixture menu and add it to an order in under 5 seconds, using touch only.
- **SC-002**: Zero hardcoded colour, font size, or spacing values exist across the till screen implementation — every one resolves from the central token definition.
- **SC-003**: Every control on the screen occupies the identical screen position whether the order is empty, holds one line, or holds more lines than fit in the panel.
- **SC-004**: The change-due figure is measurably the largest text in the payment area in every state.
- **SC-005**: The full screen renders without clipping or horizontal scrolling at 1366×768 and at 1920×1080.
- **SC-005a**: Every category tab is visible and tappable in the single fixed-height band at both resolutions, with no wrapping and no horizontal scrolling of the band.
- **SC-006**: 100% of Arabic text renders correctly shaped and joined, with all numerals, prices, and change amounts running left-to-right inside the right-to-left layout and rendered in Western Arabic digit forms. Zero Arabic-Indic digit glyphs appear anywhere on screen.
- **SC-007**: Every item card is legible and tappable with no image present — verified against the roughly one third of fixture items that have none.
- **SC-008**: Item cards meet the 90px minimum on the shorter side and primary action buttons meet the 60px minimum height.
- **SC-009**: The grid remains visually deliberate in both the three-item category and the twenty-plus-item category, with no empty-looking or broken layout in either.
- **SC-010**: Five-digit totals and five-digit change-due amounts display in full — separator included — without truncation and without changing the panel width. *(Amended 2026-08-22 by Ruling D: the `ج.س` marker is no longer rendered on screen, so it is no longer part of the measured string.)*
- **SC-011**: Every interactive element shows visible keyboard focus, and the screen is fully functional with animation suppressed under `prefers-reduced-motion`.
- **SC-012**: A written critique of the captured screenshots against the design brief exists and is recorded before the feature is marked complete.
- **SC-013**: An agreed first-pass design plan exists covering all four brief deliverables — palette, type, layout wireframes at both resolutions, and the named signature element — together with its written genericness critique and the stated revisions.
- **SC-013a**: Every category in the fixture set resolves to a distinct named value in the category ramp, and no two categories share one. Changing a single ramp value updates every appearance of that category with no other edit.
- **SC-014**: Exactly one signature element is identifiable, and it sits in either the item grid or the payment area.
- **SC-015**: Every interactive control carries a text label; zero controls are icon-only.
- **SC-016**: No motion occurs on load or ambiently. Every animation present is traceable to confirming a specific user action.

Added 2026-08-15 with FR-051 through FR-054 and the FR-031 amendment.

- **SC-017**: Opening and closing the keypad leaves every other element on the screen at an identical bounding box, measured rather than observed.
- **SC-018**: The keypad is reachable and fully visible by touch alone at 1366×768, summoned by tapping the amount-received field.
- **SC-019**: Every navigation rail destination that is out of scope for v1 is programmatically disabled, and no disabled destination can be activated by touch or keyboard.
- **SC-020**: Searching by item name filters the grid across all categories, and a search matching nothing renders a designed empty state rather than a blank grid.

## Assumptions

- **Discount is display-only.** The panel footer shows a discount line driven by a fixture value. No discount entry, calculation, or authorization logic is in scope — that belongs to a later feature governed by Constitution Principle VIII.
- **Payment methods are cash and bank**, per Constitution Principle V, with cash preselected. The selector changes the selection and nothing else; no payment is processed or recorded.
- **Amount received is enterable**, because change due cannot be demonstrated otherwise. Entry is via an on-screen numeric keypad that appears when the entry field is focused (FR-031 as amended 2026-08-15), per Constitution Principle XI. Principle XI requires that a keypad *be available* for every numeric input; it does not require that one be permanently displayed, so the amendment stays inside the constitution.
- **Navigation destinations beyond the till do not exist in v1.** The rail required by FR-051 renders them disabled rather than omitting them, because a rail with one item communicates less than a rail that shows where the product is going. Shifts, reports and settings arrive in later features; tables and customers never do, per Constitution Principle XVI.
- **Money is handled as integer minor units** throughout, formatted to a display string only at the point of rendering per FR-012a and Constitution Principle II — even in fixture data, so the presentation boundary is established correctly from the start.
- **Piastres are not used at restaurant prices**, which is why FR-012a displays whole pounds only. Amounts are still held in minor units, so a future feature can surface them without changing the data layer.
- **Fixture images are bundled assets.** No upload, no resizing pipeline, no image management. Constitution Principle XII's storage rules apply from the feature that introduces item management, not here.
- **Category visual identity is carried by the named category ramp** (FR-002a), not by per-category imagery, so it survives the image-less state that FR-019 requires.
- **The order summary panel is not persisted.** Reloading the screen returns an empty order. Persistence arrives with the order lifecycle feature.
- **Verification runs against the development server with native calls mocked**, per Constitution Principle XIV, since there is no native layer to exercise in this feature.

## Dependencies

- **`design-brief.md` in the repository root** is the binding design brief per Constitution Principle XIII. It is present and its constraints are carried into FR-009 and FR-043 through FR-050. A copy also exists at `docs/design-preif.md`; the repository-root file is the authoritative one.
- **Constitution v1.0.0** governs this feature. Principles I (stack), X (Arabic and RTL), XI (touch-first), XII (images), XIII (design quality), and XIV (testing) all bind directly.
- **Bundled Arabic-capable fonts** for all three type faces must be obtainable under a licence permitting redistribution inside the application.

## Out of Scope

Explicitly excluded from this feature. Anything below appearing in the plan is a defect:

- Database, persistence, and migrations
- Authentication, PIN entry, users, and roles
- Shifts, opening floats, and reconciliation
- Discount entry, calculation, and admin authorization
- Payment processing and recording
- Receipt rendering, preview, and printing
- Reports
- Settings, item management, and category management
- Image upload, resizing, and storage
- Any screen other than the till
