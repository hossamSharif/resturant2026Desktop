# Design Plan — Till Screen & Token System

**Feature**: `001-design-system-till-shell`
**Binding brief**: `design-brief.md` (repo root — the authoritative copy)
**Governing**: FR-009, FR-043 … FR-050, SC-013, SC-014, Constitution Principle XIII

---

## ⛔ GATE STATUS: NOT STARTED — AWAITING PRODUCTION AND HUMAN APPROVAL

**No component code may be written while this line reads anything other than
APPROVED.** Not `theme.css`, not a single `.tsx`, not a Tailwind class. FR-009
makes the agreed plan a precondition of implementation, and SC-013 makes its
existence a completion criterion.

`/speckit-plan` deliberately does **not** fill this document in. Its content is
produced by the first tasks in `tasks.md`, which must load the
`frontend-design` skill first (Constitution Principle XIII, Development
Workflow gate 2). Pre-writing a palette here would skip the two-pass
critique-and-revise process that FR-009 exists to force.

The sequence, and it is a hard stop at step 4:

1. Produce §1–§4 below.
2. Write the critique in §5 — genericness against the brief, including the
   explicit FR-044 check.
3. Revise, and state in §6 what changed and why.
4. **STOP. Human approval.** Update this status line.
5. Only then `theme.css`. Only then components.

What follows is the required structure, with the constraints already settled in
`research.md` carried in so they are not re-derived or contradicted.

---

## 1. Palette

**Required**: the 4–6 core named values (FR-001) with reasoning tied explicitly
to `design-brief.md`, plus the derived category ramp of eight named values
(FR-002a).

Token names are already fixed by `contracts/tokens.md`. This section supplies
the values and the argument for them.

Must state, per core value: what it is for, why this hue and not another, and
which line of the brief it answers.

Must state, for the ramp: how the eight values derive from the core palette so
the two read as one system, and how each stays distinguishable from its
neighbours at a glance across a scrolling grid (the brief's first design
moment: *"the cashier finds a drink by where and how it looks before they parse
the label"*).

Must state the `--color-cat-<id>-ink` pairing for each ramp value, since
image-less cards set large Arabic directly on the ramp colour (FR-019).

Contrast floor: FR-049 — arm's length, at an angle, fluorescent light, cheap
low-contrast panel. WCAG AA is the floor here, not the target.

> _To be produced._

## 2. Type

**Required**: display, body, and numeric faces, all with full Arabic coverage
(FR-003, FR-004, FR-005).

Settled in `research.md` R1 and not open for re-litigation without cause:
Reem Kufi (display), IBM Plex Sans Arabic (body), Vazirmatn (numeric), all
SIL OFL 1.1, all self-hosted `woff2` subsets.

This section supplies the **scale** — a value for every semantic size token in
`contracts/tokens.md` — and must demonstrate that `--text-change` exceeds every
other size used in the payment area (FR-028, SC-004).

Must state the weight assignments and the line-height treatment for Arabic,
which needs more leading than Latin at the same size.

> _To be produced._

## 3. Layout

**Required**: ASCII wireframe of the till screen at **1366×768** and at
**1920×1080** (brief deliverable 3, FR-013).

The frame is settled in `research.md` R2 and the wireframes must match it:

- Category tab rail: **full-width top rail**, 72px, identical at both
  resolutions, eight equal-fraction tabs (~158px at 1366, ~227px at 1920).
- Order summary panel: pinned inline-end **below the rail**, fixed 520px.
- Item grid: 846px column at 1366 (4 × ~189px cards), 1400px at 1920
  (6 × ~212px cards).
- Panel stack: title 44 / line list ~212 **scrolls** / footer 108 pinned /
  payment area 332 pinned.
- Payment area: 3×4 keypad of 92×68px keys inline-start; method selector,
  amount received, and change due stacked inline-end.

The wireframes must show all three independent scroll containers (FR-020,
FR-024) and must show the **empty order state** in the same footprint as the
populated one (FR-025, SC-003).

If the design work finds this frame wrong, say so here with the arithmetic and
revise `research.md` R2 — do not diverge from it silently.

> _To be produced._

## 4. Signature element

**Required**: exactly one, named, living in **either** the item grid **or** the
payment area (FR-045, SC-014). The brief: *"the one element this interface is
remembered by."*

Must state: what it is, which of the two moments it occupies, and why that
moment rather than the other. Must state what it is **not** — signature
treatment scattered across the screen is a defect, so this section also names
where the signature deliberately does not appear.

> _To be produced._

## 5. Genericness critique

Written, specific, and hostile to its own §1–§4. Vague self-approval is a
failed critique.

**Mandatory checks:**

- **FR-044 — the three AI-default looks, named explicitly.** State, for each,
  that the palette is not it and why:
  - cream-and-terracotta
  - black-with-acid-accent
  - hairline broadsheet
- **FR-043 — instrument, not dashboard.** Check for stock SaaS vocabulary:
  soft-shadowed card grids, muted greys, a lone accent colour on primary
  buttons, density borrowed from desktop web.
- **FR-046** — does the payment area read as a genuinely different register?
- **FR-048 / SC-015** — is any control icon-only? Staff turnover is high;
  nothing may require prior knowledge of the software.
- **FR-047 / SC-016** — is any proposed motion ambient or on load?
- **FR-050** — does the copy name things as staff name them, or as the data
  model does?
- **The brief's own test** — is the nearest reference a cash register, a ticket
  rail, a mise en place? Or is it other software?

> _To be produced._

## 6. Revisions

What changed between the first pass and the approved plan, and **why** — the
brief asks for the reasoning, not just the diff. Later features inherit this
reasoning, which is the point of recording it here rather than only in
`theme.css`.

> _To be produced._

---

## 7. Post-implementation critique (FR-036, SC-012)

Filled after the screen is built, before the feature is marked complete.
Playwright screenshots at **1366×768** and **1920×1080**, critiqued in writing
against `design-brief.md`. Screenshots are committed to this directory.

> _To be produced._
