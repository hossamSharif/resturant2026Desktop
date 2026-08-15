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

## Alexandria

- **Role**: `--font-display` — card fallback names, panel title, category tab labels, nav rail labels, header wordmark
- **Copyright**: Copyright 2022 The Alexandria Project Authors (https://github.com/Gue3bara/Alexandria)
- **Licence**: SIL Open Font License, Version 1.1
- **Upstream**: https://github.com/Gue3bara/Alexandria
- **Bundled at**: `src/assets/fonts/alexandria/`
- **Licence text**: `src/assets/fonts/alexandria/OFL.txt`
- **Files**: `arabic` and `latin` subsets at weights 600, 700 (`woff2`)

## Readex Pro

- **Role**: `--font-body` — labels, line item names, all running text
- **Copyright**: Copyright 2019 The Readex Pro Project Authors (https://github.com/ThomasJockin/readexpro)
- **Licence**: SIL Open Font License, Version 1.1
- **Upstream**: https://github.com/ThomasJockin/readexpro
- **Bundled at**: `src/assets/fonts/readex-pro/`
- **Licence text**: `src/assets/fonts/readex-pro/OFL.txt`
- **Files**: `arabic` and `latin` subsets at weights 400, 500, 600 (`woff2`)

## Vazirmatn

- **Role**: `--font-numeric` — every digit on the screen
- **Copyright**: Copyright 2015 The Vazirmatn Project Authors (https://github.com/rastikerdar/vazirmatn)
- **Licence**: SIL Open Font License, Version 1.1
- **Upstream**: https://github.com/rastikerdar/vazirmatn
- **Bundled at**: `src/assets/fonts/vazirmatn/`
- **Licence text**: `src/assets/fonts/vazirmatn/OFL.txt`
- **Files**: `arabic` and `latin` subsets at weights 400, 500, 600, 700 (`woff2`)

---

## Provenance of the bundled subset files

The `woff2` subsets were taken from the Fontsource distributions of the three
upstream projects — `@fontsource/alexandria`, `@fontsource/readex-pro`, and
`@fontsource/vazirmatn` — which republish the upstream fonts unmodified under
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
