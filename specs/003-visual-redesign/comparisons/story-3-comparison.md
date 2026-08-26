# Story 3 comparison — the till screen

**Feature**: `003-visual-redesign` | **Story**: US3 (P3) | **Register**: till (XI-a)
**Written**: 2026-08-18
**Reference**: `design/reference/oreder.png`
**Requirement**: FR-034, FR-034a (frozen list), SC-001.

## What was captured

`tests/e2e/story-3-capture.spec.ts`, at **both** viewport projects:

| File | State |
|---|---|
| `story-3/empty-1366.png`, `story-3/empty-1920.png` | The golden screen with no order |
| `story-3/order-1366.png`, `story-3/order-1920.png` | Carrying an order across four categories |

Both states, because `oreder.png` shows a populated order panel — a capture of an
empty till would leave a third of the screen with nothing to compare against.

---

## Adopted from the reference

Recorded because a comparison that only lists differences hides how much of the
screen is now the reference's:

- The chip row: rounded chips, each with a small tinted icon tile, the category
  name, and its count in a **pill**; the selected chip filled with
  `--color-primary-tint` and edged in `--color-accent`, its count pill turning
  teal.
- The sidebar: the active destination on a mint fill carrying the teal.
- Header and sidebar sitting on the page ground, separated from content by a
  **hairline** rather than by a fill — one device on all three edges of the frame.
- The card language throughout: 12px radius, one soft shadow paired with the
  hairline, teal primary actions, outlined secondaries.
- Payment methods as a segmented pill row.

## Differences, itemised

### Classified against `exclusions.md`

| # | Difference | ID |
|---|---|---|
| 1 | Sidebar on the inline-start edge, not the visual left | **X-2a** |
| 2 | Order panel on the inline-end edge, not the visual right | **X-2b** |
| 3 | Chip row, card grid and panel rows all run right-to-left | **X-2c** |
| 4 | Arabic throughout where the reference is Latin | **X-2d** |
| 5 | Every amount runs LTR inside the single permitted LTR primitive | **X-2e** |
| 6 | No tax line in the totals block | **X-1a** |
| 7 | No donation line | **X-1b** |
| 8 | No tip and no service charge | **X-1c** |
| 9 | No table number, no floor plan | **X-1d** |
| 10 | No dine-in / takeaway switch | **X-1e** |
| 11 | No order-status chips, no kitchen display | **X-1f** |
| 12 | No card payment method | **X-1g** |
| 13 | No QR payment method | **X-1h** |
| 14 | No global search over orders — the field searches the menu only | **X-1i** |
| 15 | Card image areas are tint-and-drawing, not photographs | **X-3a** |

The totals block is **exactly** subtotal, discount, total (FR-005, FR-006). Six
of the fourteen classified differences above are the absence of a line the
reference puts in that block, which is the direction X-1 licenses: the reference
showing something we do not.

### Differences NOT covered by any exclusion

`exclusions.md` was **not** amended (FR-034a). These are escalated to the gate-2
approver with their arguments.

| # | Difference | Why | Disposal |
|---|---|---|---|
| 16 | The order line carries a category-tinted edge; the reference's order lines carry no per-item colour | It is one of the three appearances `ramp-single-source.spec.ts` asserts resolve through a single token, and it is how a cashier reconciles a panel line against the card they tapped. | Retained. **Flagged** — this is us showing something the reference does not, which X-1 explicitly does not license. |
| 17 | Chips, buttons and rows are larger and the band is taller than the reference's | Constitution XI-a: the till's floors are 90px cards and 60px actions, and the reference's density is explicitly not applied here. | Constitution outranks the reference. Same unresolvable-classification problem as Story 2 #9 — see below. |
| 18 | The quantity control uses words, not `−`/`⊕` | FR-020, FR-048, SC-015. | Requirement outranks the reference. **SUPERSEDED 2026-08-21 by Ruling A** (`design-plan-003.md`): the control now carries `+` and `−` and this difference no longer exists. See `story-7-comparison.md`. |
| 19 | `مشروبات ساخنة` truncates to `مشروبات سا…` in its chip | The chip label is at the till's type step, and eight chips share the width the nav rail leaves. The truncation still distinguishes it from `مشروبات باردة`, which is the only chip it could be confused with. | Accepted, **flagged**. The alternative is the reference's smaller chip type, which XI-a rules out. |
| 20 | The change window was restyled in this pass although `ChangeDue.tsx` is nominally Story 4's file | It sits permanently on the golden screen, not inside an interruption. Left in feature 001's near-black plate, gate 2 would have been asked to approve a golden screen with one rectangle still belonging to the retired direction. | Done deliberately. The rest of the payment area — keypad, modals, banners — is untouched and remains Story 4's work behind this gate. |
| 21 | The underpaid state keeps `--color-alert` at full strength while everything around it softened | A short drawer is the one state on this screen that must not be missable. | Deliberate. The redesign's job was never to make a refusal quieter. |

## The unresolvable classification, again

Difference #17 is the same problem as Story 2's #9, and it recurs on every till
screen: `exclusions.md` says a density difference on a till screen is "a defect,
not an exclusion", while Constitution XI-a *requires* the till to be less dense
than the reference. Under a literal reading no till screen can ever have an
empty difference list.

Not amended, and not argued away. It needs a human ruling at gate 2. See the
gate-2 critique in `design-plan-003.md` §3.

## SC-001 judgement

Beside `oreder.png`, the screen's palette, radius, shadow, and type weight are
the reference's, and the remaining nameable differences are the fourteen
classified absences, the mirroring, and the four flagged items above. The
mirroring is complete: nothing on the screen uses a physical direction, which
`rtl-logical.spec.ts` and the runtime computed-style scan both assert
independently of this reading.

## Verification alongside this comparison

- `viewport-fit.spec.ts` — the golden screen at 1366×768 and 1920×1080, zero
  clipping, zero horizontal scroll (**T053**, FR-021, SC-004).
- `till-card-sizing.spec.ts` — every card ≥90px on its shorter side (T045).
- `touch-targets.spec.ts` / `touch-targets-002.spec.ts` — updated to assert each
  screen against **its own register's** floor rather than one global figure,
  because the two registers now differ by requirement (T052, FR-032).
- `ramp-single-source.spec.ts` — updated to follow the tint to the chip's mark
  tile and the card's disc; the claim it makes is unchanged (T034, FR-032).
