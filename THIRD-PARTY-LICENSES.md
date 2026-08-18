# Third-Party Licences

This application bundles and redistributes the following third-party font
software. Each family is self-hosted under `src/assets/fonts/<family>/` as
`woff2` subsets, alongside an unmodified copy of its licence as `OFL.txt`.

Nothing here is fetched at runtime. Constitution Principle I forbids any
network dependency, and the terminal runs permanently offline — there is no
CDN link and no Google Fonts `<link>` anywhere in this repository.

## Licence basis for redistribution

All three families are licensed under the **SIL Open Font License, Version 1.1**.
OFL 1.1 §2 permits Original or Modified Versions of the Font Software to be
"bundled, redistributed and/or sold with any software", provided the copyright
notice and licence text travel with each copy. Bundling inside a desktop
application is exactly that case.

The only OFL prohibition — selling the Font Software by itself — does not apply
here. No Reserved Font Names are used, so the subset files keep their original
family names (OFL 1.1 §5).

The full licence text is committed with each family rather than referenced, and
is reproduced in `src/assets/fonts/<family>/OFL.txt`.

---

## Rubik

- **Role**: `--font-display` and `--font-body` — headings, card names, panel titles, nav labels, labels, line item names, all running text
- **Copyright**: Copyright 2015 The Rubik Project Authors (https://github.com/googlefonts/rubik)
- **Licence**: SIL Open Font License, Version 1.1
- **Upstream**: https://github.com/googlefonts/rubik
- **Bundled at**: `src/assets/fonts/rubik/`
- **Licence text**: `src/assets/fonts/rubik/OFL.txt`
- **Files**: `arabic` and `latin` subsets at weights 400, 500, 600, 700 (`woff2`)

> **Arabic coverage was verified before these files were committed**, and it was
> not a formality. Rubik's *published* subset list is Latin, Latin-Extended,
> Cyrillic, Cyrillic-Extended and Hebrew — Arabic is not on it — and
> `specs/003-visual-redesign/research.md` R1 made settling that a precondition
> of adopting the family at all, because Constitution Principle X forbids
> inheriting the Arabic face from the operating system. The shipped `woff2`
> carries an `arabic` subset covering `U+0600–06FF`, `U+0750–077F`,
> `U+0870–08FF`, `U+FB50–FDFF` and `U+FE70–FEFC` at ~17KB per weight, so the
> family was adopted as the brief names it.

## Alexandria

> **Retired 2026-08-18** (feature 003). No `@font-face` declaration loads it any
> longer — Rubik carries display and body alike. The files and this entry are
> retained pending the Gate 1 approval that adopts Rubik; if that gate rejects
> the family, the retirement is reverted rather than re-derived. They are not
> bundled into the build: Vite emits only referenced assets.

- **Role**: *(retired)* was `--font-display` — card fallback names, panel title, category tab labels, nav rail labels, header wordmark
- **Copyright**: Copyright 2022 The Alexandria Project Authors (https://github.com/Gue3bara/Alexandria)
- **Licence**: SIL Open Font License, Version 1.1
- **Upstream**: https://github.com/Gue3bara/Alexandria
- **Bundled at**: `src/assets/fonts/alexandria/`
- **Licence text**: `src/assets/fonts/alexandria/OFL.txt`
- **Files**: `arabic` and `latin` subsets at weights 600, 700 (`woff2`)

## Readex Pro

> **Retired 2026-08-18** (feature 003), on the same terms as Alexandria above.
> Named in research.md R1 as the Arabic companion Rubik would have needed if its
> Arabic coverage had proved absent. It did not, so the companion is not used.

- **Role**: *(retired)* was `--font-body` — labels, line item names, all running text
- **Copyright**: Copyright 2019 The Readex Pro Project Authors (https://github.com/ThomasJockin/readexpro)
- **Licence**: SIL Open Font License, Version 1.1
- **Upstream**: https://github.com/ThomasJockin/readexpro
- **Bundled at**: `src/assets/fonts/readex-pro/`
- **Licence text**: `src/assets/fonts/readex-pro/OFL.txt`
- **Files**: `arabic` and `latin` subsets at weights 400, 500, 600 (`woff2`)

## Vazirmatn

- **Role**: `--font-numeric` — every digit on the screen. **Retained** across
  feature 003's redesign as a declared divergence from `design-brief.md`, which
  names Rubik alone: FR-005's unambiguous-digit requirement is settled and
  verified against this face, and the numeric family sets the width of every
  figure on every screen.
- **Copyright**: Copyright 2015 The Vazirmatn Project Authors (https://github.com/rastikerdar/vazirmatn)
- **Licence**: SIL Open Font License, Version 1.1
- **Upstream**: https://github.com/rastikerdar/vazirmatn
- **Bundled at**: `src/assets/fonts/vazirmatn/`
- **Licence text**: `src/assets/fonts/vazirmatn/OFL.txt`
- **Files**: `arabic` and `latin` subsets at weights 400, 500, 600, 700 (`woff2`)

---

## Provenance of the bundled subset files

The `woff2` subsets were taken from the Fontsource distributions of the three
upstream projects — `@fontsource/rubik`, `@fontsource/alexandria`,
`@fontsource/readex-pro`, and `@fontsource/vazirmatn` — which republish the
upstream fonts unmodified under
the same OFL 1.1 licence. The packages were used as an offline-friendly
transport only and are **not** dependencies of this application; the files are
committed to this repository and served from it.

> **Families replaced 2026-08-15** (`design-plan.md` revision 2 §6.13). The
> display face was **Reem Kufi** (Copyright 2015-2022 The Reem Kufi Project
> Authors) and the body face was **IBM Plex Sans Arabic** (Copyright 2019 IBM
> Corp.). Both were removed from the tree along with their licence texts, since
> nothing in the application loads them any longer and OFL 1.1 §2's obligation
> attaches to redistribution. Recorded here so the removal is auditable rather
> than silent. Vazirmatn is unchanged.

Each family's Unicode subset ranges are recorded beside its files as
`unicode-ranges.json`, so the `@font-face` declarations (T025) can be written
without a network round trip.

**Both subsets are required per family.** The `arabic` subset carries the item
names, category names, and the `ج.س` currency marker; the `latin` subset carries
the Western Arabic digits and the comma thousands separator that every amount on
this screen is rendered in (FR-005a, FR-012a).
