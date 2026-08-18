# Story 4 comparison — service modals

**Feature**: `003-visual-redesign` | **Story**: US4 (P4) | **Register**: till (XI-a)
**Written**: 2026-08-18
**Gate**: none. Story 4 inherits the token surface, the item card and the golden
screen approved at gate 2 (FR-036a), and is bound only by FR-034.

## Comparison target

`oreder.png` shows **no interruption**, so these screens have no reference
region of their own. Per the spec's assumptions they are compared against **the
golden screen plus the nearest reference region** — the reference's payment
summary and payment-method block for the payment surfaces, and its card language
for the rest.

That is a comparison target, not an exclusion. "The reference has no equivalent
for this screen" is on the list of arguments `exclusions.md` explicitly refuses.

## What was captured

`tests/e2e/story-4-capture.spec.ts`, at both viewport projects, over thirteen
screens taken **from the registry** rather than from a list in the spec file:
`cash-payment`, `bank-payment`, `commit-refused`, `void-order`, `discount`,
`admin-auth`, `shift-open`, `shift-close-count`, `shift-close-handover`,
`shift-actions`, `payout`, `sign-in-pin`, `settings-keypad`.

Story 4's claim is that *every* service surface shares one treatment, so the
capture set is derived from the one enumeration of screens (FR-033) — a set
listed by hand here would be a second list, and the surface it missed would be
the one that had drifted.

---

## The one treatment

Every interruption now carries the identical surface:

| | |
|---|---|
| Plane | `--color-surface-raised` |
| Radius | `--radius-card` |
| Edge | `--size-hairline` in `--color-hairline` |
| Elevation | `--shadow-soft-lg` |
| Fields | `--radius-control` + hairline on the ground |
| Primary action | `--color-accent` filled, carrying `--color-surface` |

Applied across `AdminAuthPrompt`, `VoidPrompt`, `BankPaymentEntry`,
`ShiftOpenScreen`, `ShiftCloseScreen`, `PayoutScreen`, `PaymentArea`,
`ReceivedField`, `MoneyEntry`, `Keypad`, `FloatingKeypad`, and both banners.

## Differences, itemised

### Classified against `exclusions.md`

| # | Difference | ID |
|---|---|---|
| 1 | Arabic throughout, aligned to the inline axis | **X-2d** |
| 2 | Every amount and every keypad face runs LTR inside the sanctioned primitive | **X-2e** |
| 3 | Interruption surfaces sit on the inline-start side of the frame, mirroring the reference's layout | **X-2c** |
| 4 | No card or QR payment surface exists to restyle | **X-1g**, **X-1h** |

### Differences NOT covered by any exclusion

`exclusions.md` was **not** amended (FR-034a).

| # | Difference | Why | Disposal |
|---|---|---|---|
| 5 | **No primitive library was introduced.** FR-028 permits dialog, select, tabs, popover and toast *only for behaviour that does not currently exist* — and all five already exist here. | Every interruption is an **in-track region**, not a floating dialog: the header, nav rail and order panel stay put at full contrast, with no scrim, because the order being voided is the thing being decided about. A dialog primitive would have reversed that deliberately, changed behaviour (FR-001), and imported a default theme to suppress forever (FR-029). | Decision recorded in `design-plan-003.md` §2.1. Every surface was **restyled in place** (FR-027). |
| 6 | The interruption surfaces carry `--shadow-soft-lg` without floating | The larger shadow separates a surface from the plane behind it. It is the same shadow at a larger size, never a second elevation level. | Asserted, not asserted-by-comment — see below. |
| 7 | The `FloatingKeypad`'s heavy ink rim was replaced by a hairline plus `--shadow-soft-lg` | The old rim's stated justification was that a shadow and a hairline were *both banned by feature 001 §0*. Feature 003 retires both prohibitions, so the constraint that produced the rim no longer exists. | The FR-049 concern is still met: the hairline defines the edge on a cheap panel at an angle; the shadow only separates. |
| 8 | The underpaid change window keeps `--color-alert` at full strength | A short drawer must not be missable. | Deliberate. |
| 9 | The commit action and the confirming keypad key moved from the near-black ink plate to the teal | The old comment argued teal should stay the mark of the selected method "and nothing else" — a rule for a palette in which teal appeared twice. The redesign spends the accent on every primary action, so the action that completes a sale cannot be the exception. | Reversal recorded in the code at both sites. |
| 10 | `AdminAuthPrompt`'s administrator tiles moved from the ink plate to the quiet treatment | They are a chooser, not a confirmation. Under the ink plate they were as loud as the button that commits a sale. | Deliberate. |

## Story 4 scenario 4 — one shadow, asserted

`tests/e2e/focus-and-motion.spec.ts` now walks **every element on the rendered
page**, with the floating keypad up, and fails if any painted `box-shadow` is
neither `--shadow-soft` nor `--shadow-soft-lg`. It reads the rendered page
rather than the stylesheet, because a third value added in a hurry is added
inline, where a stylesheet check would not see it.

It also asserts the two are one shadow at two **sizes**: the larger one's alpha
may not exceed the smaller one's by more than 0.03. A second elevation level is
introduced by raising the alpha, not the blur, and that is the specific mistake
the design plan predicts — *"the most likely way to introduce one is a modal
that needs to feel higher"*.

## Story 4 scenario 5 — reduced motion (T065)

No animation was added by this story. `theme.css` switches motion on only inside
`@media (prefers-reduced-motion: no-preference)`, so suppression is the default
path and cannot be beaten by specificity — there is no `reduce` block anywhere in
the codebase, deliberately. `focus-and-motion.spec.ts` and
`focus-and-motion-002.spec.ts` assert via `document.getAnimations()` that nothing
is running under `reduce`, across every registered screen; both pass unchanged.

## Story 4 scenario 2 — the change figure (T066)

`change-prominence.spec.ts` asserts the computed font size of the change-due
figure exceeds **every** other text element in the payment area. It passes
against the redesigned surface without modification: the change window changed
its fill, not its type step, and `--text-change` is still the largest step on the
screen by construction.

## Registry-gap defects (T059)

`registry-gap-defects.md` §1 records **zero** open defects against `till` and
`cash-payment` — the six cross-cutting checks reported `1160 passed` at both
viewports when the two screens were first registered at T006. There was nothing
to close, and nothing was closed by removing a screen from the registry,
exempting it from a check, or deferring it (FR-033b, SC-012b).
