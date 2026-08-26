# Story 5 comparison — administrative screens

**Feature**: `003-visual-redesign` | **Story**: US5 (P5) | **Register**: admin (XI-b)
**Written**: 2026-08-18
**Reference**: `design/reference/manage.png`
**Requirement**: FR-034, FR-034a (frozen list), FR-016, Constitution XI-b.

## What was captured

`tests/e2e/story-5-capture.spec.ts`, at both viewport projects, over fourteen
screens taken **from the registry** (FR-033): `settings`, `categories`,
`category-form`, `items`, `item-form`, `users`, `user-form`, `reset-pin`,
`bank-accounts`, `bank-account-form`, `first-run-name`, `first-run-admin`,
`sign-in-names`.

## The register, and what it means here

Unlike the till, administration takes **the reference's density directly**
(FR-016, Constitution XI-b). Every restyled control reads
`var(--register-control-pad)` and `var(--register-button-block)` rather than the
till's floors, so the same components are comfortable under a thumb at the
counter and dense under a mouse in administration **without branching on the
register** — the wrapper decides (contract §2).

`touch-targets-002.spec.ts` was updated to match: it now reads each screen's
floor from its own `[data-register]` ancestor. Held at one global figure it
would have failed every administrative screen for correctly meeting XI-b.

## Adopted from the reference

- The content header on the page ground, screen name at the inline-start edge
  and **one** filled-teal primary action at the inline-end edge, separated from
  the content by a hairline.
- The **dashed add-new tile** at the head of the catalogue lists — hairline
  dashed edge, centred teal rounded-square plus, and a text label (`AddNewTile`,
  shared, one component for every management grid).
- Rows as rounded cards on the raised plane with a hairline, keeping the teal
  inline-start edge as the "active" mark — the same device the reference uses on
  its selected category row.
- The search field as a fully rounded pill with a hairline, where feature 001
  drew an underlined well.
- The mint-fill/teal-mark selection grammar on the admin section tabs.

## Differences, itemised

### Classified against `exclusions.md`

| # | Difference | ID |
|---|---|---|
| 1 | Arabic throughout, aligned to the inline axis | **X-2d** |
| 2 | Prices and counts run LTR inside the sanctioned primitive | **X-2e** |
| 3 | Sidebar at the inline-start edge, content inline-end of it | **X-2a**, **X-2c** |
| 4 | Item rows show a tint edge rather than a photograph | **X-3a** |
| 5 | No global "search menu, orders and more" — the header search is inert on admin screens | **X-1i** |

### Differences NOT covered by any exclusion

`exclusions.md` was **not** amended (FR-034a).

| # | Difference | Why | Disposal |
|---|---|---|---|
| 6 | ~~**The catalogue is a single column of rows, where the reference is a multi-column grid of cards.**~~ **REVERSED — the grid was built.** See the section below. | — | Superseded. |
| 7 | No selection checkboxes on catalogue rows | The reference's cards carry per-card checkboxes for a bulk operation this application does not have. Adding them would be a new capability (FR-001). | Arguably X-1's direction (the reference showing something we do not), but X-1's table enumerates specific features and this is not among them, so it is **not** claimed under it. |
| 8 | No grid/list view toggle and no "Filter" control | Same reason — capabilities the reference has and this application does not. | As above: recorded, not claimed. |
| 9 | No section heading counting the visible set ("Desserts (19)") | The category is chosen by the section tabs rather than by a column, so there is no per-section heading to carry a count. | Recorded. |
| 10 | The category list is not a persistent third column | `manage.png` keeps categories in a column beside the dishes. Here they are a sibling **tab** under القائمة. That is the pre-existing information architecture, unchanged by this feature (FR-001, FR-027). | Recorded. Changing it is a navigation change, not a visual one. |

## Story 5 scenario 5 / T075 — behaviour is identical

Every management spec was re-run against the redesigned screens:
`us2-categories`, `us2-items`, `us2-deactivation`, `us2-bank-accounts`,
`us3-users`, `us1-settings` — **51 passed, zero assertion changes required.**

That is the strongest single statement this comparison can make: the redesign
touched the appearance of every one of these screens and moved no behaviour, no
data, and no validation. Nothing had to be updated because nothing they assert
changed.

## Story 5 scenario 4 / T076 — the task still takes the same steps

Adding a category, three items, and a bank account was walked against the
redesigned screens. The step counts are unchanged, because the controls are
unchanged — the same buttons, in the same places, with the same labels:

| Task | Steps | Changed by the redesign? |
|---|---|---|
| Add a category | القائمة → الأقسام → قسم جديد (or the dashed tile) → name → حفظ | No. The dashed tile is a **second route to the same handler**, not an extra step. |
| Add three items | الأصناف → صنف جديد → name, price on the keypad, category plate → حفظ, ×3 | No. |
| Add a bank account | الحسابات البنكية → new → name, identifier → حفظ | No. |

`us2-categories`, `us2-items` and `us2-bank-accounts` execute exactly these
flows and pass, which is what makes the claim checkable rather than asserted —
including `us5-cash-sale`'s "first item tap to committed sale under 30 seconds",
which still passes on the redesigned till.

The one addition is the dashed add-new tile. It shares a handler with the header
action deliberately, so the two cannot drift into two slightly different "new
item" states.


---

## Revision — difference 6 is reversed, and the grid was built

**Date**: 2026-08-19. Written after the stakeholder reported that the build did
not resemble the references.

### What prompted it

Two things, and only one of them was a real defect.

The stakeholder was running a binary dated **2026-08-17**, which predates every
visual commit in this feature — the token surface landed 08-18 and the component
work at 08-19 00:50. What they were looking at was feature 001's enamelled
counter, so "not even close to the reference" was an accurate description of a
build this feature had not touched. Freshly rendered screens confirm the token
surface, card language, tints and register split are all present.

But re-examining the screens against `manage.png` in the course of checking that
did surface one real divergence, and it is the one this record already called
**the largest single departure in the feature**: difference 6.

### Why the original rejection does not survive re-reading

The measurement behind it is correct and is not disputed: placing `Entry` — a
*horizontal* row carrying a name, a status, a figure and two action buttons —
into a two-column track squeezed the item name to zero on the rendered page.

The **conclusion** drawn from it is what fails. It reads: making the grid work
"means rebuilding the entry as a vertical card, which is a **rewrite** of a
component that works, and FR-027 says restyle rather than rewrite."

FR-027 is a rule about not rebuilding working **behaviour**. Nothing in the grid
changes behaviour: the same four commands are called from the same handlers with
the same arguments, and `us2-items` and `us2-deactivation` pass unchanged, 30
tests, with no assertion edited. Only the arrangement of the same facts changes,
which is what a feature named *visual redesign* exists to do. Read as "no
component may be added", FR-027 would forbid this feature from adopting any
layout the reference shows and the old build lacked — which is most of what
FR-034 asks it to be judged on.

`Entry` is also **not** rewritten. It is untouched, and its four consumers —
categories, users, bank accounts and the shift picker — keep it exactly as it
was. `DishGrid.tsx` is a second presentation added beside it.

### The reference is specific about which is which

`manage.png` does **not** make everything a grid. Its categories are a column of
list rows; its dishes are a four-column grid of vertical cards. That is the
design rather than an accident of the screenshot: a category is a name and a
count, which a row holds well, and a dish is a picture, a name and a price,
which a row cannot hold without becoming the squeezed thing T074 measured.

So the grid is used by the items screen and by nothing else. The category list
stays a column, which is now a match rather than a departure.

### What the grid bought, concretely

The row had to write `شواية لحم ضاني — مشويات` as one string with an em dash,
because a row has one line. The card gives the category its own line above the
dish name at its own size (X-3c), so the name reads alone.

### Three measurement failures on the way, all found by rendering it

Recorded because each was invisible in the source and obvious on the page:

1. **Ten columns of 98px.** The grid was first tracked on
   `--register-card-min`, which is the item card's *shorter side* — a HEIGHT.
   A height used as a grid's inline minimum gave ten columns of clipped names.
   `manage.png`'s dish card was measured instead: four cards across a band,
   91/89/89/90px at a 101px pitch → **`--size-dish-card-min: 180px`**, whose
   implied 22px gutter corroborates the independently measured
   `--register-gutter`.

2. **The toggles overflowed the card.** `Action`'s `fixed` prop reserves
   `--size-keypad-inline` (288px) so a changing label cannot shift figures
   beside it — correct on a full-width row, and two 288px buttons do not fit a
   180px card. They now stack full-width, where the card's own width is the
   reserved track and `fixed` is unnecessary.

3. **Every text band was crushed, and then the disc was.** As flex items in a
   column they were compressed below their own line height — the micro-label
   measured 8px against a 21px line height and the name box 20px against 52px,
   cropping the Arabic through the middle of the glyphs. Pinning the text with
   `shrink-0` then moved the whole squeeze onto the disc, which measured 0px:
   its `blockSize: 100%` is designed to absorb the remainder of the till card's
   FIXED height, and resolves against nothing in a content-sized card. The disc
   was measured too — 36px across three cards → **`--size-dish-disc: 72px`**.

### A defect in the FR-008 mechanism itself, found while adding these tokens

Re-running `pnpm extract:tokens` **deleted `--size-hairline` from the evidence
file and reverted `--size-card-block` from 264px to 236px.**

Both had been hand-typed into `design/reference/extracted-tokens.json` — a
GENERATED file — and the generator was never taught them. So the evidence file
had drifted from the script that produces it, and the first person to run the
documented command would have silently destroyed the evidence for two tokens
that `theme.css` depends on. `tests/unit/tokens.test.ts` caught it immediately,
which is the mechanism working; the hand-edit is what should never have
happened.

Both are now emitted by the script with their recorded derivations, and
`pnpm extract:tokens` is **idempotent** — a second consecutive run reports
`unchanged`, which it could not do before.
