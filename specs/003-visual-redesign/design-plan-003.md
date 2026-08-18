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
STATUS: APPROVED
Approved by: hossamSharif
Date: 2026-08-18
```

Approved as submitted, including the four declared divergences the §3 critique
puts on the record — the three contrast corrections (`--color-ink-muted`,
`--color-accent`, `--color-alert`) and the retention of Vazirmatn for
`--font-numeric` — and the two decisions the critique flagged as most worth
pushing back on: the surface pair read from the reference as-is
(`--color-surface-raised` darker than `--color-surface`), and both radii taken
from `design-brief.md` because the corner-arc measurement could not resolve them
at the reference's scale.

**Covers**: the palette with its extraction evidence, the category tint family,
the radius scale, the single shadow, the type scale and family decision, and both
register size scales.

**Blocks**: every component and screen change in this feature. Nothing downstream
starts until this line reads `APPROVED`.

### Gate 2 — Image-less item card and till screen, jointly (Stories 2 and 3)

```
STATUS: APPROVED
Approved by: hossamSharif
Date: 2026-08-18
```

Approved as submitted, including the three items the §3 critique escalated rather
than absorbed:

1. **The two changes to the gate-1 token surface** — `--size-card-block` raised
   from 236px to 264px, because the redesigned card could not hold a disc, a
   two-line Arabic name, a price row and an XI-a quantity control in the old
   track; and `--size-hairline` added, because §1.4's approved "one shadow paired
   with a hairline" had tokenised the hairline's colour and never its width. Both
   carry evidence entries in `extracted-tokens.json`.

2. **The till-density classification gap.** `exclusions.md` states that a density
   difference on a till screen is a defect rather than an exclusion, while
   Constitution XI-a requires the till to be less dense than the reference. That
   sentence is hereby read as it was written — rebutting an argument *for*
   adopting the reference's density at the till — and **not** as forbidding the
   density difference XI-a mandates. `exclusions.md` is NOT amended; this ruling
   is recorded here instead, which is the amendment path the file itself allows:
   a human ruling, dated, outside a story.

3. **The two retained unclassified differences** — the word-labelled quantity
   control (`أقل` / `أكثر`, required by FR-020/FR-048/SC-015) and the order
   line's category-tinted edge, which is this application showing something the
   reference does not.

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

## §2.1 — FR-028 primitives: what was introduced, and what was not

**Decision (T057, T068): none of the five primitives is introduced. No primitive
library is added to this feature.**

FR-028 is permissive and conditional: primitives *MAY* be introduced *only for
behaviour that does not currently exist in the codebase* — dialog, select, tabs,
popover, toast. The condition is the whole requirement, and for all five it is
already false.

| Primitive | The behaviour already in the codebase |
|---|---|
| dialog | Every interruption — payment, discount, void, admin auth, payout, shift open and close — is an **in-track region**, not a floating dialog. `AdminAuthPrompt` states it directly: the header, nav rail and order panel stay exactly where they are, at full contrast, with no backdrop and no dimming, *because the order being discounted or voided is the thing being decided about*. That design renders no overlay, no scrim and no shadow, and therefore needs no focus trap. |
| select | `ItemsScreen` §A.3 Change 2: the category field is a plate row, not a `<select>`. A native select's affordance is a glyph (FR-020/FR-098), and its open state is an OS-drawn list this design system does not control — on Windows it arrives with its own radius and shadow. |
| tabs | `CategoryRail` is a real `role="tablist"` of `role="tab"` buttons, and has been since feature 001. |
| popover | `FloatingKeypad` is the one surface that arrives over the layout, and it is positioned by the frame's own fixed tracks rather than by a positioning engine — which is what makes its position learnable. |
| toast | `BackupBanner` is a `role="status"` region and `PrintRetryBanner` is docked into the grid's scroll area. Both are deliberately **in the layout**, because a notice that disappears on a timer is a notice a cashier at a busy counter does not read. |

### Why introducing them anyway would be a defect, not a neutral choice

Adopting a dialog primitive is the tempting one, and it is the clearest case
against. It would bring a portal, a scrim, a focus trap and a positioning engine
— every one of which **reverses a decision this application made deliberately**
and would change behaviour, which FR-001 forbids. A modal that dims the order it
is asking about is worse for the cashier, not more modern.

It would also import exactly the thing FR-029 exists to prevent. A primitive
library ships a default theme, and the work of aliasing it onto the token surface
and deleting its own is only worth doing when the library is buying real
behaviour. Here it would buy behaviour we do not want, at the price of a second
token system to keep suppressed forever.

So the correct execution of FR-028 in this feature is to invoke its condition
rather than its permission. Every service surface in Story 4 and every
administrative surface in Story 5 is **restyled in place** (FR-027), which is
what those stories were going to require of the existing components regardless.

**No new runtime dependency was added by this feature.** `@radix-ui/react-direction`
remains the only primitive-library package, and it was added in Phase 2 for
`DirectionProvider` — a direction context, not a component.

---

## §3 — Divergence critiques

FR-035: the `frontend-design` skill is loaded before any task that creates or
reshapes UI, with its **second pass critiquing divergence from the reference**
rather than genericness. Constitution XIII: generic is no longer a defect;
differing from the reference is.

Each critique is recorded below as it is performed, and each gate's approval
requires its critique to be present.

### Gate 1 critique — token surface

**Performed 2026-08-18**, `frontend-design` skill loaded first (FR-035), second
pass critiquing **divergence from the reference** rather than genericness
(Constitution XIII as amended: generic is no longer a defect; differing from the
reference is).

Every figure below is an **output** — of `pnpm extract:tokens` for the values and
of `tests/unit/contrast.test.ts` for the ratios. None is quoted from memory.

---

#### 1. Every extracted value against its reference coordinate

| Token | Value | Source | Coordinate | Method |
|---|---|---|---|---|
| `--color-surface` | `#ffffff` | `oreder.png` | `[250,300,10,60]` | modal, 399/600 px — the gutter between two item cards |
| `--color-surface-raised` | `#f6f8fa` | `oreder.png` | `[165,290,20,10]` | modal, corroborated at two further regions in both images |
| `--color-ink` | `#0f0f0f` | `oreder.png` | `[155,206,60,14]` | darkest pixel in the "Foodies Menu" heading |
| `--color-ink-muted` | `#6d727a` | `oreder.png` | `[168,330,60,8]` | darkest pixel in the "Lunch" micro-label, then AA-corrected |
| `--color-accent` | `#00807c` | `oreder.png` | `[660,510,60,12]` | modal over the Place Order button, then AA-corrected |
| `--color-primary-tint` | `#c1eae5` | `oreder.png` | `[200,150,40,20]` | modal, 782/800 px |
| `--color-alert` | `#cc4109` | `oreder.png` | `[380,172,30,10]` | darkest pixel in the Wait List pill, then AA-corrected |
| `--color-hairline` | `#f2f2f2` | `oreder.png` | `[140,290,8,20]` | darkest pixel on a scan crossing the plane edge |
| `--radius-card` | `12px` | `oreder.png` | `[161,276,92]` | corner-arc, **unresolved** — brief governs |
| `--radius-control` | `8px` | `oreder.png` | `[631,509,110]` | corner-arc, **unresolved** — brief governs |

**Two things a reviewer should push on.**

*The surface pair is inverted relative to the token names, and deliberately so.*
The reference paints its **page** flat white and **recesses** its cards to
`#f6f8fa`. `--color-surface-raised` is therefore darker than `--color-surface`,
which reads wrong in a token list and is right on the screen. The alternative —
swapping them so "raised" is lighter — would mean inverting the reference's two
planes and then reporting that inversion as a nameable difference at gate 2 with
no exclusion ID to classify it under. `contracts/tokens.md` is explicit that
names are the contract and values are not, so the names stay and the values
follow the reference. **This is the single most reversible decision in the gate;
if it is rejected, only two lines change.**

*Both radii are the brief's figures, not measurements.* The corner-arc scans
returned per-row insets of `[1, 0, 0, 1, …]` for the card and `[2, 2, 3, 1, …]`
for the button — at or below the 2px antialiasing floor of a 2× downscale. The
honest reading is that the arcs are real and the downscale ate them, so
`extracted-tokens.json` records `confidence: "low"` and the raw insets rather
than a number the measurement did not produce. `--radius-pill` is not measured at
all and says so: a pill is fully rounded by definition.

---

#### 2. Three declared divergences, all for contrast, all in the same direction

The reference is a marketing mockup read close up on a good monitor. This runs on
a cheap panel, at arm's length, at an angle, under fluorescent light, in a
working kitchen. §1.2 of this plan says every ink-on-surface and ink-on-tint
pairing clears WCAG AA at body size, and that the reference's low-contrast look
is precisely where that check earns its keep. It did.

| Token | Sampled | Clears | Corrected to | Now clears |
|---|---|---|---|---|
| `--color-ink-muted` | `#8f949d` | 3.21:1 as text on the raised plane | `#6d727a` | 4.55:1 |
| `--color-accent` | `#1ba09c` | 2.66:1 under the white text the reference puts on it | `#00807c` | 4.80:1 |
| `--color-alert` | `#ce430d` | 4.45:1 as text on the raised plane | `#cc4109` | 4.85:1 |

Each was darkened along its own **OKLCH lightness** axis, hue and chroma held, by
the least amount that clears the floor, and each is corrected against **every**
pairing it appears in rather than the first one checked. Correcting the accent
for white-on-teal alone would have produced a colour legible as a button and not
as a label — worse than either failure alone, because it looks fixed. The raw
samples are kept at `reference-accent-sampled` and siblings so the correction can
be checked rather than merely asserted.

**What this costs, stated plainly:** the teal is visibly deeper than the
reference's. It is the most recognisable colour in the mockup and it has moved.
That is a real, nameable difference and it will appear in every story-N
comparison; it is classified under the accessibility exclusion rather than
hidden. If the client wants the mockup's exact teal, the compliant route is to
stop putting white text on it — not to lower the floor.

---

#### 3. The tint family against §1.3's arbitrary-assignment constraint

§1.3 is the constraint that decides whether Story 2 holds: assignment is
arbitrary with respect to category meaning, so **every tint must read acceptably
behind any category name**. The failure mode is not ugliness — it is one
arbitrary category reading as an error state and another as a disabled control,
with which category got which decided by a hash nobody chose.

The reference supplies three tints. The family is eight, and it was **built to
that constraint rather than to the three**:

| Tint | Hue | L\* | Own ink | `--color-ink` |
|---|---|---|---|---|
| peach | 27.1° *(sampled)* | 89.3 | 4.52:1 | 14.58:1 |
| sand | 80.5° | 89.8 | 4.51:1 | 14.76:1 |
| sage | 133.9° | 90.2 | 4.56:1 | 14.93:1 |
| mint | 187.4° *(sampled)* | 90.4 | 4.58:1 | 14.99:1 |
| sky | 231.4° | 90.0 | 4.57:1 | 14.85:1 |
| iris | 275.4° | 89.5 | 4.52:1 | 14.66:1 |
| lavender | 319.5° *(sampled)* | 89.3 | 4.52:1 | 14.57:1 |
| rose | 353.3° | 89.2 | 4.52:1 | 14.54:1 |

Lightness spans **1.2 L\*** across the whole family, and the five added hues are
**placed, not picked** — distributed into the arcs the three sampled hues leave,
greedily by widest current spacing, so the minimum separation between any two
members is maximised. The floor is asserted at 24°; the family achieves 33.8°.

Three specifics worth a reviewer's attention:

- **The arithmetic runs in OKLCH, and that is the decision that makes the table
  above possible.** HSL "lightness" is not perceptual: a family laid out at
  constant HSL L and S has a yellow that shouts and a blue that vanishes, which
  is exactly the uneven-weight failure §1.3 warns about, arrived at while
  believing the opposite.
- **No name in the family carries a state meaning.** `rose` and `sand` are
  colours. A `red` or a `grey` in this list would make an arbitrary category
  read as an alert or as disabled by its name alone, before any pixel is drawn.
- **Each tint's ink is derived per tint, not shared.** A single shared ink would
  hold today and break the first time a tint is added. The per-tint derivation
  makes the pairing hold by construction — including for members added later,
  which is the case that actually bites.

---

#### 4. The R1 type-family question: **resolved in the brief's favour**

research.md R1 flagged this as load-bearing and to be settled before any font
file was committed: *Rubik's published subsets are Latin, Latin-Extended,
Cyrillic, Cyrillic-Extended and Hebrew, and Arabic is not among them.*

**Inspected, and Arabic is there.** The shipped family carries an `arabic` subset
covering `U+0600–06FF`, `U+0750–077F`, `U+0870–08FF`, `U+FB50–FDFF` and
`U+FE70–FEFC` — the ranges FR-025 asks for — at ~17KB per weight, under SIL OFL
1.1, at four weights. R1's contingency (Rubik for Latin plus an Arabic companion,
declared as a divergence here) is **not taken**. Feature 001's Alexandria and
Readex Pro are retired from the surface.

**One type divergence remains, and it is a different one from the one R1
predicted.** `--font-numeric` stays **Vazirmatn**, so the brief's single family
becomes two. This is not a legibility rescue — Rubik's digits are good. It is a
refusal to re-open a settled requirement for no gain: FR-005's unambiguous-digit
clause was solved with Vazirmatn and is verified by `western-digits`, and the
numeric face sets the width of every figure on every screen, which is precisely
what `layout-shift.spec.ts` and `viewport-fit.spec.ts` assert the absence of
movement in. **Approve or reject it here.** If rejected, the change is one token
and a re-run of those two specs.

---

#### 5. Each register scale against Constitution XI

| | Till (XI-a) | Admin (XI-b) | Provenance |
|---|---|---|---|
| `--register-card-min` | **90px** | 98px | till: FR-013 floor · admin: the reference's card shorter side, measured |
| `--register-button-block` | **60px** | 40px | till: FR-013 floor · admin: reference measures 36px, raised to XI-b's figure |
| `--register-gutter` | 36px | 24px | admin: measured · till: 24 × (60 ÷ 40) |
| `--register-control-pad` | 16px | 12px | a quarter of each button block, to the spacing scale |
| `--register-text-step` | 1 | 0.875 | ratios, not measurements — stated as such |

The admin column is Constitution XI-b — *"the reference's density, applied
directly"* — and every figure in it is measured or is the Constitution's own.
The till column is **not**, and the plan is deliberate about why: XI-a says in as
many words that *"the reference's density is explicitly NOT applied here."* A
touch floor is a requirement, and `extracted-tokens.json` records each till
figure as `NOT extracted` with the reference figure it overrides beside it.
Recording a requirement as an observation would be a lie about where the number
came from, and it is the kind of lie that survives review.

The one figure that is neither measured nor a floor is the till gutter, and it is
derived rather than chosen: the reference's 24px scaled by the ratio between the
two registers' button floors, so density relaxes by exactly the factor the
controls grow.

---

#### 6. What this critique is NOT claiming

- **No component code has been written.** FR-037 blocks it until the status line
  above reads `APPROVED`, and the only `src/` files this pass touched are
  `theme.css`, `categoryTint.ts`, and `categoryStyle.ts`'s bridge — the token
  surface itself and the derivation that reads it.
- **The radii are unverified against the reference.** They are the brief's, and
  the first real check on them is the gate 2 comparison, where a 12px card sits
  beside the reference's card at the same size.
- **The shadow is specified, not observed.** The reference separates its planes
  by the fill step and a hairline; no shadow is measurable on either image. If
  the intent was no shadow at all, that is a one-token change and this is the
  moment to say so.

### Gate 2 critique — item card and till screen

Performed 2026-08-18, after Stories 2 and 3 and before submission. Constitution
XIII: the second pass critiques **divergence from the reference**, not
genericness. Generic is no longer a defect here; differing from `oreder.png`
without saying so is.

#### The card beside the reference's photographed card

The reference's card is a white rounded surface with a hairline and a very soft
shadow, carrying a **circular photograph**, a small muted category label, the
name, the price, and a `−  0  ⊕` control with the plus filled teal.

What was kept, deliberately, is the **composition**: the same disc, in the same
place, at the same relative size, with the same four bands under it. Only the
disc's FILL changes, which is the one thing exclusion X-3a licenses. The
alternative — dropping the disc and letting the tint fill the whole image area —
was rejected precisely because it would have converted one classified difference
into four unclassified ones (position, size, shape, and the card's proportions),
and X-3 explicitly does not cover the card's geometry.

**Where it diverges, and the argument for each:**

- **The drawing instead of a photograph** (X-3a). Resolved by normalised
  category NAME, never by hash — design decision D3. A wrong tint is cosmetic; a
  coffee cup on the grills category is not. The cost is coverage, and
  `default.svg` absorbs it: a covered plate, drawn in the same register, which
  the design plan requires to look deliberate because it will be seen often.
- **The name one step larger without a photograph** (X-3b). Two existing tokens,
  no new one — `--text-card-name` without, `--text-line` with.
- **The micro-label beside the disc rather than in the caption** (X-3c covers the
  label; the placement is mine). On its own caption row it ellipsised `مشويات`
  to `مش…`, because the price at its own step already takes over half a card at
  1366. The band beside a centred disc is space already paid for. It remains
  above the item name, which is what X-3c describes — but the approver should
  rule on the placement, not just the label.
- **Words where the reference has glyphs.** `أقل` / `أكثر`, not `−` / `⊕`.
  FR-020, FR-048 and SC-015 forbid an icon-only control outright. **No exclusion
  covers this** and none was added. The control keeps the reference's shape —
  quiet decrement, figure, accented increment — and only the labels differ.
- **The card is taller, and its controls larger.** Constitution XI-a: a 90px
  card floor, a 60px button floor, and the reference's density explicitly not
  applied at the till. `--size-card-block` was raised to 264px to hold that
  stack, which is a **change to a token approved at gate 1** and is called out
  as such below.

The judgement SC-008 actually asks for: a grid where two thirds of items carry
no photograph reads as intentional. It does, and the reason is structural rather
than aesthetic — every card has the same composition and differs only in what
fills one disc and by one type step, so a mixed grid is one grid rather than a
grid with holes. The capture interleaves the image-less cards rather than
grouping them, because grouping them would have been the easier picture.

#### The till screen beside `oreder.png`

The frame was already mirrored and already carried exactly one `data-register`
ancestor, so this pass was surface rather than structure.

Adopted from the reference: the chip row with its mint fill, teal edge and teal
count pill; the sidebar's mint active fill carrying the teal; the header and
sidebar sitting on the page ground separated by a hairline rather than by a
fill; the segmented payment pills; the teal primary action.

**Where it diverges, and the argument for each:**

- **The mirrored layout** (X-2a, X-2b, X-2c). Sidebar inline-start, order panel
  inline-end, logical properties throughout.
- **The totals block is subtotal, discount, total — and nothing else** (X-1a,
  X-1b, X-1c). No tax, tip, service charge, or donation line. FR-005/FR-006.
- **Exactly two payment methods** (X-1g, X-1h). Cash and bank transfer, each
  with a text label.
- **No table numbers, no order-status chips, no dine-in switch, no global
  search over orders** (X-1d, X-1e, X-1f, X-1i).
- **The order line keeps its category edge**, which the reference has no
  equivalent for. Retained rather than removed: it is one of the three
  appearances `ramp-single-source.spec.ts` asserts resolve through a single
  token, and it is how a cashier reconciles a panel line against the card they
  tapped. **Not covered by an exclusion.** Flagged.
- **The change window was brought onto the new palette in this pass**, though
  `ChangeDue` is nominally Story 4's file. It sits permanently on the golden
  screen rather than inside an interruption, and leaving it as feature 001's
  near-black plate would have meant submitting the golden screen for approval
  with one rectangle still belonging to the retired direction. The rest of the
  payment area — the keypad, the modals, the banners — is untouched and remains
  Story 4's work behind this gate.

#### The two things I would push back on if I were approving this

1. **`--size-card-block` changed after gate 1 approved the token surface.**
   236px → 264px, with its evidence entry rewritten from "retained from feature
   001" to a derivation from the card's own content stack. The card physically
   could not hold a disc, a two-line Arabic name, a price row and a 60px control
   in the old track — the disc collapsed to roughly 50px, which reads as a
   bullet rather than as an image area. It is a real change to an approved
   surface and it should be approved or rejected explicitly, not noticed later.
   The same applies to `--size-hairline`, added because §1.4's approved "one
   shadow paired with a hairline" had tokenised the hairline's colour but never
   its width.

2. **The frozen exclusion list cannot express the till's density.**
   `exclusions.md` says a density difference on a till screen is "a defect, not
   an exclusion", while Constitution XI-a *requires* the till to be less dense
   than the reference. Difference #9 in the Story 2 record is therefore mandated
   and unclassifiable at the same time. I did not amend the list — FR-034a
   forbids it and doing so to clear my own gate is the exact defeat the file
   warns about — so this needs a human ruling.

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
| 2 — Item card | `comparisons/story-2-comparison.md` | written 2026-08-18 |
| 3 — Till screen | `comparisons/story-3-comparison.md` | written 2026-08-18 |
| 4 — Service modals | `comparisons/story-4-comparison.md` | written 2026-08-18 |
| 5 — Admin screens | `comparisons/story-5-comparison.md` | written 2026-08-18 |
| 6 — Reports | `comparisons/story-6-comparison.md` | not started |
