# Phase 0 Research — Reference-Led Visual Redesign

**Feature**: `003-visual-redesign` | **Date**: 2026-08-18

Four questions stood between the spec and a buildable plan. None of them is a
technology choice — the stack is fixed by Constitution Principle I and the
Additional Constraints section. All four are about *how* a spec clause becomes
something a build can fail on.

---

## R1 — Rubik: licence, subsetting, and Arabic coverage

**Decision**: Adopt Rubik as the type family, self-hosted as subset `woff2`,
under SIL Open Font License 1.1 — the same licence and the same self-hosting
pattern feature 001 already established for Alexandria, Readex Pro, and
Vazirmatn. `OFL.txt` is committed beside the `woff2` files and
`THIRD-PARTY-LICENSES.md` gains the entry, exactly as the three existing families
do.

**Rationale**: `design-brief.md` line 104 names Rubik and the spec's assumptions
state that no alternative family is evaluated. SIL OFL 1.1 permits
redistribution, including bundling inside a desktop application, provided the
font is not sold on its own and the licence text travels with it — both of which
the existing pattern already satisfies. FR-025's `tabular-nums` requirement is
met by Rubik's `tnum` feature, applied at the money-rendering boundary rather
than globally, so running Arabic text keeps proportional figures.

**Open verification, and it is load-bearing** — this must be settled before any
font file is committed, not after:

> **Rubik's published subsets are Latin, Latin-Extended, Cyrillic,
> Cyrillic-Extended, and Hebrew. Arabic is not among them.** Before committing
> the files, inspect the actual `woff2` unicode coverage for the Arabic ranges
> `U+0600–06FF`, `U+0750–077F`, `U+08A0–08FF`, and `U+FB50–FDFF`.

If Arabic coverage is genuinely absent, the resolution is **not** to ship a font
that falls back to a system face for the primary language. Constitution Principle
X ("the Arabic font is bundled with the app, never inherited from the operating
system") and FR-025 ("full Arabic coverage") are binding requirements; the
brief's naming of one family is a design preference. The compliant resolution is:

- Rubik covers Latin and the numerals — which is where FR-018 and FR-025 put it
  anyway, since every amount, time, and reference number runs LTR in Western
  Arabic digits.
- An Arabic companion in the same register — a geometric, low-contrast,
  generously-countered sans — carries the Arabic text. Feature 001's Readex Pro
  was chosen for exactly that property and is already bundled, subset, and
  licence-cleared, which makes it the first candidate rather than a new
  evaluation.
- The pairing is recorded in `design-plan-003.md` as a **declared divergence from
  the brief**, argued in the gate-1 critique, and approved (or rejected) at gate 1
  along with the rest of the token surface. It is not folded in silently.

`--font-*` token names stay stable through either outcome, so nothing downstream
of `contracts/tokens.md` depends on which way this resolves.

**Alternatives considered**:

- *Shipping Rubik alone and letting Arabic fall back to WebView2's default* —
  rejected outright. It violates Principle X, and on the target machine the
  fallback face is not under our control, so every measured box on every screen
  would depend on the client's Windows font set.
- *Subsetting by observed glyph set rather than by unicode range* — rejected. The
  client creates category and item names we have never seen; a coverage subset
  built from today's strings breaks on tomorrow's data. Range subsetting is what
  feature 001 does and it stays.
- *Variable font instead of static weights* — rejected. Feature 001 ships
  discrete weights with `font-display: block` specifically so no reflow occurs on
  face swap (SC-017, zero layout shift). A variable font adds file size for axes
  the token surface does not use.

---

## R2 — Extracting token values mechanically

**Decision**: A committed Node script, `scripts/extract-reference-tokens.mjs`,
using `sharp` (dev dependency only — it ships nothing), samples named pixel
coordinates from `design/reference/oreder.png` and `design/reference/manage.png`
and emits `design/reference/extracted-tokens.json`. Each entry records the value,
the source image, and the coordinate it came from:

```json
{
  "surface":        { "value": "#F7F9F8", "source": "oreder.png",  "at": [640, 40],  "method": "pixel" },
  "primary-tint":   { "value": "#E4F5F2", "source": "oreder.png",  "at": [96, 214],  "method": "pixel" },
  "radius-card":    { "value": "12px",    "source": "oreder.png",  "at": [[512,300],[560,300]],
                      "method": "corner-arc measured from crop at 1× scale; first fully-opaque\n                      pixel on each axis" }
}
```

**Rationale**: FR-008 requires token values to be sampled or measured from the
reference, not estimated. An instruction alone does not achieve that — "read it
from the image" and "guessed it while looking at the image" produce
identical-looking commits, and neither the diff nor the reviewer can tell them
apart. A committed script plus a committed output makes the extraction
reproducible and auditable: anyone can re-run it and get the same numbers. That
file is the input to the token definitions and the evidence for Story 1's
acceptance scenario 1.

Geometry that cannot be sampled by pixel colour — radii, gutters, card
proportions, type sizes — is measured from cropped regions at known scale and
recorded in the same file with its `method` string stating how. A measured value
with its method written down is auditable; a measured value without one is
indistinguishable from a guess, which is the exact failure FR-008 exists to
prevent.

**Alternatives considered**:

- *A colour picker used by hand, values pasted into `theme.css`* — rejected. It
  satisfies the letter of FR-008 on the day it is done and leaves no evidence
  afterwards. Re-deriving a value six weeks later means re-picking by hand.
- *Committing only the JSON, with the script left uncommitted* — rejected. The
  JSON is then an assertion rather than an artifact; nobody can re-run it.
- *Deriving the palette algorithmically (k-means over the reference)* — rejected.
  It finds the frequent colours, not the *semantic* ones; the alert red appears
  on a few hundred pixels and would be dropped, while the photography's browns
  would dominate.

---

## R3 — shadcn/ui without a second token system

**Decision**: Where a shadcn/ui component is adopted under FR-028, its generated
theme block is deleted and its CSS variables are **aliased onto** the existing
token names in `src/styles/theme.css`:

```css
/* shadcn/Radix compatibility shims — aliases, not definitions.
   Every right-hand side is an existing token. Nothing new is defined here. */
--background: var(--color-surface);
--foreground: var(--color-ink);
--card:       var(--color-surface-raised);
--primary:    var(--color-accent);
--muted:      var(--color-ink-muted);
--radius:     var(--radius-card);
```

**Rationale**: FR-029 requires any primitive library to consume the existing
token system, forbids its default theme from surviving, and forbids a parallel
token system. shadcn/ui installs its own `--background`, `--primary`, `--radius`,
`--muted` into the stylesheet as *definitions with values*. Left alone those
values are a second token system that looks like a first one, and the spec's edge
case is explicit: two token systems is worse than none. Aliasing keeps one
source of truth — a value changed in `@theme` moves the primitives with it — and
`check-tokens.mjs` keeps working unchanged, because the alias block contains
`var()` references and no literals.

The shims live in `theme.css` beside the tokens they alias, not in a separate
file. A compatibility layer in its own file is a compatibility layer nobody
reads, and the next person to add a shadcn component adds a definition instead of
an alias.

**Alternatives considered**:

- *Keeping shadcn's variables and mapping the app's tokens onto them* — rejected;
  it inverts the ownership. `contracts/tokens.md` is the binding contract
  (FR-011), so it must be the definition side.
- *Copying the primitives' source and stripping the theme by hand* — rejected
  under FR-027/FR-028; it turns "restyle" into "fork", and the fork stops
  receiving upstream accessibility fixes.
- *Writing dialog, select, tabs, popover, and toast from scratch* — rejected.
  Focus trapping, portal layering, typeahead, and escape/dismiss semantics are
  exactly the behaviour FR-028 permits a primitive for.

---

## R4 — Radix `DirectionProvider`

**Decision**: Wrap the application tree in Radix's `DirectionProvider` with
`dir="rtl"`, mounted in `App.tsx` above the register wrapper.

**Rationale**: Radix primitives default to LTR and read direction from their own
React context, **not** from the `dir` attribute on the document root. Without the
provider, menus, selects, popovers, and tabs align their content to the wrong
inline edge, animate from the wrong side, and invert arrow-key navigation — and
none of that shows up in the source check for physical properties, because Radix
computes it at runtime. It would surface as SC-003's runtime scan finding
physical offsets on a page whose source is clean, or worse, as a bug the client
reports and nobody can reproduce.

The provider goes above the register wrapper so that direction and register are
both single-point decisions on the same subtree, which is what makes FR-012
assertable from the screen registry.

**Alternatives considered**:

- *Relying on `<html dir="rtl">` alone* — rejected; it is exactly the failure
  above. It works for plain CSS logical properties and not for Radix's
  JS-computed placement.
- *Passing `dir="rtl"` to each primitive individually* — rejected; it is the same
  decision written N times, and the N+1st component is where it gets forgotten.

---

## Resolved: no NEEDS CLARIFICATION remains

The spec's 2026-08-18 clarification session settled tint derivation, baseline
capture, gate granularity, difference classification, and the newly-registered-
screen failure policy. R1–R4 settle the remaining technical unknowns. R1 carries
one **verification obligation** into implementation (Rubik's Arabic coverage);
its decision rule is stated above, so it blocks no planning and resolves inside
gate 1 either way.
