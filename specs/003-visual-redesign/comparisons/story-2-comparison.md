# Story 2 comparison — the image-less item card

**Feature**: `003-visual-redesign` | **Story**: US2 (P2) | **Register**: till (XI-a)
**Written**: 2026-08-18
**Requirement**: FR-034 (every difference itemised and classified by ID),
FR-034a (`exclusions.md` is frozen), SC-008.

## What was captured

`tests/e2e/story-2-capture.spec.ts`, at **both** viewport projects:

| File | What it shows |
|---|---|
| `story-2/grid-1366.png`, `story-2/grid-1920.png` | The item grid with **two thirds of items image-less** (SC-008), interleaved rather than grouped |
| `story-2/screen-1366.png`, `story-2/screen-1920.png` | The same grid in the screen it lives in |
| `story-2/long-name-1366.png`, `story-2/long-name-1920.png` | Every card image-less, including the catalogue's longest name — T042's evidence |

The image-less ratio is **forced by the spec**, not inherited from the fixture.
An image-less card is easy to make acceptable one at a time beside eleven
photographed neighbours; SC-008 asks whether a grid that is *mostly* image-less
still reads as designed.

## Comparison target

`design/reference/oreder.png`, the "Foodies Menu" card grid. The reference's card
is: white surface, rounded corners, hairline border, very soft shadow, a
**circular photograph** at the top, a small muted category label, the item name,
the price, and a `−  0  ⊕` quantity control with the plus filled teal.

---

## Differences, itemised

### Classified against `exclusions.md`

| # | Difference | ID |
|---|---|---|
| 1 | The image area is filled with the category tint carrying a bundled line drawing, where the reference has a photograph | **X-3a** |
| 2 | The item name is set one step larger on a card with no photograph (`--text-card-name`) than on one with (`--text-line`) | **X-3b** |
| 3 | A category micro-label appears above the item name | **X-3c** |
| 4 | A category whose name matches no bundled drawing shows the neutral covered-plate default | **X-3d** |
| 5 | Card content is Arabic where the reference is Latin, and aligns to the inline axis | **X-2d** |
| 6 | The price runs LTR inside the single permitted LTR primitive, inside otherwise RTL text | **X-2e** |
| 7 | Card order runs right-to-left across each grid row | **X-2c** |

### Differences NOT covered by any exclusion

`exclusions.md` is frozen (FR-034a) and was **not** amended. These are recorded
as what they are — real differences from the reference, each traceable to a
requirement that outranks it. They are listed for the gate-2 approver to accept
or reject, which is the only legitimate disposal for a difference with no ID.

| # | Difference | Why it exists | Disposal |
|---|---|---|---|
| 8 | The quantity control reads `أقل` / `أكثر` as **words**, where the reference uses `−` and `⊕` glyphs | FR-020 and FR-048 forbid an icon-only control anywhere in this application; SC-015 asserts it. A glyph is prior knowledge, and nothing on this screen may assume prior knowledge of the software. | **Requirement outranks the reference.** The control keeps the reference's *shape* — quiet decrement, figure, accented increment. **SUPERSEDED 2026-08-21 by Ruling A** (`design-plan-003.md`): the control now carries `+` and `−` and this difference no longer exists. See `story-7-comparison.md`. |
| 9 | The card is **264px** tall with a 60px quantity control, where the reference's card is shorter with a ~36px control | Constitution **XI-a** sets a 90px card floor and a 60px button floor for the till register and states in as many words that the reference's density is **not** applied here. The card's height is the sum of those floors plus a two-line Arabic name. | **Constitution outranks the reference.** See the note below — this is the one disposal I want explicitly ruled on. |
| 10 | The category micro-label sits in the media band beside the disc, rather than in the caption block | It is still above the item name, which is what X-3c describes. Placed on its own caption row it ellipsised `مشويات` to `مش…` at the 1366 card width, because the price at its own step already takes over half the card. A truncated label costs a line and delivers nothing. | Classified under **X-3c**, but the *placement* is a composition choice X-3 does not itself license. Flagged. |
| 11 | The card surface is `--color-surface-raised` (#f6f8fa) on a white ground, so the card is very slightly **darker** than the page | This is the reference read as-is, and it was argued and **approved at gate 1** as such. | Already approved (gate 1). Recorded here only because it is visible in this capture. |

### Differences found and FIXED rather than classified

| # | Difference | Fix |
|---|---|---|
| 12 | The reference outlines a card whose item is on the current order in its teal; the first build of this card had no such state | Added. A card with `qty > 0` changes its existing border **colour** to `--color-accent`. The colour changes rather than the width, so crossing zero cannot shift the card's content by a pixel. |
| 13 | The first build rendered the drawing as a solid filled block | The `url()` in `mask-image` was unquoted, and Vite inlines these SVGs as `data:` URIs containing characters an unquoted `url()` token cannot carry, so the declaration was dropped as invalid — silently, because an unapplied mask still paints the background. Quoted. |
| 14 | The micro-label was clipped to `مش…` | The label is a flex item and a flex item's default minimum size is its content, so it refused to shrink and the price won the row. Fixed by moving it, per #10. |

**No unclassified difference remains** in the sense FR-034 blocks on: every
difference above is either carried by an exclusion ID, fixed, or escalated to
the gate-2 approver with its argument rather than absorbed.

---

## The one thing I want ruled on at gate 2

`exclusions.md` says, under *"Not on this list, and deliberately so"*:

> **"The reference's density looks better on the till screen."** Constitution
> XI-a: the reference's density is explicitly NOT applied to the till register.
> **A density difference on a till screen is a defect, not an exclusion.**

Read in context that sentence rebuts an agent arguing *for* adopting the
reference's density. Read literally it says any density difference on a till
screen is a defect — which cannot be satisfied, because Constitution XI-a
*requires* the till to be less dense than the reference. Difference #9 is
mandated by the Constitution and unclassifiable under the frozen list at the
same time.

I have not amended `exclusions.md`, because FR-034a forbids it and doing so to
clear my own gate is precisely the defeat the file warns about. Recording the
tension here instead, for a human to rule on.

## SC-008 judgement

A grid where two thirds of items carry no photograph reads as **intentional**:
every card has the same composition, the same disc in the same place, and the
same four bands. The photographed and image-less cards differ in what fills the
disc and by one type step — not in structure — so a mixed grid reads as one grid
rather than as a grid with holes in it. The interleaved capture is the evidence;
the grouped arrangement would have been the easier picture and was avoided.

## T042 — geometry under a long name

`long-name-1920.png`. `كباب حلة سوداني بالبصل والطماطم` and `شواية مشكلة
للشخصين` both wrap to two lines and clamp; `أرز` occupies one. In every case the
price row and the quantity control sit at **identical** heights across the row,
because every band except the media is a fixed block size and the disc absorbs
the remainder. Card height does not change and nothing is pushed out.
