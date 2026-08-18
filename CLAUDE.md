<!-- SPECKIT START -->
For additional context about technologies to be used, project structure,
shell commands, and other important information, read the current plan:
`specs/003-visual-redesign/plan.md`

Supporting artifacts for the active feature:

- `specs/003-visual-redesign/research.md` — the Rubik licence and Arabic-coverage
  question, the `sharp` pixel-sampling approach, the shadcn token aliasing, and
  the Radix `DirectionProvider`
- `specs/003-visual-redesign/design-plan-003.md` — **two Article XIII gates and
  only two**: the token surface, and the image-less item card together with the
  till screen approved as one pass. No component code for a gated pass may be
  written until that pass's status line reads APPROVED
- `specs/003-visual-redesign/exclusions.md` — the **frozen** FR-034a list. Every
  comparison classifies each observed difference against an ID here; an
  unclassified difference blocks the story. Appending to this file to clear a
  gate defeats the mechanism and is forbidden
- `specs/003-visual-redesign/contracts/tokens.md` — the binding token surface,
  superseding feature 001's. Shared values in `@theme`; register-varying values
  as plain custom properties under `[data-register]`
- `specs/003-visual-redesign/quickstart.md` — the two blockers that precede
  everything (the pre-redesign baseline, then the screen-registry additions), the
  extraction script, the checks, and the comparison capture

Feature 003 is **frontend-only**. A task that touches `src-tauri` for any reason
other than a bundled font or illustration asset is out of scope. No migration, no
schema change, no command signature change (FR-002, FR-003, SC-011).

Five rules that are easy to break and are enforced mechanically:

- Money goes through `formatSDG` / the single LTR-isolating primitive only. One
  minor unit is one whole pound. The comma is a thousands separator; there is no
  decimal separator anywhere.
- Logical directional properties only. A physical property must **fail the
  build**, not warn — and `tests/e2e/rtl-logical.spec.ts` plus a runtime scan
  over computed styles assert the same thing on the rendered page.
- `@tauri-apps/api` is imported by `src/lib/ipc.ts` and nothing else.
- A numeral runs LTR inside the one LTR-isolating primitive and nowhere else.
- Token values are **extracted, not estimated**. A value in `theme.css` with no
  entry in `design/reference/extracted-tokens.json` violates FR-008.

**Adding a screen means adding one entry to `tests/e2e/helpers/screens.ts`.** That
file is the single enumeration of every screen, and the six cross-cutting specs
(viewport fit, touch targets, text labels, Western digits, focus and motion, RTL)
all iterate it. A screen not in the registry is a screen nothing is checked
against.

Features 001 (`specs/001-design-system-till-shell/`) and 002
(`specs/002-pos-core-operations/`) are complete. Feature 001's `design-plan.md`
revision 2 and its `contracts/tokens.md` are **superseded** by this feature's
design plan and token contract.

`.specify/memory/constitution.md` v1.2.0 governs, and `design-brief.md` v2 in the
repository root — carrying the reference at `design/reference/oreder.png` and
`design/reference/manage.png` — is the binding design brief.
<!-- SPECKIT END -->
