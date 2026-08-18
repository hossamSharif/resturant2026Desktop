# Exclusion List — FR-034a

**Feature**: `003-visual-redesign`
**Declared**: 2026-08-18, at Phase 1, **before the first comparison**
**Status**: **FROZEN**

---

## What this file is

FR-034 requires every difference between a captured screen and the reference to
be written down, and forbids a story from being marked complete while any
difference is **unclassified**. This file is the complete set of differences that
are permitted to be classified as *intentional*.

FR-034a: the list is declared once, before the first comparison is made, and
**MUST NOT** be extended to admit a difference discovered during a comparison.

> **An agent that appends to this list mid-story to clear its own gate has
> defeated the mechanism.** A difference found during a comparison that appears
> to warrant a new exclusion is a signal to change the design, or to escalate to
> a human — never to edit this file. This file being frozen is the entire reason
> the empty-difference-list gate means anything.

Every comparison record under `comparisons/` cites entries here **by ID**. A
difference with no matching ID is unclassified, and unclassified is blocking.

---

## The list

### X-1 — Article XVI and FR-006 features shown in the reference

The reference is a table-service dashboard. It displays capabilities this
application deliberately does not have. Their **absence** is an intentional
difference:

| | Absent from our build, present in the reference |
|---|---|
| X-1a | Tax line in the totals block |
| X-1b | Donation line in the totals block |
| X-1c | Tip and service charge |
| X-1d | Table numbers and any floor-plan affordance |
| X-1e | Dine-in / takeaway mode switch |
| X-1f | Order status chips ("In Kitchen", "Ready") and any kitchen display |
| X-1g | Card payment method |
| X-1h | QR payment method |
| X-1i | Global search field |

**Direction matters.** X-1 licenses the reference showing something we do not. It
does **not** license us showing something the reference does not — that is a new
capability and a defect under FR-001, whatever it looks like.

### X-2 — RTL mirroring of the reference's LTR layout

The reference is laid out left-to-right. Our layout is right-to-left, and FR-019
requires the reference be **mirrored, not copied**.

| | |
|---|---|
| X-2a | Sidebar on the inline-start edge rather than the visual left |
| X-2b | Order panel on the inline-end edge rather than the visual right |
| X-2c | Any element whose horizontal position is the mirror of the reference's, its inline relationships preserved |
| X-2d | Arabic text where the reference shows Latin, and Arabic text alignment following the inline axis |
| X-2e | Numerals, amounts, times, and reference numbers running LTR inside the single permitted LTR element within otherwise RTL text (FR-018) |

X-2 covers **position and direction only**. It does not cover a difference in
spacing, radius, shadow, colour, or type weight that happens to occur on a
mirrored element. Those are ordinary differences and must be classified on their
own or fixed.

### X-3 — The image-less item card

The reference derives much of its quality from professional food photography this
client will not supply. FR-030 and Story 2 make the image-less card a first-class
designed state instead.

| | |
|---|---|
| X-3a | Category tint fill with a bundled illustration where the reference shows a photograph |
| X-3b | Item name set larger than on a card carrying a photograph |
| X-3c | The category micro-label above the item name |
| X-3d | The neutral default illustration where a category name matches no bundled asset |

X-3 covers the **treatment of the image area** and the type-size consequence of
it. It does not cover the card's radius, shadow, gutter, price treatment, or
stepper — those must match the reference or be recorded as differences.

---

## Not on this list, and deliberately so

Recorded here because these are the arguments that will be made:

- **"The reference's density looks better on the till screen."** Constitution
  XI-a: the reference's density is explicitly NOT applied to the till register.
  A density difference on a till screen is a defect, not an exclusion.
- **"This colour is close enough."** FR-008 makes token values extracted, not
  estimated. A palette difference is a token bug; fix the token.
- **"The reference has no equivalent for this screen."** Per the spec's
  assumptions, such a screen is compared against the golden screen plus the
  nearest reference region. That is a comparison target, not an exclusion.
- **"This difference is tiny."** Size is not a classification. FR-034 asks
  whether a difference is *traceable to a pre-declared exclusion*, not whether it
  is small.

---

## Amendment

This file has one legitimate amendment path: a human explicitly approves a change
before the comparison it would affect is run, and the change is recorded with its
date and its approver. No agent amends it. No amendment is made during a story.
