# Data Model — Design System & Till Screen Shell

**Feature**: `001-design-system-till-shell`

These are **fixture and in-memory shapes only**. There is no database, no
schema, no migration, and no persistence in this feature — those arrive with
the order lifecycle feature and are governed by Constitution Principles III, IV,
and XV. Nothing here is a table definition, and none of these names should be
read as one.

Two of these five entities are fixture data (`Category`, `Item`, in
`src/fixtures/menu.ts`). Three are derived runtime state held by a single
`useReducer` and discarded on reload (`OrderLine`, `OrderSummary`,
`PaymentEntry`).

---

## Money representation

Every monetary field below is `number`, in **integer minor units** — piastres.
`1500` means 15.00 SDG. This holds in the fixture data too, so the presentation
boundary is correct from the first commit (Constitution Principle II, FR-012a,
and the spec's Assumptions).

No component formats an amount. `formatSDG` in `src/lib/money.ts` is the only
function permitted to turn a number into a display string, and the `<Amount>`
component is the only thing permitted to render one.

---

## Category

Fixture data. Source of the category ramp keys.

| Field | Type | Rules |
|---|---|---|
| `id` | `CategoryId` | Literal union of the category slugs — not `string`. Indexing the ramp by a free `string` is what FR-002a's "addressed by name, not index" rule exists to prevent. |
| `name` | `string` | Arabic display name, as restaurant staff say it (FR-037, FR-050). This is the tab label; there is no second shortened label — R2 in `research.md` bought the width to avoid one. |
| `order` | `number` | Display order in the tab rail. |

```ts
export type CategoryId =
  | 'grills' | 'sandwiches' | 'rice' | 'stews'
  | 'salads' | 'hot-drinks' | 'cold-drinks' | 'desserts';
```

**Constraints (asserted by unit test, not by convention):**

- 6–8 categories (FR-038). Eight in the fixture set, because eight is the
  binding case for SC-005a and an untested binding case is an untested
  requirement.
- Every `CategoryId` resolves to a distinct `--color-cat-<id>` token, and no two
  share one (SC-013a). The test walks `CategoryId` and asserts a computed value
  per key, so adding a category without adding a ramp value fails.
- The colour lives in the token layer keyed by `id`. It is **not** a field on
  this object. A `color: '#...'` field here would be a second source of truth
  and a direct FR-007 violation.

## Item

Fixture data.

| Field | Type | Rules |
|---|---|---|
| `id` | `string` | Stable slug. |
| `name` | `string` | Arabic, real menu content. Placeholder text is a defect (FR-037). |
| `categoryId` | `CategoryId` | Parent category. |
| `priceMinor` | `number` | Integer minor units, > 0. |
| `image` | `string \| undefined` | Bundled asset path. `undefined` for ~⅓ of the set (FR-039); the absent case is a designed state (FR-019), not a missing value to be patched. |

**Fixture set constraints (asserted by unit test):**

- One category has exactly three items; one has more than twenty (FR-038).
- ~⅓ of items have no `image` (FR-039).
- At least one `name` wraps to two lines in a card and at least one requires
  truncation (FR-040). The test asserts length thresholds; the Playwright suite
  asserts the rendered behaviour.
- Prices can produce a five-digit total and a five-digit change due (FR-041).
- Total item count overflows the grid at 1920×1080 (FR-042).
- No Arabic-Indic digit codepoint (`٠`–`٩`) appears in any string
  field (FR-005a, SC-006).

## OrderLine

Runtime state. One per distinct item in the order.

| Field | Type | Rules |
|---|---|---|
| `itemId` | `string` | Identity of the line. Tapping an item already present increments this line rather than creating a second (FR-021). |
| `name` | `string` | Copied from the item at add time. |
| `unitPriceMinor` | `number` | Copied at add time. |
| `categoryId` | `CategoryId` | Carried so the line can show category identity. |
| `qty` | `number` | Integer ≥ 1. |

- `lineTotalMinor` is **derived**, `unitPriceMinor × qty`. It is not stored on
  the line; a stored copy is a value that can disagree with its inputs.
- Copying name and price at add time mirrors Constitution Principle IV's
  snapshot rule. It has no effect in this feature — nothing is persisted and
  prices do not change mid-session — and it is done so the shape the lifecycle
  feature needs is already the shape it inherits.
- `qty` reaching 0 removes the line (FR-023). The reducer removes it; it never
  holds a zero-quantity line.

## OrderSummary

Runtime state. The whole of the reducer's state, plus derived figures.

| Field | Type | Rules |
|---|---|---|
| `lines` | `OrderLine[]` | Insertion-ordered. Order is stable across quantity edits — a line must not jump when its quantity changes (FR-015). |
| `discountMinor` | `number` | **Display-only fixture value.** No entry, no calculation, no authorization — that is Constitution Principle VIII's territory and a later feature's (spec Assumptions). |

Derived, computed in a selector, never stored:

- `subtotalMinor` = Σ `lineTotalMinor`
- `appliedDiscountMinor` = `min(discountMinor, subtotalMinor)` — the part of the
  discount the order can absorb
- `totalMinor` = `subtotalMinor − appliedDiscountMinor`, so never negative

`appliedDiscountMinor` was added after end-to-end testing. Flooring the total at
0 while the footer displayed the full `discountMinor` let the three figures
contradict each other: an empty order read `0 − 200 = 0`. The footer renders the
applied figure, so subtotal − discount = total holds in every state.

**Reducer actions** (`src/lib/orderReducer.ts`, unit-tested before
implementation per Constitution Principle XIV):

| Action | Effect |
|---|---|
| `ADD_ITEM` | Appends a line at qty 1, or increments the existing line for that `itemId`. |
| `INCREMENT` | `qty + 1`. |
| `DECREMENT` | `qty − 1`; removes the line at 0. |

> `REMOVE` was specified and implemented here but no component ever dispatched
> it — FR-022 asks only for increase and decrease controls, and FR-023 makes
> decrementing past 1 the way a line leaves the order. It was removed after
> end-to-end testing: an action reachable only from its own unit test reports
> coverage it does not have. A later feature that needs an outright delete
> should reintroduce it with the control that calls it.

Empty `lines` is a valid, designed state (FR-025), not an error and not a
loading state. It renders in the same footprint as a populated panel.

## PaymentEntry

Runtime state, in the same reducer.

| Field | Type | Rules |
|---|---|---|
| `method` | `'cash' \| 'bank'` | Initial value `'cash'` (FR-027, Constitution Principle V). Selecting changes the selection and nothing else — no payment is processed or recorded. |
| `receivedMinor` | `number` | Built by the always-visible keypad (FR-031). Starts at 0. |

Derived:

- `changeDueMinor` = `receivedMinor − totalMinor`. May be negative.
- A negative value is an underpayment and renders in a visually distinct
  treatment (FR-030), not as a formatting variant of a positive one. The sign is
  carried into the presentation layer, not stripped by `formatSDG`.

**Keypad entry semantics** — fixed here so the reducer test can assert them:
digits append as minor-unit-free whole pounds (the keypad enters pounds; the
reducer multiplies to minor units on commit), `00` appends two zeros,
`⌫` removes the last digit, and entry is capped at six digits so a keypad
mash cannot produce a figure that breaks the panel width SC-010 protects.

> **Amended after end-to-end testing.** This cap was originally five digits.
> Five was wrong on its own terms: the cap must never sit below a reachable
> order total, or the cashier cannot tender what is owed and the till dead-ends
> in a permanent underpayment with no clear-order control to escape it. The
> priciest fixture item is 9,500 SDG, so eleven taps reached a 113,800 SDG total
> against a 99,999 SDG ceiling. One of every item on the menu is 165,400 SDG.
>
> Six digits was then measured against the constraint that motivated the
> original five, rather than assumed: at 1366×768 the string `-113,800 ج.س`
> occupies 312px of the change window's 456px and the panel holds its 520px, so
> SC-010's protection is intact. `tests/e2e/large-order-limits.spec.ts` holds
> both halves — that any reachable total is payable, and that six-digit figures
> neither clip nor widen the panel.

---

## Amendment — 2026-08-15, design-plan revision 2

**Nothing in this document changes.** That is worth stating explicitly, because
revision 2 reshapes every component on the screen and it would be easy to assume
the shapes moved with them. They did not: `OrderLine`, `OrderSummary`,
`PaymentEntry`, the reducer actions, the derived figures and the keypad entry
semantics are all untouched. `orderReducer.ts`, `money.ts` and the fixtures are
not edited by revision 2. **That is what "apply the design without changing the
approach of the app" means in practice.**

Two pieces of new state are introduced by FR-051 through FR-054, and both are
deliberately *outside* the order model:

- **The search term** (FR-052) is view state, held beside the selected category
  in the screen component, never in the reducer. Which items are visible is not
  part of the order, and must not survive into it — the same reasoning that
  already keeps the selected category out.
- **Keypad open/closed** (FR-031 as amended) is view state local to the received
  field. It is not an order fact, and it is not persisted across anything.

One derived value is added and, per the rule this document already applies to
`lineTotalMinor`, it is **derived and never stored**:

- **Category item count** (FR-054) is `items.filter(i => i.categoryId === id).length`
  over the fixture set. Adding a `count` field to the `Category` shape would be
  a second source of truth and would drift the moment an item is added — the
  same defect a `color` field would be.

Two things the reference screenshot models and this feature still does not:
**tables** (Constitution XVI, confirmed with the owner) and **tax**. Neither
appears in any shape, derived figure or token. The panel footer keeps subtotal,
discount and total (FR-026).

---

## Explicitly not modelled here

No `orders`, `order_items`, `payments`, `shifts`, `users`, or `settings`
shapes. No IDs that imply persistence, no timestamps, no actor fields. Their
appearance in this feature would be a scope defect against the spec's
Out of Scope list.

No `Table`, `Cover`, `TaxRate`, or `TaxLine` shapes, and no `count` field on
`Category`. See the 2026-08-15 amendment above.
