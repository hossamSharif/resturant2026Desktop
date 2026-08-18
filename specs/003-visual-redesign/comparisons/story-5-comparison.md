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
| 6 | **The catalogue is a single column of rows, where the reference is a multi-column grid of cards.** | Built and **measured, then rejected**. The reference's cell is a *vertical* card — image, name, price stacked. This entry is a *horizontal* row carrying a name, a status, a figure and its action buttons; in a two-column track its fixed-width siblings consumed the width and squeezed the item name to **zero**, measured on the rendered page. Making the grid work means rebuilding the entry as a vertical card, which is a **rewrite** of a working component — and FR-027 says restyle, not rewrite. | **This is the largest single departure from `manage.png` in the feature.** The rejection is recorded in `EntryList.tsx` beside the code rather than dropped silently. The density the grid would have bought is taken where it was free: register padding, the card language, and the add-new tile. |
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
