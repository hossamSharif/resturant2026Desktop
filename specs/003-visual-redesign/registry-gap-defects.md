# Registry-gap defects — Feature 003

What the six cross-cutting checks report against the two screens that were never
registered, run **before** their redesign (T006, FR-033a, FR-033b), plus what the
escalated enforcement layers report against the current pre-redesign source
(T012).

Both lists are recorded here rather than fixed as they surface. A fix folded into
a redesign commit disappears, and the size of each list is itself the finding.

---

## §1 — The screen-registry gap (T006, FR-033a)

**Screens added to `tests/e2e/helpers/screens.ts` at T005**: `till`,
`cash-payment`.

**Checks run**: `viewport-fit-002`, `touch-targets-002`, `text-labels`,
`western-digits-002`, `focus-and-motion-002`, `rtl-logical` — the six that
iterate the registry. (The unsuffixed `viewport-fit`, `touch-targets`,
`western-digits` and `focus-and-motion` specs are feature 001's fixed-screen
versions and do not read the registry; the `-002` specs are the registry-driven
ones.)

**Command**:

```powershell
pnpm test:e2e tests/e2e/viewport-fit-002.spec.ts tests/e2e/touch-targets-002.spec.ts `
  tests/e2e/text-labels.spec.ts tests/e2e/western-digits-002.spec.ts `
  tests/e2e/focus-and-motion-002.spec.ts tests/e2e/rtl-logical.spec.ts
```

**Result**: `1160 passed`, both viewport projects, zero failures.

### Defects

- [x] **None.** Every check passes against `till` and against `cash-payment` at
      both 1366×768 and 1920×1080.

### What that means, and what it does not

It does **not** mean the registry gap was harmless. It means the two screens
happened to be correct on all six axes at the moment they were finally measured,
which nothing had ever established before T005 and which nothing would have
caught had it stopped being true. The gap was a gap in *evidence*, and this run
is the first evidence there has ever been.

Twelve of the sixteen checks below now cover them for the first time:

| Check | `till` | `cash-payment` |
|---|---|---|
| Tab reaches every element and every one shows a ring | pass | pass |
| Nothing animates under `prefers-reduced-motion: reduce` | pass | pass |
| Nothing animates at rest | pass | pass |
| The frame does not move after it is ready | pass | pass |
| Nothing runs LTR but the sanctioned islands | pass | pass |
| No computed box carries a physical inset | pass | pass |
| The frame's start edge is the RTL start edge | pass | pass |
| No icon-only control | pass | pass |
| Every control clears the action floor | pass | pass |
| Every keypad key and card clears its own floor | pass | pass |
| No numeric value typed anywhere but the keypad | pass | pass |
| Fits the viewport on the inline axis | pass | pass |
| Every digit is Western Arabic | pass | pass |
| No monetary figure carries a decimal separator | pass | pass |
| Every mixed numeric run is declared LTR | pass | pass |
| The keypad offers no separator key | pass | pass |

**T059 therefore has nothing to close from this section.** That is the honest
outcome and it is not an invitation to relax the rule: no failure appearing in a
later run may be resolved by removing a screen from the registry, exempting it
from a check, or deferring it to a later feature (FR-033b, SC-012b).

---

## §2 — The enforcement-escalation inventory (T012, FR-007, FR-017)

What T009–T011 report against the pre-redesign source, once radius literals,
shadow literals, and physical directional properties in plain CSS are all
build-blocking.

**Command**: `pnpm build`

**Result**: `check:tokens — 69 file(s) scanned, 0 hardcoded values`, ESLint
clean, `tsc -b` clean, `vite build` succeeded.

### Violations

- [x] **None.** Features 001 and 002 left no radius literal, no shadow literal,
      and no physical directional property behind — including in `theme.css`,
      which the new CSS scan does **not** exempt.

### Proving the checks are not dead

A check that finds nothing and a check that cannot find anything produce the
same output, and this section would be worthless if it could not tell them
apart. So each new pattern was fired deliberately, against a probe file added
to `src/` and removed immediately afterwards:

| Injected | Caught by | Message |
|---|---|---|
| `borderRadius: '50%'` | `check:tokens` radius literal | names `--radius-card` / `--radius-control` / `--radius-pill` |
| `boxShadow: '0 1px 2px rgba(0,0,0,.06)'` | `check:tokens` shadow literal | names `--shadow-soft` / `--shadow-soft-lg` |
| `rounded-[12px]`, `shadow-[0_1px_2px_#0001]` | ESLint `no-arbitrary-value` | error |
| `margin-left:` in a `.css` file | `check:tokens` physical CSS property | error, exit 1 |
| `border-top-left-radius:` in a `.css` file | `check:tokens` physical corner radius | error, exit 1 |
| `left: 0` in a `.css` file | `check:tokens` physical inset | error, exit 1 |
| `text-align: right` in a `.css` file | `check:tokens` physical alignment | error, exit 1 |
| `marginLeft` in a style object | ESLint `no-physical-direction` | error |
| `padding-right` in a template literal | ESLint `no-physical-direction` | error |

And the two forms that must **not** fire, because a false positive is how a
rule gets disabled: `boxShadow: 'var(--shadow-soft)'` and `boxShadow: 'none'`
both pass.

### Two things worth writing down

1. **T010 required no change.** The arbitrary-value rule matches the utility
   name as `[a-zA-Z][\w-]*`, not as an enumeration, so `rounded-[…]` and
   `shadow-[…]` were already covered by construction. That was verified against
   real strings rather than inferred from reading the pattern, and the finding
   is recorded in `eslint.config.js` beside the rule.

2. **The CSS half of T011 lives in `check-tokens.mjs`, not `eslint.config.js`.**
   The task names the ESLint config, but this config has no CSS parser and every
   `.css` file sits in its `ignores` list; wiring one in is a dependency a
   frontend-only feature does not need for what is a regex in either layer.
   `check-tokens.mjs` already walks every `.css` file under `src/` and already
   fails `pnpm build`, so FR-017's "MUST fail the build" holds unchanged — and
   unlike the value patterns, the physical-direction scan does **not** exempt
   `theme.css`. The ESLint pattern was widened to the same set in the same
   change, so a physical property is caught in a stylesheet and in a template
   literal alike.
