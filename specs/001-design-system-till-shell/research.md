# Phase 0 Research — Design System & Till Screen Shell

**Feature**: `001-design-system-till-shell`
**Date**: 2026-08-14

Two questions had to be answered before design or code could start:

1. Which three type faces ship with the app, and does their licence permit
   redistribution inside a desktop application? (FR-003, FR-004, FR-005)
2. How do eight Arabic category tabs fit a single fixed-height,
   non-wrapping, non-scrolling band at 1366×768? (FR-016, FR-016a, SC-005a)

Everything else in the Technical Context was fixed by the constitution or by
`docs/planspec.md` and needed no research.

---

## R1 — Type faces and licence verification

> **Amended 2026-08-15 (design-plan revision 2).** The display and body faces
> changed. The decision table below is the current one; the superseded choices
> and the reasoning that produced them are preserved beneath it, because the
> *reason* Reem Kufi was replaced is a measurement this research produced.

### Decision

| Role | Face | Licence | Source |
|------|------|---------|--------|
| Display (`--font-display`) | **Alexandria** | SIL OFL 1.1 | Google Fonts / github.com/Alexandria-Typeface |
| Body (`--font-body`) | **Readex Pro** | SIL OFL 1.1 | Google Fonts / github.com/ThomasJockin/readexpro |
| Numeric (`--font-numeric`) | **Vazirmatn** | SIL OFL 1.1 | github.com/rastikerdar/vazirmatn |

Fallbacks if either new family cannot be vendored offline: **Almarai** (display),
**Noto Sans Arabic** (body), both SIL OFL 1.1.

**Why the display face changed.** T016 measured that Reem Kufi's Kufi counters
close up below ~24px, which made 24px a hard floor for every display use and set
the entire rhythm of design-plan revision 1. Revision 2 needs a 20px tile label
with a 14px count beneath it and a 14px nav label — none of which Reem Kufi can
set. Alexandria is a geometric Arabic that holds at 14px. The floor was the
constraint, and removing the face is what removes the floor.

**Why the body face changed.** Readex Pro is drawn for Arabic legibility first
rather than as the Arabic extension of a Latin family, and it pairs with
Alexandria without collapsing into one voice. IBM Plex Sans Arabic was not
failing; it was replaced to keep the pairing deliberate.

**Why the numeric face did not change.** FR-005's unambiguous-digit requirement
is solved and verified. Re-opening it would risk a solved requirement for no
gain — see the `0`/`O` analysis below, which still stands.

**Verification obligation carries over unchanged**: the specimen check described
under *Verification* below must be re-run for the two new faces before any
component code uses them, and the substitution check is the point of it.

### Superseded decision — design-plan revision 1

| Role | Face | Licence | Source |
|------|------|---------|--------|
| Display (`--font-display`) | ~~Reem Kufi~~ | SIL OFL 1.1 | Google Fonts / github.com/aliftype/reem-kufi |
| Body (`--font-body`) | ~~IBM Plex Sans Arabic~~ | SIL OFL 1.1 | github.com/IBM/plex |
| Numeric (`--font-numeric`) | **Vazirmatn** — unchanged | SIL OFL 1.1 | github.com/rastikerdar/vazirmatn |

All three are self-hosted `woff2` subsets in `src/assets/fonts`, loaded with
`@font-face` and `font-display: block`. No CDN, no Google Fonts `<link>` —
Constitution Principle I forbids any network dependency, and this terminal runs
permanently offline.

### Rationale

**Licence.** SIL OFL 1.1 §2 permits Original or Modified Versions to be
"bundled, redistributed and/or sold with any software", provided the copyright
notice and licence text travel with each copy. That is exactly the desktop-app
bundling case. The only OFL prohibition — selling the font by itself — does not
apply. Compliance obligation carried into the task list: each family's
`OFL.txt` is committed alongside its `woff2` files in `src/assets/fonts/<family>/`,
and a `THIRD-PARTY-LICENSES.md` at the repo root lists all three. Reserved Font
Names are not used, so the subset files keep their original family names.

**Reem Kufi as display.** Geometric Kufi, drawn Arabic-first. It gives the
image-less item card (FR-019, roughly a third of the fixture set) a treatment
that reads as a designed tile rather than a fallback, and it is the opposite of
the neutral-grotesque look FR-043 rejects. Used only at large sizes: card
fallback names, the panel title, category tab labels. Its Latin coverage is
thin, which is acceptable because it never sets Latin.

**IBM Plex Sans Arabic as body.** Neutral, well-hinted, designed for interface
text at small sizes with full Arabic shaping and joining. It carries labels,
line item names, and secondary figures. It is deliberately quiet so the display
and numeric faces carry the identity.

**Vazirmatn as numeric.** Purpose-built Persian/Arabic family whose Latin
glyphs (including digits) are Roboto-derived — open apertures, unambiguous
`1`/`7` and `5`/`6` at a glance, and a `tnum` tabular set. Every rendered
amount sets `font-variant-numeric: tabular-nums` so figures do not reflow as
digits change; this is a direct contributor to FR-015 (position stability) and
SC-010 (five-digit amounts without width change).

**On the `0`/`O` risk.** Vazirmatn's Latin zero is not slashed. That confusion
is eliminated structurally rather than typographically: no amount, quantity, or
reference this feature renders ever contains a Latin letter. Amounts are digits,
a comma, and `ج.س`. `0` therefore has no `O` to be confused with. This is
recorded as a design decision so it is not re-litigated.

### Verification, before any component code

A specimen page task renders, in each of the three faces at the payment-area
sizes: `0 O 1 7 5 6 8 3` and `12,500 ج.س` and a shaped Arabic string
(`مشروبات ساخنة`). It is inspected at 1366×768. Acceptance: correct Arabic
shaping and joining in all three faces, and visually distinct `1`/`7` and
`5`/`6` in the numeric face at the change-due size. If the numeric face fails,
the fallback candidates in order are **Noto Sans Arabic**, then
**Alexandria** — both OFL 1.1, both verified the same way.

### Verification result — T016, 2026-08-14

**PASS. No substitution. The three faces in the decision table above stand.**

Rendered at 1366×768 in a throwaway specimen page, all three faces at
payment-area sizes (digits 56px, change-due pair 64px):

| Check | Result |
|---|---|
| Arabic shaping and joining — Reem Kufi | ✅ `مشروبات ساخنة`, `لحوم مشوية · ساندويتشات · حلويات` join correctly in initial, medial, and final forms |
| Arabic shaping and joining — IBM Plex Sans Arabic | ✅ correct at 40px and at 18px |
| Arabic shaping and joining — Vazirmatn | ✅ correct |
| Vazirmatn `1` vs `7` at 64px | ✅ distinct — `1` carries a full angled flag, `7` a clean unfooted diagonal; `17 17 17` reads unambiguously |
| Vazirmatn `5` vs `6` at 64px | ✅ distinct — `5`'s flat cap and open bowl versus `6`'s closed lower bowl |
| Vazirmatn `0` vs `O` at 56px | ✅ distinct by width — `0` a narrow oval, `O` a wide round. Belt-and-braces only; per the note above, no rendered string in this feature contains a Latin letter |
| Five-digit amount, negative amount | ✅ `98,760 ج.س` and `-1,250 ج.س` both legible; minus sign unmistakable at the change-due size |

Two observations carried forward into the design plan rather than left in a
screenshot:

1. **Reem Kufi degrades below ~24px.** Its geometric Kufi counters close up and
   the joining strokes crowd. This confirms the constraint already stated above —
   it sets card fallback names, the panel title, and tab labels, and nothing
   smaller. `--text-tab` must therefore sit at or above 24px, which the R2
   arithmetic (~138px of label width per tab) accommodates.
2. **Reem Kufi's Latin digits are wide and geometric**, closer to signage than to
   figures. Irrelevant in practice — `--font-numeric` sets every digit on the
   screen (`contracts/tokens.md`) — but it is a reason not to let the display
   face leak onto an amount as a shortcut.

### Alternatives considered

- **Cairo / Tajawal as display** — both OFL and both excellent, but they are
  the default Arabic UI faces of the last decade. Choosing one would hand the
  screen the generic look FR-043 and FR-044 exist to prevent.
- **A monospace numeric face (IBM Plex Mono, JetBrains Mono)** — best digit
  disambiguation available, but no Arabic coverage, which FR-004 requires of all
  three faces without exception.
- **System `Segoe UI` for body** — free and present on every Windows target, but
  Constitution Principle X requires the Arabic face to be bundled, never
  inherited from the OS.
- **Variable-font single family across all three roles** — smaller bundle, but
  FR-003 requires three *distinct* faces and a single family cannot give the
  card fallback a different register from body copy.

---

## R2 — Fitting eight Arabic category tabs in a fixed band at 1366×768

> **Amended 2026-08-15 (design-plan revision 2).** The band's *conclusion* is
> unchanged and is now load-bearing twice over — see the amendment at the end of
> this section. Its *numbers* changed: the band is 88px rather than 72px because
> each tile now carries an item count line (FR-054), and a header sits above it.
> An earlier amendment, recorded at the end of this section under design-plan
> revision 1, corrected the payment-area internals.

### Decision

**The category tab band is a full-width top rail.** It spans the entire viewport
inline size, at a fixed height identical at both resolutions. The order
summary panel is pinned inline-end *below* the rail, not beside it.

Tabs are equal fractions of the rail:
`grid-template-columns: repeat(var(--cat-count), minmax(0, 1fr))`, with label
size `clamp(--text-tab-min, 1.15vw, --text-tab-max)` and a hard cap of eight
categories enforced by a fixture test.

### The arithmetic that settles it

At 1366px inline size, rail padding `2 × 20px`, tab gap `8px`, eight tabs:

```
(1366 − 40 − 7×8) / 8 = 158.75px per tab
```

158px × 72px per tab. Touch minimum (60px on the shorter side for a primary
control, FR-006/FR-031a) is met with 12px to spare on the short axis, and after
`2 × 10px` label padding there is ~138px of label width — enough for a natural
Arabic category name at 17–18px with no abbreviation.

At 1920px the same expression yields 227px per tab. The rail height does not
change (FR-016a).

### Why the panel sits below the rail

The rejected alternative was a rail confined to the item-grid column, with the
summary panel running full height beside it. That version gives:

```
grid column = 1366 − 520 (panel) = 846
(846 − 40 − 7×8) / 8 = 93.75px per tab
```

93px leaves ~73px of label width, which forces a shortened-label convention —
a second `tabLabel` field on every category, diverging from the name staff
actually use. FR-050 requires copy that names things as restaurant staff name
them, and SC-005a requires all eight tabs visible and tappable without
compromise. Buying 65px per tab by moving one horizontal rule is the cheaper
trade, and the full-width rail also reads more like the fixed top rail of an
instrument than a panel header — which is what `design-brief.md` asks for.

Rejected outright: `clamp()` alone at 93px (still requires abbreviation),
horizontal scroll (forbidden by FR-016), wrapping to a second row (forbidden by
FR-016), and capping categories at six (contradicts FR-038's 6–8 range and
would leave SC-005a untested at its binding case).

### Consequence for the rest of the frame

The rail decision fixes the grid width, which fixes card size. Recorded here so
the design plan inherits it rather than re-deriving it:

| | 1366×768 | 1920×1080 |
|---|---|---|
| Tab rail | 1366 × 72 | 1920 × 72 |
| Content row height | 696 | 1008 |
| Summary panel inline size | 520 | 520 |
| Item grid column | 846 | 1400 |
| Grid columns × card | 4 × ~189px | 6 × ~212px |
| Card height | 220 | 220 |
| Rows visible / total | ~3 (scrolls) | ~4 (scrolls) |

Card shorter side 189px ≫ 90px minimum (FR-006, SC-008). The grid scrolls at
both sizes (FR-042).

Panel vertical budget at 768 — the binding case:

| Region | Height | Behaviour |
|---|---|---|
| Panel title | 44 | fixed |
| Line list | ~212 | **scrolls** (FR-024) |
| Footer: subtotal / discount / total | 108 | pinned, reserved in the grid |
| Payment area | 332 | pinned, reserved in the grid |

The payment area's 332px holds a two-column arrangement: a 3×4 keypad of
92×68px keys on the inline-start side (FR-031a: 68px ≥ 60px), and the method
selector, amount-received field, and change-due figure stacked inline-end.

> ### R2 amendment — payment-area internals, 2026-08-14 (design-plan.md §3)
>
> **The paragraph immediately above is superseded.** Everything else in R2
> stands, including the full-width rail, the 72px rail height, the 520px panel,
> the grid column widths, the card sizes, and all four panel track heights.
>
> The stacked inline-end column does not fit a five-digit change due at the size
> FR-028 requires:
>
> ```
> panel inner            520 − 2×20 padding            = 480px
> keypad  3 × 92 + 2 × 8                               = 292px
> inline-end column      480 − 292 − 16 gap            = 172px
> "98,760 ج.س" in Vazirmatn at 52px                    ≈ 219px   ✗
> ```
>
> Shrinking the figure to fit 172px yields ~41px — only 1.37× the
> amount-received figure, too weak for FR-028's "largest text on screen", and one
> glyph away from failing SC-010.
>
> **Amended arrangement**, inside the unchanged 332px block:
>
> | Region | Size | Note |
> |---|---|---|
> | Change window | 456 × 100, **full panel width**, above the rest | The signature element (design-plan §4) |
> | Keypad | 288 × 200, **4 columns × 3 rows**, keys 67 × 62 | 62px still clears the 60px FR-031a floor |
> | Method selector + amount received | 182 × 200, stacked inline-end of the keypad | Received at 30px ≈ 127px ≤ 182px ✓ |
>
> Budget: `24 padding + 100 window + 8 gap + 200 row = 332` exactly.
>
> Two further amendments from the same pass:
>
> - **Tab label size is 24px, not the 17–18px estimated above.** Reem Kufi's
>   counters close up below ~24px (R1 verification), and the widest label
>   `مشروبات ساخنة` measures 131px at 24px in Reem Kufi against the 138px label
>   box — so the face's floor and the frame's ceiling agree. The same string in
>   IBM Plex is 151px and would **not** fit, which is why the tab label is set in
>   the display face. R2's core decision to buy tab width by moving the rail
>   full-width is confirmed by this, not weakened.
> - **The keypad's backspace key is the word `حذف`, not `⌫`.** A glyph is an
>   icon, and FR-048 / SC-015 admit no icon-only control. Same reasoning replaces
>   `+`/`−` on the quantity controls with `أكثر`/`أقل`.

**These four row heights are declared in the CSS Grid template, not derived
from content.** That is how FR-015, FR-025, and SC-003 are satisfied by
construction: the empty state and the overflowing state produce identical
footer, payment-area, and keypad bounding boxes because neither can influence
the track sizes.

> ### Amendment — 2026-08-15, design-plan revision 2
>
> **R2's central conclusion is confirmed a second time, from the opposite
> direction, and it is now the reason FR-016a was amended.**
>
> Revision 2 adds an 80px navigation rail and narrows the panel to 460px. Had the
> band been placed inside the content column — which is exactly what the owner's
> reference screenshot does — the arithmetic would be:
>
> ```
> content column = 1366 − 80 (nav) − 460 (panel)  = 826
> (826 − 24 padding − 7×6 gap) / 8                = ~95px per tile
> ```
>
> 95px is worse than the 93.75px this section already rejected in 2026-08-14, and
> the tile now has to carry an item count line as well as a name. The full-width
> band is therefore kept, and FR-016a was amended to *require* it rather than
> merely permit it, so a future reader does not re-derive this a third time.
>
> **Revised numbers:**
>
> ```
> band height                                       88px  (was 72; +16 for the count line)
> band tiles at 1366   (1366 − 24 − 7×6) / 8       = 162px  (was 158)
> band tiles at 1920   (1920 − 24 − 7×6) / 8       = 231px  (was 227)
> tab label                                          20px display, 14px numeric count
> ```
>
> The label-size question this section originally settled at 17–18px, and which
> design-plan revision 1 then raised to 24px because of Reem Kufi's floor, lands
> at **20px** — between the two, and for a third reason: Alexandria has no floor
> at these sizes (R1 as amended), so the label size is now chosen by hierarchy
> rather than forced by the face.
>
> **The payment-area amendment above is partly superseded.** The change window
> stays full panel width and the keypad stays 4 × 3 with 67 × 62 keys. But the
> keypad **leaves the payment block entirely** — FR-031 as amended floats it on
> focus — so the "lower row" of 200px no longer exists and
> `--size-payment-row-block` is removed. The revised block is:
>
> ```
> 24 padding + 100 window + 8 gap + 68 received + 8 gap + 64 method = 272  ✓ exact
> ```
>
> Change window inner width is now 436px (was 456). The widest possible figure,
> `-113,800 ج.س`, measures 312px — it still fits with 124px to spare.

---

## R3 — Mechanical enforcement of FR-007 / SC-002

Not a research question so much as a decision that had to be made before the
task list exists, because SC-002 ("zero hardcoded values") is unverifiable by
review alone and will quietly stop being true.

**Decision**: three layers, all wired into `pnpm build`.

1. **ESLint** — `eslint-plugin-tailwindcss` (or a targeted `no-restricted-syntax`
   rule) banning Tailwind arbitrary-value syntax in `src/**`:
   `text-[14px]`, `bg-[#fff]`, `w-[240px]`, `p-[3px]`.
2. **ESLint** — a rule rejecting physical-direction utilities and properties in
   `src/**`: `ml-`, `mr-`, `pl-`, `pr-`, `left-`, `right-`, `text-left`,
   `text-right`, and the raw CSS equivalents. FR-011 calls physical properties a
   defect; manual review will not catch every instance.
3. **`scripts/check-tokens.mjs`** — greps `src/**` excluding
   `src/styles/theme.css` for hex colour literals, `px` literals, and `rem`
   literals, and exits non-zero on any hit. Allowlist is empty by design; a
   needed exception is added to `theme.css` as a token, not to the allowlist.

`pnpm build` runs `check-tokens && eslint && tsc -b && vite build`. A hardcoded
value fails the build rather than surviving to review.

**Alternative rejected**: Stylelint. It would cover the CSS but not the Tailwind
class strings in TSX, which is where the violations will actually appear.

---

## Sources

- [plex/LICENSE.txt at master · IBM/plex](https://github.com/IBM/plex/blob/master/LICENSE.txt)
- [IBM Plex Sans Arabic | Adobe Fonts](https://fonts.adobe.com/fonts/ibm-plex-arabic)
- [rastikerdar/vazirmatn](https://github.com/rastikerdar/vazirmatn)
- [Vazirmatn — Google Fonts](https://fonts.google.com/specimen/Vazirmatn)
