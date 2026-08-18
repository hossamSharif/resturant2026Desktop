# Quickstart — Feature 003: Reference-Led Visual Redesign

Everything here runs on the existing toolchain. This feature adds no native
build step, because it changes nothing native.

---

## Prerequisites

```powershell
pnpm install
```

One new dev dependency, used only by the extraction script and shipped nowhere:

```powershell
pnpm add -D sharp
```

---

## The two blockers — run these first, in this order

Neither is optional and neither can be recovered later.

### 1. Capture the pre-redesign baseline (FR-031a–c)

**Before a single token changes.** Once the first token lands this is
unrecoverable.

```powershell
pnpm test:e2e -- tests/e2e/baseline-capture.spec.ts
```

Produces:

- `specs/003-visual-redesign/baseline/report-figures.json` — every figure the
  three reports produce, for a period with sales, an empty period, and a period
  in which every order was voided. Captured against feature 002's existing seeded
  fixture day (`tests/fixtures/seedDay.ts`) with **no new seed data**.
- `specs/003-visual-redesign/baseline/screenshots/` — every registered screen at
  1366×768 and 1920×1080.

Commit both. Then:

- The JSON is asserted for **exact equality** after the redesign (SC-009) and is
  **never regenerated** from the redesigned build.
- The screenshots are **human reference only**. No automated pixel comparison is
  ever run against them — the redesign changes every pixel by design (FR-031c).

### 2. Register the missing screens and record what fails (FR-033a)

Add the till screen and the cash payment screen to
`tests/e2e/helpers/screens.ts` — **before** their redesign, so the cross-cutting
checks run against them from the start. Then run the six checks:

```powershell
pnpm test:e2e -- tests/e2e/viewport-fit.spec.ts tests/e2e/touch-targets.spec.ts `
  tests/e2e/text-labels.spec.ts tests/e2e/western-digits.spec.ts `
  tests/e2e/focus-and-motion.spec.ts tests/e2e/rtl-logical.spec.ts
```

Record **every** failure in `specs/003-visual-redesign/registry-gap-defects.md`
as a visible checklist — do not fix them silently as they surface. FR-033b puts
the fixes in scope, but a fix folded into a redesign commit disappears, and the
list itself tells you what else the registry gap was hiding.

No failure is resolved by removing the screen from the registry, by exempting it
from a check, or by deferring it to a later feature.

---

## Extracting token values from the reference

```powershell
node scripts/extract-reference-tokens.mjs
```

Reads `design/reference/oreder.png` and `design/reference/manage.png`, samples the
named coordinates, and writes `design/reference/extracted-tokens.json`. Commit
the output — it is the evidence for FR-008 and Story 1's acceptance scenario 1,
and committing it is what makes the extraction auditable rather than asserted.

Re-running the script must reproduce the file byte-for-byte:

```powershell
node scripts/extract-reference-tokens.mjs
git diff --exit-code design/reference/extracted-tokens.json
```

A non-empty diff means the sampling is not deterministic, which means the
evidence is not evidence.

**Adding a token**: add its coordinate to the script's coordinate table, re-run,
then reference the emitted value from `src/styles/theme.css`. Never type a value
into `theme.css` that has no entry in the JSON. Geometry with no pixel colour —
radii, gutters, card proportions, type sizes — is measured from a crop at known
scale and recorded in the same file with its `method` string stating how it was
measured.

---

## Development

```powershell
pnpm dev              # Vite on http://localhost:1420
pnpm tauri dev        # The full shell — unchanged by this feature
```

---

## The checks

All three run inside `pnpm build`, and all three are extended by this feature:

```powershell
pnpm check:tokens     # hex/px/rem/radius/shadow literals under src/** outside theme.css
pnpm check:no-delete
pnpm build            # check:tokens + check:no-delete + eslint + tsc + vite build
```

`pnpm build` is where FR-017's "a physical property MUST fail the build" is
satisfied — the physical-direction rule is an ESLint **error**, extended to plain
CSS. A warning does not satisfy that clause.

`check-tokens.mjs`'s `ALLOWLIST` stays empty. The fix for a finding is always a
new named token in `theme.css`, never an allowlist entry.

Rust is untouched, but must still pass:

```powershell
cargo build --manifest-path src-tauri/Cargo.toml
cargo test  --manifest-path src-tauri/Cargo.toml
```

---

## Tests

```powershell
pnpm test             # Vitest — tint hash determinism, contrast re-derivation
pnpm test:e2e         # Playwright, projects 1366 and 1920
pnpm test:e2e --project=1366
```

Every existing test must pass (FR-032). Where a test asserts a size or colour the
redesign legitimately changes, **update the assertion to the new value** — never
delete it, never skip it (SC-010). Feature 001's category-ramp assertions are the
expected case here, not a regression.

### The mechanism-specific criteria

| Criterion | How it is verified |
|---|---|
| SC-005 | Bounding-box measurement of every till-register card and primary button, iterated from the screen registry. |
| SC-015 | Computed font size of the change-due figure, asserted greater than every other text element on the payment screen. |
| SC-007 | Playwright route interception, asserting zero outbound requests across a full session — which also proves the fonts are bundled. |
| SC-017 | Layout-shift measurement on data load, per screen. |
| SC-002a | Unit tests over the hash for determinism and family coverage, plus a test proving the same key yields the same tint after a reload. |
| SC-009 | Exact equality against the committed baseline JSON. |
| SC-003 | The build-blocking source check **and** a runtime scan over computed styles — two separate assertions. |

---

## Capturing a comparison (FR-034)

Per story, at the end of the story:

1. Capture the story's screens at **both** resolutions through the existing
   Playwright layer.
2. Place each beside the corresponding reference region — `oreder.png` for till
   screens, `manage.png` for admin screens. A screen with no direct counterpart
   is compared against the golden screen (the till screen) plus the nearest
   reference region.
3. Write `specs/003-visual-redesign/comparisons/story-N-comparison.md`, listing
   **every** observed difference in palette, radius, shadow, spacing, and type
   weight.
4. Classify each difference against `exclusions.md` **by ID** (`X-1c`, `X-2a`,
   `X-3b`, …). A difference with no matching ID is **unclassified**.
5. A story is not complete while any unclassified difference remains. The fix is
   to change the design or to escalate.

> `exclusions.md` is **frozen**. It was declared at Phase 1, before the first
> comparison. Appending to it to clear your own gate defeats the entire
> mechanism, and FR-034a forbids it.

---

## The two gates (FR-036, FR-037)

`design-plan-003.md` carries two status lines and only two.

1. **Gate 1 — token surface.** Palette with extraction evidence, tint family,
   radius and shadow scale, type scale, both register size scales. **Stop. Wait
   for human approval.** No component code until it reads `APPROVED`.
2. **Gate 2 — item card and till screen, jointly.** Approved as one pass. Neither
   propagates to any other screen before the joint status reads `APPROVED`.

Stories 4, 5, and 6 carry **no** gate. They inherit the approved token surface,
the approved item card, and the approved golden screen, and are bound only by the
FR-034 comparison above.

Before any task that creates or reshapes UI, load the `frontend-design` skill
(FR-035, Constitution XIII). Its second pass critiques **divergence from the
reference**, not genericness — generic is no longer a defect; differing from the
reference is.
