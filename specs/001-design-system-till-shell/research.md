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

### Decision

| Role | Face | Licence | Source |
|------|------|---------|--------|
| Display (`--font-display`) | **Reem Kufi** | SIL OFL 1.1 | Google Fonts / github.com/aliftype/reem-kufi |
| Body (`--font-body`) | **IBM Plex Sans Arabic** | SIL OFL 1.1 | github.com/IBM/plex |
| Numeric (`--font-numeric`) | **Vazirmatn** | SIL OFL 1.1 | github.com/rastikerdar/vazirmatn |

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

### Decision

**The category tab band is a full-width top rail.** It spans the entire viewport
inline size, at a fixed 72px height identical at both resolutions. The order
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

**These four row heights are declared in the CSS Grid template, not derived
from content.** That is how FR-015, FR-025, and SC-003 are satisfied by
construction: the empty state and the overflowing state produce identical
footer, payment-area, and keypad bounding boxes because neither can influence
the track sizes.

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
