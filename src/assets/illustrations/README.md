# Category illustrations (T038, FR-030, exclusion X-3a)

Nine SVGs: eight for the seeded categories, plus `default.svg` for every category
nobody anticipated. They fill the image area of a card that has no photograph.

Three rules hold across the set, and all three are load-bearing rather than
stylistic:

- **No text, in any language.** These are decorative, so they carry no string to
  localise and no string to translate wrongly (spec assumptions, FR-030). A
  glyph that spelled something would be an untranslated label on an Arabic
  screen.
- **One stroke register.** 64x64 viewBox, 3px stroke, round caps and joins, no
  fills. The set has to read as one family, because `tintForCategory` puts a
  different tint behind each one and the drawing is the only constant.
- **Drawn for a mask, not for a palette.** Every path is stroked opaque black.
  The colour comes from `mask-image` plus `background-color: currentColor` at
  the call site, so an illustration takes `--cat-ink` — the tint's own paired
  ink — and can never carry a colour that theme.css did not name (FR-007).

`src/lib/categoryIllustration.ts` resolves a normalised category NAME to one of
these, deliberately not a hash. See design decision D3: a wrong tint is
cosmetic, and a coffee cup on the grills category is not.
