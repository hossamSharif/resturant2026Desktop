# Design Plan — Feature 003: Reference-Led Visual Redesign

**Feature**: `003-visual-redesign` | **Created**: 2026-08-18
**Supersedes**: `specs/001-design-system-till-shell/design-plan.md` revision 2 as
the approved visual system. Feature 001's `contracts/tokens.md` role passes to
this feature's `contracts/tokens.md` (FR-011).
**Binding reference**: `design-brief.md` v2, carrying
`design/reference/oreder.png` (till) and `design/reference/manage.png` (admin).

---

## Gate status — read this first

FR-036 gives this feature **exactly two** Article XIII approval gates. FR-037: no
component code for a gated pass may be written until that pass's status reads
`APPROVED`. SC-010a is verified against these two lines and the commit order.

### Gate 1 — Token surface (Story 1)

```
STATUS: PENDING APPROVAL
Approved by: —
Date: —
```

**Covers**: the palette with its extraction evidence, the category tint family,
the radius scale, the single shadow, the type scale and family decision, and both
register size scales.

**Blocks**: every component and screen change in this feature. Nothing downstream
starts until this line reads `APPROVED`.

### Gate 2 — Image-less item card and till screen, jointly (Stories 2 and 3)

```
STATUS: PENDING APPROVAL
Approved by: —
Date: —
```

**Covers**: the image-less item card and the till screen, approved as **one**
pass. FR-036a: neither propagates to any other screen before this joint status
reads `APPROVED`. The card is gated because it has no reference to copy — the
reference solves the same problem with photography this client will not supply —
so it carries the same propagation risk as the token surface.

**Blocks**: Stories 4, 5, and 6 entirely.

### No third gate

Stories 4, 5, and 6 carry **no** gate. They inherit the approved token surface,
the approved item card, and the approved golden screen, and are bound only by
FR-034's written comparison against `exclusions.md`. Adding a gate here would be
as much a departure from FR-037 as skipping one.

---

## §0 — Direction

Feature 001's direction was *"the enamelled counter"*: saturated enamel plates on
white enamel, zero radius, no hairline rules, no shadows, no grey surfaces. It
was invented, because feature 001 had no reference.

**That direction is retired.** Feature 003 has a reference, and Constitution
XIII's rationale names this exact transition: *"the agent no longer invents a
visual direction. Inventing one when a reference exists produces drift, and drift
is not detectable by a subjective critique — only by an itemised comparison."*

The new direction is the reference's own: **a soft, light, low-contrast surface
with rounded cards, one very soft shadow paired with a hairline border, a mint
and teal accent family, and pastel category tints.** Where feature 001 said "no
radius, no shadow, no grey", feature 003 says 12px cards, 8px buttons, one shadow,
and a near-white ground. Every one of those reversals is deliberate.

---

## §1 — Token plan

Values are **not** written into this section by hand. They are produced by
`scripts/extract-reference-tokens.mjs` into
`design/reference/extracted-tokens.json`, and this section cites that file. FR-008
requires extraction, not estimation; a value typed here without a coordinate
behind it is exactly the failure that requirement exists to prevent.

### §1.1 — Structure: one token set, two register scales

```
@theme                          — never varies by register
  --color-*                     palette: surface, surface-raised, ink, ink-muted,
                                accent (teal), primary-tint (mint), alert
  --color-tint-*                the category tint family, semantically named
  --radius-card, --radius-control, --radius-pill
  --shadow-soft                 the single shadow (§1.4)
  --font-display, --font-body, --font-numeric
  --text-*                      the base type scale
  --space-1..8                  the spacing scale

[data-register="till"]  { … }   — redefines only the varying properties
[data-register="admin"] { … }
  --register-card-min
  --register-button-block
  --register-gutter
  --register-text-step
  --register-control-pad
```

Components reference `var(--register-*)`. No component carries a register-specific
class or variant. The wrapper decides; one component serves both registers, and
FR-012 reduces to "exactly one `data-register` ancestor per registered screen" —
one attribute in one place, which is what makes it checkable.

### §1.2 — Palette

Extracted from `oreder.png` and `manage.png`. Named per `contracts/tokens.md`.
The brief anchors the primary tint at roughly `#E4F5F2`; the extraction supplies
the actual value and its coordinate.

Contrast figures are **re-derived from `theme.css`** by
`tests/unit/contrast.test.ts`, as in feature 001. They are outputs, not claims.
Every ink-on-surface and ink-on-tint pairing must clear WCAG AA at body size —
and the reference's low-contrast look is precisely where that check earns its
keep.

### §1.3 — Category tint family

Feature 001's eight-colour saturated ramp (`--color-cat-grills: #b4361f` and its
siblings) is **replaced** by the reference's pastel family (FR-010). The
reference shows three — mint, peach, lavender. The family is extended in the same
hue-and-saturation register so that every category the client creates resolves to
a named tint.

Each tint keeps a **semantic name** and is never addressed by numeric index
(FR-010). Selection is by hash-modulo over the ordered name list, which is not
index *addressing* — that clause bans naming tints `tint-1..tint-n` and assigning
by position. Names stay semantic; only the selection is arithmetic.

**The constraint this places on the family design, and it is the one that decides
whether Story 2 holds:** tint assignment is arbitrary with respect to category
meaning. Every tint must therefore read acceptably behind *any* category name. A
family of muted, similarly-weighted tints survives arbitrary assignment. A family
containing one strong red and one pale grey does not — the red category will look
like an error state and the grey one like a disabled control. **Design the family
to that constraint, not to the three tints visible in the reference.**

### §1.4 — Elevation

**One shadow.** Very soft, low opacity, short offset, paired with a 1px hairline
border. Modals use the same shadow at a larger size. **No second elevation
level** — Story 4 scenario 4 asserts this directly, and a second level is the
most likely thing to be introduced by accident when a modal needs to feel
"higher".

### §1.5 — Radius

Cards ~12px, buttons ~8px, pills fully rounded. Extracted, not estimated —
corner-arc measurement from cropped regions at known scale, with the method
recorded in `extracted-tokens.json`.

### §1.6 — Type

Rubik, self-hosted, subset, `woff2`, with `font-variant-numeric: tabular-nums`
wherever amounts render (FR-025), applied at the money boundary rather than
globally so running Arabic keeps proportional figures.

**Open at gate 1 — research R1**: Rubik's published subsets do not include
Arabic. If inspection of the actual font confirms that, the compliant resolution
is Rubik for Latin and numerals plus an Arabic companion in the same register
(Readex Pro is already bundled and licence-cleared), recorded and argued **here**
as a declared divergence from the brief and approved or rejected as part of this
gate. It is not folded in silently. `--font-*` names are stable either way.

### §1.7 — Register scales

| | Till (XI-a) | Admin (XI-b) |
|---|---|---|
| Item card, shorter side | **≥ 90px** floor, actual well above it | compact, reference density |
| Primary button height | **≥ 60px** | ~40px |
| Gutter, control padding, type step | generous | the reference's density, applied directly |

Constitution XI-a: *"The reference's density is explicitly NOT applied here."*
The till scale is written against that sentence. The admin scale takes the
reference's density as-is (FR-016).

---

## §2 — The image-less item card

The card that has no reference to copy, and the reason gate 2 exists.

- Image area filled with the category tint, carrying a bundled illustration
  resolved by **normalised category name** — not by hash. A wrong tint is
  cosmetic; a coffee cup on the grills category is visibly wrong and undermines
  the whole card. A neutral, food-agnostic default catches every category nobody
  anticipated, and it must look **deliberate**, because it will be seen often.
- Item name set larger than on a card carrying a photograph (FR-030).
- Category name as a micro-label above the item name; price; quantity stepper.
  No capability added or removed relative to the current card (Story 2 scenario 4).
- Card geometry holds under a long item name — the name truncates or wraps within
  the card without changing card height or pushing the price and stepper out.

**Judged on**: a grid where two thirds of items have no image reads as
intentional, not impoverished, beside the reference (SC-008), with the absent
photography classified against exclusion **X-3**.

---

## §3 — Divergence critiques

FR-035: the `frontend-design` skill is loaded before any task that creates or
reshapes UI, with its **second pass critiquing divergence from the reference**
rather than genericness. Constitution XIII: generic is no longer a defect;
differing from the reference is.

Each critique is recorded below as it is performed, and each gate's approval
requires its critique to be present.

### Gate 1 critique — token surface

> *Not yet performed. To be written before Gate 1 is submitted for approval.*
> Must address, at minimum: every extracted value against its reference
> coordinate; the tint family against the arbitrary-assignment constraint in
> §1.3; the type-family divergence from R1 if it materialises; and each register
> scale against Constitution XI.

### Gate 2 critique — item card and till screen

> *Not yet performed. To be written before Gate 2 is submitted for approval.*
> Must address, at minimum: the card beside the reference's photographed card,
> with X-3 cited explicitly; the till screen beside `oreder.png` with every
> difference classified or fixed; and the mirrored layout under X-2.

---

## §4 — Comparison records

FR-034 requires, per story, screenshots at both supported resolutions placed
beside the corresponding reference image and a written difference list. Each
story's record lives at `comparisons/story-N-comparison.md` and cites
`exclusions.md` **by ID**.

A difference with no matching exclusion ID is **unclassified**, and a story with
any unclassified difference is not complete. `exclusions.md` is frozen; it is not
extended to clear a gate.

| Story | Comparison record | Status |
|---|---|---|
| 1 — Token system | n/a — token surface, verified by extraction evidence and gate 1 | — |
| 2 — Item card | `comparisons/story-2-comparison.md` | not started |
| 3 — Till screen | `comparisons/story-3-comparison.md` | not started |
| 4 — Service modals | `comparisons/story-4-comparison.md` | not started |
| 5 — Admin screens | `comparisons/story-5-comparison.md` | not started |
| 6 — Reports | `comparisons/story-6-comparison.md` | not started |
