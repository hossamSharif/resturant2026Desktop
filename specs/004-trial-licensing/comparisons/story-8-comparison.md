# Story 8 Comparison — the commercial gate

**Feature**: `004-trial-licensing`
**Gate**: Article XIII completion (Development Workflow gate 3)
**Reference**: `design/reference/oreder.png` (till), `design/reference/manage.png` (admin)
**Captures**: `comparisons/story-8/` at 1024, 1366 and 1920
**Plan**: [design-plan-004.md](../design-plan-004.md), APPROVED 2026-08-26

Every capture was placed beside the reference and read for radius, shadow,
spacing, type weight and colour. **Five differences were found and all five are
fixed.** The list below is closed.

---

## Defects found and fixed

### D-1 — the request code wrapped onto two lines

**Found on**: `licence-blocked-1366`, `licence-blocked-1920`.

The code rendered as `4821-9077-` / `3164`. The slab column was
`--size-keypad-float-inline` (288px); inside `--space-8` padding that leaves
208px of content, and the code at `--text-change` (28px) needs about 235px.

**Why this was not cosmetic.** This is the one number on the surface that gets
read aloud down a phone line. A code broken across a line break is a code
dictated wrong, and the failure does not surface here — it surfaces days later
as a shop reporting that the vendor sent a code that does not work.

**Fixed**: the column is `--size-panel-inline` (360px), and `CODE` carries
`white-space: nowrap` so the constraint cannot silently return. No new token.

### D-2 — the trial chip was clipped by the header

**Found on**: every till capture.

`CHIP` set `minBlockSize: var(--size-chip-min)`. `--size-chip-min` is 140px and
it is the category chip's minimum **inline** size, not a block size — so the
chip was 140px tall inside a 64px header and was cut off at both edges.

**Fixed**: `--size-touch-step` (26px), which theme.css holds apart from
`--size-touch-action` precisely because it is "a different kind of touch target"
— a small control that is read rather than aimed at.

### D-3 — the alert edge rendered as a crescent on the chip

**Found on**: `licence-blocked-1366` after D-2 was fixed.

The plan specified `--size-cat-edge` on the inline-start, following
`BackupBanner`. On a 26px-tall chip with `--radius-control` (8px) the corner
radius consumes most of the block axis, so a 3px border wraps both corners and
reads as a rendering artifact rather than as a signal. Changing the radius to
`--radius-pill` made it worse, not better — a fully rounded end turns the edge
into a crescent.

**This is a revision to the approved plan, not an implementation of it.** The
plan's Pass B item 3 chose the edge; the capture showed the edge device does not
scale down to chip size. It needs a surface with a straight run down its
inline-start side, and a chip has none.

**Fixed**: the whole hairline turns `--color-alert` and the ink with it. The
rule that actually mattered is intact and is the reason the plan rejected a fill
in the first place: **`--color-alert` is never a fill.** A filled amber chip in
the header would compete with the category tints on the band directly beneath
it, which is the confusion the no-fill rule exists to prevent.

### D-4 — the admin licence section was photographed below the fold

**Found on**: `settings-licence-*` on the first capture run.

The settings screen is a scrolling two-column form and the licence group lands
at the foot of it. The viewport screenshot showed an empty stretch of form and
none of what the feature added.

**Not a defect in the screen** — the section is reachable, and a rarely-used
group belongs at the foot. It was a defect in the evidence: a comparison written
against that image would have been a comparison against nothing, which is the
failure the registry-sourced capture exists to prevent, arriving by another
route.

**Fixed**: `story-8-capture.spec.ts` scrolls the `ready` element into view before
photographing. A no-op for the three till screens.

### D-5 — two different keypad geometries in one flow

**Found on**: `licence-activate-1366`, after feature 003's commit
`8e169e6` landed.

Feature 003 replaced the PIN pad: `PinEntry` now builds a **local** three-column
pad with `مسح`, `حذف`, and a full-width confirm **below** the grid, and
deliberately no longer uses `Keypad` (its own comment explains why at length).
This feature was still building code entry on `Keypad mode="pin"` — the money
pad, four columns by three, with `تم` as a cell **inside** the grid.

The activation flow therefore put two different pad geometries back to back: the
administrator's PIN on the three-column pad, then the twelve-digit code on the
four-column one, seconds apart. That is exactly the muscle-memory break Article
XI's identical-geometry rule exists to prevent, and design-plan-004.md's claim
that the pad kept "identical geometry to every other pad in the application" had
silently stopped being true.

**Fixed**: a shared `DigitPad` carrying feature 003's geometry and selector
contract, used by both licence surfaces. The two steps now show one pad.

**Known duplicate, recorded rather than hidden**: `PinEntry` keeps its own copy.
Folding it onto `DigitPad` touches sign-in, first run and the administrator
prompt at once, and its `data-key` selectors are read across a large part of the
suite — not a refactor to land in the same breath as a merge. **The two pads must
stay identical**; the moment they differ, the flow this fixed is broken again.

---

## Itemised comparison against the reference

### Radius

| Surface | Value | Matches |
|---|---|---|
| Licence slab | `--radius-card` | `AdminAuthPrompt`, `DiscountEntry`, `ShiftCloseScreen` |
| Renewal strip | `--radius-control` | `BackupBanner`, `PrintRetryBanner` |
| Trial chip | `--radius-control` | as above |
| Code entry well | `--radius-control` | `TextWell`, `NumberWell` |

No difference. No radius is declared anywhere in this feature that is not one of
these two tokens.

### Shadow

`--shadow-soft-lg` on the slab and nothing else. The strip and the chip take no
shadow, matching the two banners: they sit **in** the layout rather than over it,
and this application has no overlay layer to elevate anything onto. No
difference.

### Spacing

Slab `--space-8` padding and `--space-6` gap, taken from `AdminAuthPrompt`'s
`SLAB` verbatim. Strip `--space-5` inline padding and `--space-4` gap, from
`BackupBanner`'s `STRIP` verbatim. Action rows `--space-4`; dense admin rows
`--space-5`. No difference.

### Type weight

| Element | Token | Matches |
|---|---|---|
| Surface title | `--text-total`, `font-display` | every interruption title |
| Explanation | `--text-line`, `font-body` | every interruption sentence |
| Request code | `--text-change`, `font-numeric tabular-nums` | the change-due figure |
| Contact, chip, admin rows | `--text-footer-label` | the panel footer labels |
| Code entry | `--text-received` | the received field |

The one argued choice is the request code at `--text-change`. Re-derived against
the reference a third time and it holds: it is the only size in the system
chosen for a number that is spoken rather than read, and this is the second such
number. Setting it at `--text-total` would have made it the same size as the
heading directly above it, which is wrong for the element that has to survive
being dictated.

### Colour

`--color-surface-raised` on all three surfaces, `--color-ink` on the code and
titles, `--color-ink-muted` on explanations and the resting chip,
`--color-alert` on the strip edge, the warning chip and refusals,
`--color-accent` on exactly one primary action per surface. No difference.

**`--color-alert` appears as a fill nowhere in this feature.**

---

## Accepted, and out of scope for this feature

The renewal strip displaces the frame below it by `--size-touch-action`, and at
1366×768 the commit button is clipped by that displacement. **This is the
existing behaviour of the docked strip, not something this feature introduced**
— `specs/002-pos-core-operations/backup-banner-1366.png` shows `BackupBanner`
clipping the identical control by the identical amount, and `LicenceBanner` is
mounted in the same place by the same shape of code.

Changing it would mean changing where every docked strip mounts, which is a
frame change and belongs to whichever feature owns the frame. Recorded here so
it is not rediscovered as a 004 defect.

---

## Quality floor (Article XIII)

- **Visible keyboard focus**: inherited. Every control is `Action`, `Keypad` or
  `AdminAuthPrompt`; this feature declares no focus style and suppresses none.
- **`prefers-reduced-motion`**: nothing in this feature animates. A licence block
  is not a moment to decorate.
- **No layout shift on data load**: the trial chip renders only once licence
  state has arrived and sits in the header's existing flex row; the refusal
  replaces the entry label in a fixed-height track, so a refusal never moves the
  field beneath it.
- **Both binding resolutions**: 1366×768 and 1920×1080 captured and compared.
  1024 captured as degradation evidence only, not held to the reference.

**The difference list is empty. Story 8 is complete under Article XIII.**

`specs/003-visual-redesign/exclusions.md` is frozen and governs feature 003. It
was neither consulted nor appended to.
