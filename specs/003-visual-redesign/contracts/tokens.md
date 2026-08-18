# Contract — Token Surface (Feature 003)

**Feature**: `003-visual-redesign`
**Supersedes**: `specs/001-design-system-till-shell/contracts/tokens.md`, which it
replaces as the binding token contract per FR-011.

This feature exposes no HTTP API, no CLI, and no Rust command — FR-002 and FR-003
forbid all three. Its one external interface is the **token surface**: the set of
named values every screen inherits. This document is that contract — the token
*names* and their meanings. The *values* are decided in `design-plan-003.md`
behind the FR-036 gate 1 approval, extracted from the reference by
`scripts/extract-reference-tokens.mjs` (FR-008), and written exactly once, in
`src/styles/theme.css`.

Consumers reference these names. Nothing else. A component that hardcodes a
colour, font size, radius, shadow, or spacing value breaks this contract, and
`scripts/check-tokens.mjs` fails the build when one does.

---

## Stability rules

Carried forward from feature 001, with two additions.

- **Names are the contract; values are not.** Changing a value is a design change
  and requires no consumer edit. Renaming or removing a token is a breaking
  change to every consumer.
- **Category tints are addressed by semantic name, never by index** (FR-010).
  `--color-tint-mint`, never `--color-tint-1`. Index naming is how that rule gets
  broken six weeks after it is written. Hash-modulo *selection* over the ordered
  name list is not index addressing — the selection is arithmetic, the names stay
  semantic.
- **Tailwind's default palette and default type scale are not part of this
  contract** and must not be used.
- **NEW — register-varying values are not `@theme` tokens.** They are plain CSS
  custom properties under `[data-register]`. A value that varies by register must
  not be lifted into `@theme`, and a value that does not vary must not be pushed
  down into the register blocks. The split is the contract.
- **NEW — third-party variables are aliases, never definitions.** A primitive
  library's variables (`--background`, `--primary`, `--radius`, `--muted`) are
  aliased onto tokens defined here. A definition with a literal value on the
  right-hand side is a second token system and violates FR-029.

---

## §1 — Shared tokens (`@theme`)

Identical in both registers. FR-009: the registers share one identical set of
colour, radius, shadow, and type tokens, differing only in size and density.

### §1.1 — Core palette

| Token | Meaning |
|---|---|
| `--color-surface` | The screen ground. The reference's near-white. |
| `--color-surface-raised` | Cards and panels sitting above the ground. |
| `--color-ink` | Primary text. Clears WCAG AA on both surfaces at body size. |
| `--color-ink-muted` | Secondary text, micro-labels, inactive states. |
| `--color-accent` | The reference's teal. Primary actions, active chip counts, the admin add-new plus. |
| `--color-primary-tint` | The reference's mint. Active sidebar item, active category chip fill. |
| `--color-alert` | Destructive and variance states. Voids, short drawer, refusals. |
| `--color-hairline` | The 1px border paired with the single shadow. |

### §1.2 — Category tint family

Semantically named, extended from the reference's mint / peach / lavender in the
same hue-and-saturation register. Every tint carries a paired ink token, and every
pairing clears WCAG AA — re-derived from `theme.css` by the contrast unit test,
never asserted by hand.

| Token | Meaning |
|---|---|
| `--color-tint-<name>` | A category tint fill. `<name>` is semantic (`mint`, `peach`, `lavender`, …). |
| `--color-tint-<name>-ink` | The text and illustration colour on that tint. |

**Selected, never stored.** `src/lib/categoryTint.ts` derives the tint at render
time from the category's existing primary key by an in-repo FNV-1a hash modulo
the ordered name list (FR-010a). Nothing is persisted, no column exists, and the
same key yields the same tint across sessions, restarts, and machines (SC-002a).
The derivation must not depend on creation order, sort position, or category name.

**Family design constraint**: assignment is arbitrary with respect to meaning, so
every tint must read acceptably behind any category name. This is a constraint on
the *contract*, not only on the palette: a tint added later that fails it breaks
every category that happens to hash to it.

### §1.3 — Radius

| Token | Meaning |
|---|---|
| `--radius-card` | Cards, panels, modal surfaces. ~12px per the brief. |
| `--radius-control` | Buttons, inputs, chips with square ends. ~8px. |
| `--radius-pill` | Fully rounded — segmented payment row, count badges. |

### §1.4 — Elevation

| Token | Meaning |
|---|---|
| `--shadow-soft` | **The** shadow. Very soft, low opacity, short offset, paired with `--color-hairline`. |
| `--shadow-soft-lg` | The same shadow at a larger size, for modals only. |

**These two are the whole elevation vocabulary.** No third value, and no second
elevation *level* — `--shadow-soft-lg` is a size of the same shadow, not a step
above it (Story 4 scenario 4).

### §1.5 — Type

| Token | Meaning |
|---|---|
| `--font-display` | Headings, card names, panel titles, nav labels. |
| `--font-body` | Labels, line items, running text. |
| `--font-numeric` | Amounts, times, reference numbers. Carries `tabular-nums`. |
| `--text-<role>` | A base type step, named by role (`--text-card-name`, `--text-total`, …). |
| `--text-<role>--line-height` | Its paired line height. |

Families are self-hosted, subset `woff2`, bundled, with full Arabic coverage
(FR-025, Constitution X). The type family decision — including the R1 divergence
if Rubik's Arabic coverage proves absent — is settled at gate 1. **These names are
stable regardless of which families back them.**

### §1.6 — Spacing

| Token | Meaning |
|---|---|
| `--space-1` … `--space-8` | The spacing scale. |
| `--spacing-N` | Tailwind's spacing bridge, aliased to `--space-N`. |

### §1.7 — Motion and focus

| Token | Meaning |
|---|---|
| `--motion-*` | Durations. Every one suppressed under `prefers-reduced-motion` (FR-023). |
| `--focus-ring-color` / `--focus-ring-width` / `--focus-ring-offset` | The visible keyboard focus indicator, on every interactive control (FR-022). |

### §1.8 — Print

| Token | Meaning |
|---|---|
| `--print-paper` / `--print-ink` | The receipt canvas. **Unchanged by this feature** — it renders to thermal paper, not to the screen token surface. |

---

## §2 — Register-varying properties (`[data-register]`)

Plain CSS custom properties, redefined under `[data-register="till"]` and
`[data-register="admin"]` on a layout wrapper. **Not** `@theme` tokens — they
generate no utilities and are consumed only through `var()`.

| Property | Till (XI-a) | Admin (XI-b) |
|---|---|---|
| `--register-card-min` | ≥ 90px on the shorter side (FR-013) | compact, reference density |
| `--register-button-block` | ≥ 60px primary action height (FR-013) | ~40px (FR-016) |
| `--register-gutter` | generous | the reference's density directly |
| `--register-text-step` | the till step of the type scale | the admin step |
| `--register-control-pad` | generous | dense |

**Contract rules**:

- A component **must not** branch on register. It reads `var(--register-*)`; the
  wrapper decides. One component serves both registers.
- Every registered screen has **exactly one** `data-register` ancestor (FR-012).
  A screen in doubt is a till screen.
- A new register-varying property is added to **both** blocks in the same change.
  A property defined in one block only is a contract violation that surfaces as
  an inherited value from the wrong register.

---

## §3 — Compatibility aliases

Where a primitive library is adopted under FR-028, its variables are aliased onto
tokens defined above, in `theme.css`, beside them:

```css
--background: var(--color-surface);
--foreground: var(--color-ink);
--card:       var(--color-surface-raised);
--primary:    var(--color-accent);
--muted:      var(--color-ink-muted);
--radius:     var(--radius-card);
```

Every right-hand side is an existing token. A literal on the right-hand side is a
second token system and fails FR-029 — and `check-tokens.mjs` catches it, because
the alias block is inside the one file the check exempts only for *definitions*
listed in this contract.

---

## §4 — Enforcement

Three layers, all inside `pnpm build`, all extended by this feature:

1. **ESLint arbitrary-value rule** — `text-[14px]`, `bg-[#fff]`, and now
   `rounded-[12px]` and `shadow-[…]`. Feature 001's version did not cover radius
   and shadow (FR-007, SC-002).
2. **ESLint physical-direction rule** — extended to plain CSS, and **build-
   blocking**. FR-017 requires a physical property to fail the build; a warning
   does not satisfy that clause.
3. **`scripts/check-tokens.mjs`** — hex, px, and rem literals under `src/**`
   outside `theme.css`, extended to radius and shadow literals. `ALLOWLIST` stays
   empty; the fix for a finding is always a new named token, never an entry.

Two runtime assertions sit beside them, because the source check cannot see them:

- **SC-003** — a scan over computed styles on every registered screen, asserting
  zero physical directional properties on the rendered page.
- **FR-018 / SC-014** — `rtl-logical.spec.ts` asserts the single LTR-isolating
  primitive is the only LTR element in the tree, and that no decimal separator
  appears in any monetary display or input.
