# Contract — Token Surface

**Feature**: `001-design-system-till-shell`

This feature exposes no HTTP API, no CLI, and no Rust command. Its one external
interface is the **token surface**: the set of named values that every later
screen inherits (User Story 4). This document is that contract — the token
*names* and their meanings. The *values* are decided in `design-plan.md` behind
the FR-009 approval gate, and are written exactly once, in
`src/styles/theme.css` under Tailwind v4's `@theme` (FR-007).

Consumers reference these names. Nothing else. A component that hardcodes a
colour, a font size, or a spacing value breaks this contract, and
`scripts/check-tokens.mjs` fails the build when one does.

---

## Stability rules

- **Names are the contract; values are not.** Changing a value is a design
  change and requires no consumer edit — that is SC-013a's whole point.
  Renaming or removing a token is a breaking change to every later feature.
- **Category ramp keys are addressed by category name, never by index**
  (FR-002a). `--color-cat-grills`, never `--color-cat-1`. Index naming is how
  that rule gets broken six weeks after it is written.
- **Tailwind's default palette and default type scale are not part of this
  contract** and must not be used (FR-008, Constitution Principle XIII).

---

## Core palette — 4 to 6 named values (FR-001)

Structural colour only: surfaces, text, and states. Category identity is a
separate set, below, and is not counted against this budget.

| Token | Meaning |
|---|---|
| `--color-surface` | The screen ground. |
| `--color-surface-raised` | Panels and cards that sit above the ground. |
| `--color-ink` | Primary text. Must clear WCAG AA against both surfaces at body size — FR-049 asks for legibility at arm's length on a cheap panel, which is a stricter bar than the ratio alone. |
| `--color-ink-muted` | Secondary text and labels. |
| `--color-accent` | The one structural accent: the selected payment method and the focus ring. Not the selected tab — design-plan.md §6 revision 6 moved tab selection onto the category ramp, so the accent stays a single deliberate mark. |
| `--color-alert` | Underpayment and error states (FR-030). |

Six is the ceiling. A seventh structural colour is a design failure, not a
token addition.

**Contract test**: `tests/unit/contrast.test.ts` re-derives every WCAG ratio
from `theme.css` and asserts the floors — ink against both surfaces, muted ink
against both surfaces, accent as a focus ring, and the knocked-out figure on
`--color-alert`. A value change that breaks a floor fails the suite. The ratios
quoted in `design-plan.md` are outputs of that test, not assertions in prose.

## Category ramp — one value per category (FR-002a, SC-013a)

Derived from the core palette so ramp and palette read as one system. Eight
keys, matching `CategoryId` in `data-model.md` exactly:

```
--color-cat-grills
--color-cat-sandwiches
--color-cat-rice
--color-cat-stews
--color-cat-salads
--color-cat-hot-drinks
--color-cat-cold-drinks
--color-cat-desserts
```

Each key additionally has a `--color-cat-<id>-ink` companion — the text colour
guaranteed legible on that ramp value. Card fallback tiles (FR-019) set large
Arabic names directly on the ramp colour, so the pairing must be a token, not a
per-card judgement.

**Contract test**: a unit test walks the `CategoryId` union and asserts each key
resolves to a defined, distinct computed value. Adding a category without adding
a ramp value fails the suite (SC-013a). `tests/unit/contrast.test.ts`
additionally asserts every plate clears 4.5:1 against its own `-ink` companion
and against `--color-surface`.

**The ramp must stay a set of saturated fields.** Reducing it to outlines,
badges, small coloured dots, or pale tints with dark text collapses the design
into one of the AI defaults FR-044 rejects — the specific failure mode differs
by ground and both are recorded in `design-plan.md` §5. This is a rule on the
contract, not a preference of the current design.

## Type (FR-003, FR-004, FR-005)

| Token | Face | Role |
|---|---|---|
| `--font-display` | Alexandria | Card fallback names, panel title, tab labels, nav labels, wordmark. |
| `--font-body` | Readex Pro | Labels, line item names, all running text. |
| `--font-numeric` | Vazirmatn | Every digit on the screen. |

> **Face change, 2026-08-15.** `--font-display` was Reem Kufi and `--font-body`
> was IBM Plex Sans Arabic through design-plan revision 1. The token *names* are
> unchanged, so this is a value change and not a contract break — which is
> exactly what the "names are the contract" rule above exists to permit.
> `--font-numeric` is deliberately unchanged: FR-005's unambiguous-digit
> requirement is solved and re-opening it buys nothing.

Scale — semantic names, not t-shirt sizes, so a consumer asks for the role and
gets the size:

```
--text-tab            category tab label
--text-tab-count      item count under a category tab label   (added 2026-08-15)
--text-card-name      item name on a card
--text-card-price     item price on a card
--text-line           order line name
--text-line-amount    order line total
--text-footer-label   subtotal / discount / total labels
--text-footer-amount  subtotal and discount figures
--text-total          the order total
--text-received       amount received
--text-change         change due — the largest text on screen (FR-028, SC-004)
--text-key            keypad key face
--text-nav            navigation rail item label              (added 2026-08-15)
--text-brand          header wordmark                          (added 2026-08-15)
```

`--text-change` must exceed every other size token used inside the payment
area. This is asserted by a Playwright test comparing computed font sizes, not
left to the scale's ordering (SC-004).

Every element rendering digits sets `font-variant-numeric: tabular-nums`
(FR-015, SC-010). This is applied once by the shared `<Amount>` component, not
repeated at call sites.

## Spacing (FR-006)

A single scale. No value outside it appears in `src/**`.

```
--space-1 … --space-8
```

## Touch targets (FR-006, FR-031a, SC-008)

Floors, not suggestions. Constitution Principle XI: the 44px web guideline is
insufficient here.

| Token | Floor |
|---|---|
| `--size-touch-card` | ≥ 90px on a card's shorter side |
| `--size-touch-action` | ≥ 60px height for a primary action button |
| `--size-touch-key` | ≥ 60px height for a keypad key |

## Frame (FR-013, FR-014, FR-015, FR-016a)

Fixed track sizes for the screen's CSS Grid. These are what make position
stability structural rather than aspirational — the footer, payment area, and
keypad cannot move because content cannot influence their tracks (SC-003).

| Token | Meaning |
|---|---|
| `--size-header-block` | Header height. Identical at both resolutions. *(added 2026-08-15, FR-052)* |
| `--size-nav-inline` | Navigation rail width. Identical at both resolutions. *(added 2026-08-15, FR-051)* |
| `--size-rail-block` | Category band height. Identical at both resolutions (FR-016a). |
| `--size-panel-inline` | Order summary panel width. Does not change with content (FR-014). |
| `--size-panel-footer-block` | Reserved footer height. |
| `--size-payment-block` | Reserved payment area height. |
| `--size-change-window-block` | Reserved change-window height. |
| `--size-received-block` | Reserved amount-received field height. Held whether the keypad is open or closed (FR-031, FR-031b). *(added 2026-08-15)* |
| `--size-method-block` | Reserved payment-method row height. *(added 2026-08-15)* |
| `--size-keypad-float-inline` | Floating keypad width. *(added 2026-08-15)* |
| `--size-keypad-float-block` | Floating keypad height. *(added 2026-08-15)* |

> **Removed 2026-08-15**: `--size-payment-row-block`. The keypad no longer
> shares a row with the method selector, so the track it named does not exist.
> This is the one breaking change in the 2026-08-15 amendment; nothing outside
> this feature consumed it.

## Motion (FR-034, FR-047, SC-016)

```
--motion-confirm   duration for an action-confirming transition
```

One token, because one kind of motion is permitted: confirming an action, such
as a line landing in the order panel. Ambient motion and any motion on load are
defects. Every use sits inside
`@media (prefers-reduced-motion: no-preference)`, so suppression is the
default path rather than an override (FR-034, SC-011).

## Focus (FR-033, SC-011)

```
--focus-ring-color
--focus-ring-width
--focus-ring-offset
```

Applied by one global `:focus-visible` rule. Every interactive element inherits
it; none opts out.

---

## Consumer-side contract

Two module boundaries are part of this contract because later features depend on
them (Constitution Principle II):

| Module | Export | Rule |
|---|---|---|
| `src/lib/money.ts` | `formatSDG(minorUnits: number): string` | The only function permitted to produce a money display string. Whole pounds, comma separator, `ج.س` marker; never a decimal fraction (FR-012a). |
| `src/components/Amount.tsx` | `<Amount minor={…} />` | The only component permitted to render a money figure. Applies `tabular-nums` and the LTR isolation that FR-012 requires inside the RTL layout, in one place rather than as a repeated `dir` attribute. |

> `docs/planspec.md` writes this signature as `formatSDG(minorUnits: string)`
> while also fixing amounts as `number` in minor units throughout. The
> `number` parameter is used, per Constitution Principle II. Flagged rather
> than silently reconciled.
