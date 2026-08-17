# Design Plan — POS Core Operations

**Feature**: `002-pos-core-operations`
**Binding brief**: `design-brief.md` (repo root — the authoritative copy,
including its 2026-08-15 amendment)
**Inherits**: `specs/001-design-system-till-shell/design-plan.md` revision 2
(APPROVED 2026-08-15) and `contracts/tokens.md`
**Governing**: Constitution v1.1.0 Principle XIII, FR-094 … FR-099, SC-026 … SC-029

---

## ⛔ GATE STATUS

This feature adds roughly a dozen screens. Principle XIII binds on every one of
them. Twelve separate two-pass design cycles is not a good use of the process,
so the screens are grouped into **three passes**, each producing a pattern its
screens then instantiate.

**Each pass carries its own gate.** No component code for a pass's screens may
be written until that pass's status line reads APPROVED.

| Pass | Screens | Gates | Status |
|---|---|---|---|
| **A — Administrative list-and-form** | categories, items, users, bank accounts, **settings** | **Story 1** (settings), then Stories 2–3 | ✅ **APPROVED 2026-08-15** by the repository owner (§A.1–A.3) |
| **B — Modal and interruption** | authorization prompt, shift open, shift close, payout, void reason, print retry banner, sign-in, **first-run wizard** | **Story 1** (wizard), then Stories 3–6 | ✅ **APPROVED 2026-08-15** by the repository owner (§B.1–B.3) |
| **C — Report presentation** | shift report, daily sales report, product report, **order history** | **Story 5** (order history), then Story 7 | ✅ **APPROVED 2026-08-16** by the repository owner (§C.1–C.3) |

Three gates rather than one, so Story 2 is not blocked waiting on report design
that Story 7 needs. Three rather than twelve, because screens that share a
pattern should not be designed separately — that is how they drift.

### ⚠️ Three corrections to this table, applied 2026-08-15

The *Gates* column above was wrong in the scaffold, in a way that understated
how early each pass is needed. Corrected here rather than worked around in
`tasks.md`:

1. **Pass A gates Story 1, not Story 2.** Pass A covers the settings screen,
   and FR-008 puts settings in Story 1.
2. **Pass B also gates Story 1.** Pass B covers the first-run wizard, which
   FR-004 puts in Story 1.
3. **Pass C gates Story 5, not only Story 7.** §C already said "and order
   history in Story 5"; FR-063 puts order history in Story 5.

**The consequence is the point**: both Pass A and Pass B must be planned,
critiqued, revised, and **approved** before any Story 1 component code is
written. That front-loads more design work than the scaffold implied, and it is
the honest reading of Principle XIII against FR-004 and FR-008.

Story 1's Rust — migrations, first-run transaction, settings, backup, the
read-only menu queries — is **not** component code and is not blocked by these
two gates. Only the screens are.

### The sequence each pass follows

Non-negotiable, per Principle XIII and feature 001's precedent:

1. **Load the `frontend-design` skill.** Before writing the plan, not after.
2. **Produce the pass plan** — §A.1 / §B.1 / §C.1 below.
3. **Write the genericness critique** — §A.2 / §B.2 / §C.2, in writing, against
   `design-brief.md`, including the explicit check against the three AI-default
   looks named in the skill.
4. **Revise, stating what changed and why** — §A.3 / §B.3 / §C.3.
5. **STOP. Wait for the repository owner's approval.** Flip the status line.
6. **Only then** build that pass's screens.

Steps 2–4 are the first tasks of each story in `tasks.md`, behind the skill
load. Step 5 is a hard stop, not a formality.

---

## §0 — What is already settled, and is not up for redesign

These come from feature 001's approved revision 2 and from the amended brief.
A pass that reopens them is reopening a decision the owner already made.

**Absolutes.**

- **Zero border radius. No box shadows.** Both are global `@layer base` rules on
  `*` in `theme.css`. This is not a default to be overridden per component.
- **No hairline rules.** With zero radius and a light ground, two of AI-default
  #3's three markers are already present. The absence of rules is the only thing
  holding the design away from it.
- **No icon-only controls.** Every interactive control carries a text label
  (FR-098, SC-029). Staff turnover is high; nothing may require prior knowledge.
  `NavIcons.tsx` exists, but every icon there sits beside a word.
- **Category plates stay saturated fields with knocked-out light text.**
  Lightening them into tints on white *is* the reference screenshot, and the
  reference is a dashboard.
- **The light ground must not warm toward cream.** It is cool and green-cast.
  That separation from AI-default #1 is narrow and load-bearing.
- **Motion only where it confirms an action.** One token exists,
  `--motion-confirm: 140ms`, and motion is enabled only inside
  `@media (prefers-reduced-motion: no-preference)`. Nothing ambient, nothing on
  load (FR-099).

**The token surface is closed.** `contracts/tokens.md` is a contract: names are
the contract, values are not. Six structural colours is a **ceiling** — a
seventh is a design failure, not a token addition. Every new screen references
existing tokens; a new token is added only when the pass plan argues for it and
the owner approves it with the pass.

Three mechanical checks make this real rather than aspirational, and all three
already gate `pnpm build`:

- `scripts/check-tokens.mjs` — no hex, `px`, or `rem` outside `theme.css`
- ESLint `token-system/no-arbitrary-value` — no `text-[14px]`, no `bg-[#fff]`
- ESLint `token-system/no-physical-direction` — no `ml-`, `pr-`, `left-`,
  `text-left`, no `marginLeft` in a style object

**Layout inheritance.** RTL from the document root, set once in `index.html`.
Logical properties only. CSS Grid with **fixed track sizes** for any region
whose position must not move — that is what makes "controls never move between
states" structural rather than careful.

**The frame.** New screens sit inside the existing shell: `AppHeader` (64px) and
`NavRail` (80px, inline-start) persist. `NavRail` currently hard-disables
everything but `order`; it gains real destinations gated by role.

---

## §1 — What the brief says about this feature specifically

The brief was written about the till screen. Most of these screens are not the
till, and pretending otherwise would produce twelve till screens. What carries
over, and what does not:

**Carries over, absolutely.**

- *It is an instrument, not a dashboard.* The admin screens are the ones most at
  risk here — a list of items with a search box and a table is a SaaS admin
  panel, and the brief names that as the thing to avoid.
- *Touch.* Primary buttons ≥ 60px tall, on-screen keypad for every numeric input
  (FR-096, SC-028). This binds on the admin screens too, even though an
  administrator plausibly has a keyboard — FR-096 says every screen.
- *Fixed positions.* Muscle memory is the primary interaction model.
- *Arabic, plain, active copy.* A button says what happens when pressed, and the
  confirmation uses the same word. Errors state what went wrong and what to do;
  they do not apologize.
- *Legible at arm's length on a cheap panel.*

**Does not carry over.**

- *The single job* ("take an order and settle it in as few taps as possible") is
  the till's job. A settings screen has a different job and should not be
  designed as though speed under pressure were its constraint.
- *The signature element* belongs in the item grid or the payment moment, and it
  is already spent — feature 001 put it in the change window. **These passes do
  not add a second signature.** Scattering signatures is what the brief warns
  against.

**Frequency governs density.** The till is used thousands of times a day; a
settings screen is used twice a year. That difference should be visible in how
much room each gives its content — but it must not become an excuse for web
density on the admin screens (the brief: *closer to an appliance than a
webpage*).

---

## §2 — Constraints every pass must satisfy

Checked per screen, not per pass, and each is a test in the layer 1 suite:

| # | Constraint | Verified by |
|---|---|---|
| FR-094 | No hardcoded colour, font size, or spacing | `check:tokens` + ESLint (SC-026) |
| FR-095 | RTL with logical properties; numerals, amounts, times, reference numbers LTR in Western digits | `western-digits.spec.ts`, extended |
| FR-096 | Fully operable by touch; keypad for every numeric input | `touch-targets.spec.ts`, extended (SC-028) |
| FR-097 | No clipping or horizontal scroll at 1366×768 and 1920×1080 | `viewport-fit.spec.ts`, extended (SC-027) |
| FR-098 | Every control carries a text label | a spec asserting zero icon-only controls (SC-029) |
| FR-099 | Visible keyboard focus; `prefers-reduced-motion` respected; no layout shift on data load | `focus-and-motion.spec.ts`, `no-load-motion.spec.ts`, extended |

**"No layout shift as data loads" is new work, not inherited.** Feature 001
rendered from a synchronous fixture import. Every screen here renders from an
`await invoke(...)`, so each needs a loading state that occupies the **same
bounding box** as the loaded state. This is the same technique feature 001 used
for the empty order panel — reserve the track, never let content size it — and
it is the single most likely place FR-099 gets broken.

---

## §3 — Two shared components carry disproportionate weight

Both are built once, in pass B, and both are used from several places. Building
either twice is how the flows that use them drift apart.

### 3.1 The administrator authorization prompt

FR-051 (a discount above the threshold) and FR-064 (a void) both need it.
FR-030 fixes its shape: **name first, then PIN** — the administrator is chosen
from a list of active administrators, and the PIN verifies that chosen identity.
A PIN is never used to search for a user.

One component. Both call sites. Returns the authorizing user id for recording
under FR-052. Backed by exactly one command, `authorize_admin`.

It interrupts a flow the cashier is in the middle of, with a customer waiting.
It must be dismissible without losing the order, and its refusal must say what
to do next.

### 3.2 The numeric keypad

`src/components/Keypad.tsx` (the 4×3 matrix) and
`src/components/FloatingKeypad.tsx` (the portalled slab with dismissal logic)
already exist from feature 001's payment area. **Extract, do not rebuild.**

Applied by FR-032, FR-096, and FR-093b to: PIN entry, opening float, counted
cash, payout amount, received amount, and discount value.

Two modes:

- **Money** — the existing behaviour. Digits, `00`, `حذف`. **No decimal key**,
  which the current keypad already satisfies. FR-093b and SC-012a mean *no money
  input anywhere in the application ever offers a decimal separator*, because
  one minor unit is one whole pound.
- **PIN** — digits and `حذف` only. No `00`. Masked display, 4–6 digits
  (FR-029). Needs a distinct affordance for "entry complete" since the length
  varies.

The existing keypad's `data-key` attributes and its `dir="ltr"` island are part
of the layer 1 test contract and must survive the extraction.

---

## §A — Pass A: Administrative list-and-form

**Screens**: categories, items, users, bank accounts, settings
**Gates**: Story 2 (and the user and bank-account screens in Story 3)
**Deliverable**: one list pattern and one form pattern, instantiated five times

### A.1 Pass plan

*Produced 2026-08-15 behind the `frontend-design` skill, against
`design-brief.md` including its 2026-08-15 amendment.*

**No new tokens.** Everything below references the closed surface in
`contracts/tokens.md`. That constraint is not a hardship here — it is the
mechanism by which these five screens read as the same product as the till.

#### A.1.0 The governing idea: the entry, not the row

The brief's nearest honest reference for the till is *a cash register, a kitchen
ticket rail, a chef's mise en place*. The corresponding reference for the back
office is not a database client. It is the **price list on the wall and the
staff book behind the counter** — a small number of entries, each one a
physical thing you point at, written large enough to read from where you stand.

So the unit of these screens is an **entry**, not a table row. Concretely:

- An entry is a full-inline-size block of `--color-surface-raised`, sitting on
  the `--color-surface` counter.
- Entries are separated by a `--space-2` gap of bare counter. **The gap is the
  rule.** There is no border, no divider, no hairline — the 1.11 luminance step
  between raised and counter does the separation, exactly as the order panel
  and the item cards already do on the till.
- Every entry carries the **4px category edge** (`--size-cat-edge`) on its
  inline-start, in the same grammar that already ties a category tile to an item
  card to an order line. On the users and bank-account screens, where there is
  no category, the edge is `--color-accent` for an active entry.

That single decision does three things at once: it removes the table, it
removes any need for a rule, and it makes the admin screens visibly the same
material as the till.

#### A.1.1 The list pattern

```text
1366×768 — categories (nav rail and header persist, unchanged)

┌────────────────────────────────────────────────────────────────────────┐
│  [header 64 — wordmark · search · user]                                │
├──────┬─────────────────────────────────────────────────────────────────┤
│      │  الأقسام                                    ┌──────────────┐    │  44  title track
│ nav  │                                             │  قسم جديد    │    │      (--size-panel-title-block)
│ 80   ├─────────────────────────────────────────────┴──────────────┴────┤
│      │ ▌ مشويات                    28 صنف        [ أعلى ] [ أسفل ]     │  76  --size-line-block
│ …    │ ▌ ساندويتشات                 9 أصناف      [ أعلى ] [ أسفل ]     │  76
│      │ ▌ أرز                        6 أصناف      [ أعلى ] [ أسفل ]     │  76
│      │ ▌ حلويات            موقوف    3 أصناف      [ أعلى ] [ أسفل ]     │  76  ← deactivated
│      │                                                                 │
│      │ (scrolls; the title track and the new-entry action do not)      │
└──────┴─────────────────────────────────────────────────────────────────┘
        ▌ = 4px --size-cat-edge in the category's own ramp value
```

- **Entry height is `--size-line-block` (76px)** — the same track the order line
  already uses, and for the same reason: it is the touch-action floor plus its
  block padding, so the controls set the height and a long Arabic name cannot
  make one entry taller than its neighbour.
- **One entry, one line of content.** Name at `--text-line` (18px body 500),
  secondary figure at `--text-line-amount` (19px numeric 600) — item count on
  categories, price on items, role on users, account identifier on bank
  accounts. Names truncate at one line; they do not wrap. An admin list is read
  by scanning, and a two-line entry destroys the scan.
- **The title track is fixed at `--size-panel-title-block` (44px)** and holds
  the screen name plus the single primary action (`قسم جديد`, `صنف جديد`,
  `مستخدم جديد`, `حساب جديد`). It never scrolls. Only the entry stack does.
- **No search box on any list in this pass.** The till's header already carries
  the one search field in the application, and it filters the menu. A second
  search on the categories screen would be dashboard furniture over a list of
  eight. If the items list outgrows scanning, that is the trigger to revisit —
  not a default to ship now.

**The deactivated state, which is permanent and therefore designed.** FR-025
means nothing is ever deleted, so every one of these lists contains deactivated
entries forever. It is not an edge case and it must not be conveyed by opacity —
the brief's *legible at arm's length, under fluorescent light, on a cheap panel*
bar is exactly where a 50%-opacity row disappears.

A deactivated entry:

1. **drops to the counter tone.** Its background becomes `--color-surface`, so
   it recedes into the ground instead of sitting on it. This is the same 1.11
   step that separates entries, used in reverse, and it is legible at any angle
   because it is a *material* change, not a *value* change.
2. **loses its category colour.** The edge goes to `--color-ink-muted`. A
   deactivated category has no identity on the till, so it should have none here.
3. **carries the word `موقوف`,** at `--text-footer-label` (15px), in
   `--color-ink-muted`, in a fixed slot before the secondary figure. A word, not
   a badge, not a dot, not a strikethrough (FR-098, SC-029).

The slot for `موقوف` exists in **every** entry, occupied or empty, so
deactivating one does not move the figures beside it. Fixed positions apply
here too.

#### A.1.2 The form pattern

**Full-region takeover, not a side panel and not a dialog.** The form replaces
the entry stack within the same content region; the header, the nav rail, and
the title track stay exactly where they are. Nothing overlays anything, so
nothing needs a shadow to lift it or a backdrop to dim behind it — the two
devices this design system has banned outright.

```text
┌──────┬─────────────────────────────────────────────────────────────────┐
│      │  صنف جديد                              [ إلغاء ]  [ حفظ ]       │  44 title track
│ nav  ├─────────────────────────────────────────────────────────────────┤
│      │  ┌── الصورة ───┐   الاسم                                        │
│      │  │             │   ┌───────────────────────────────────────┐    │
│      │  │  لا توجد    │   │ شواية لحم ضاني                        │    │  68
│      │  │  صورة       │   └───────────────────────────────────────┘    │
│      │  │             │   السعر                     القسم              │
│      │  │ [ اختر صورة ]│  ┌──────────────┐  ┌────────────────────┐     │
│      │  └─────────────┘   │ 3,800    ج.س │  │ مشويات          ▾ │     │  68
│      │                    └──────────────┘  └────────────────────┘     │
│      │                    ▲ tapping this summons the money keypad      │
│      │                    التوفر                                       │
│      │                    [ متوفر ]  [ غير متوفر ]                     │  60
└──────┴─────────────────────────────────────────────────────────────────┘
```

- **Label above field, always.** In RTL at this width a label beside its field
  costs inline space Arabic needs, and it makes the field edges ragged. Labels
  are `--text-footer-label` (15px body 500) in `--color-ink-muted`; field text
  is `--text-received` (28px) for money and `--text-line` (18px) for names.
- **Field block size is `--size-received-block` (68px)**, the token the till's
  received field already uses. Every field on every form in this pass is that
  height. One number, five screens.
- **A field is a filled well, not an outlined box.** `--color-surface` inset
  into the raised entry, with a `--size-cat-edge` mark on its inline-start in
  `--color-accent` when focused. No border. This is the search field's existing
  grammar (design-plan §4), reused rather than reinvented.
- **Every numeric field summons the existing floating keypad** (FR-096,
  SC-028): price, discount threshold, paper width. **No decimal key, ever**
  (FR-093b, SC-012a) — one minor unit is one whole pound, so there is nothing to
  separate. The keypad is extracted, not rebuilt (§3.2).
- **Two actions, both text, both in the title track**: `إلغاء` and `حفظ`. They
  sit where the primary action sat on the list, so the thumb does not move
  between listing and editing.
- **A refusal replaces the field's label**, in `--color-alert`, at the same
  15px. It states what is wrong and what to do — *"السعر مطلوب، وأكبر من صفر"* —
  and it does not shift the field, because the label track is fixed. FR-036's
  last-administrator refusal reads *"لا يمكن إيقاف آخر مدير. عيّن مديرًا آخر
  أولًا."*

#### A.1.3 Reorder by touch (FR-017, FR-098)

**Two text buttons per entry, `أعلى` and `أسفل`.** Not drag.

Drag on a 76px entry under a thumb, on a glossy panel, with no hover state to
telegraph the drop target, is a poor affordance and an unrecoverable one — the
list reorders and there is no undo. Two buttons are one tap, obvious, and
reversible.

They are `--size-touch-action` (60px) tall inside the 76px entry and they use
the same verb-pair grammar as `QtyStepper`'s existing `أكثر` / `أقل`, so a
cashier who has learned one has learned the other. The first entry's `أعلى` and
the last entry's `أسفل` are disabled-in-place rather than removed, so the
buttons beside them do not move.

#### A.1.4 The image slot (FR-020, FR-021)

A fixed square at `--size-touch-card` × 2 (180px), which is the 400×400 stored
image at a sensible display size and, more importantly, a **fixed track** — the
slot is identical whether an image is present or not, so choosing one shifts
nothing.

- **With an image**: the WebP, `object-cover`, square, zero radius.
- **Without an image** — a first-class state and roughly a third of the menu —
  the slot renders **the actual card plate the till will show**: the category's
  ramp colour with the item name knocked out in its paired ink. Not a grey
  placeholder, not a camera glyph. The administrator sees the real outcome of
  leaving it empty, which is a designed tile and not a defect.
- The action beneath reads `اختر صورة` and, once one is chosen, `غيّر الصورة`
  with `أزل الصورة` beside it. Verbs, not icons.

#### A.1.5 The category colour question — decided here

**Decision: an administrator-created category gets the designed neutral plate,
and the category form shows that plate live as a preview. No picker, no new
token, no schema column.**

The reasoning, since this is the question §A.1 flagged as "must be decided here,
not discovered in implementation":

- The ramp is `--color-cat-<id>` keyed by category **id**, and
  `contracts/tokens.md` closes the token surface — *six structural colours is a
  ceiling; a seventh is a design failure, not a token addition*. Eight ramp
  entries were chosen with a 24° minimum hue spacing and every one contrast-
  checked. There is no ninth slot that does not degrade that spacing.
- A picker that let an administrator assign an existing ramp value to a new
  category would need a `ramp_key` column on `categories`. `data-model.md` is
  explicit that the table has **no colour field**, because that would be a
  second source of truth for something `theme.css` owns.
- So the honest answer is the fallback, already built in
  `src/lib/categoryStyle.ts` (T027): `--color-ink-muted` as the field with
  `--color-surface` as the ink — the same *saturated field, knocked-out light
  text* shape §0 fixes as an absolute, with the hue removed. It reads as a
  category **without a colour**, never as one that failed to render.

What makes this a design decision rather than a shrug is the **preview**: the
category form renders the plate the till will show, at card size, beside the
name field, updating as the name is typed. An administrator creating a ninth
category sees immediately that it will be grey, and can decide whether they
wanted to rename an existing one instead. The limitation is surfaced at the
moment it is created, not discovered at the till.

Extending the ramp is a real option and is deliberately **out of this pass**: it
is a token addition plus a migration plus a fresh contrast audit, i.e. its own
approval, not something a form quietly fakes.

#### A.1.6 Settings

The screen §A.1 correctly names as *most likely to end up looking like a
preferences dialog from another product*. Three answers:

1. **It is the form pattern, not a new pattern.** Same 68px wells, same labels,
   same keypad on numeric fields. It is one long form, not a two-pane
   navigator with a category list on one side — a two-pane preferences shell is
   the borrowed vocabulary.
2. **Grouped by *when you would change it*, not by data type.** Three groups,
   each with a plain heading and no box around it:
   - `المطعم` — name, logo. Changed once.
   - `الطابعة` — connection type, address, paper width, plus a
     `اطبع صفحة تجربة` action that is the only way to know it works.
   - `النسخ الاحتياطي` — path, nightly time, plus the list of existing backups
     and `احفظ نسخة الآن`.
   The discount threshold sits with `المطعم`, because it is a policy the owner
   sets, not a device setting.
3. **The data directory path is shown, selectable, at the bottom.** Step 2 of
   the restore procedure asks the operator to find it (quickstart.md, FR-012),
   and a procedure that opens with "locate a directory we never told you about"
   is not a procedure.

No toggles-as-switches. An on/off setting is the same two-button text pair as
`متوفر` / `غير متوفر`, because a switch is an icon-only control wearing a
different hat (FR-098).

#### A.1.7 What this pass does NOT add

- **No signature element.** §1 is explicit that the signature is spent — feature
  001 put it in the change window — and that scattering signatures is what the
  brief warns against. These five screens are deliberately the quiet part.
- **No new colour, size, spacing, or motion token.**
- **No motion.** `--motion-confirm` has two consumers and neither is here. An
  entry saving does not animate; the list simply shows the saved entry.

---

### A.2 Genericness critique

*Written against `design-brief.md`, per §5 and the §4 checklist.*

#### A.2.1 The §4 checklist

1. **Cream-and-terracotta?** No. The ground is `--color-surface` #f1f4f2 — L*
   95.9, cool, green-cast. Pass A introduces no ground of its own; every screen
   sits on the inherited counter. **How the separation is held in this pass
   specifically**: the form well is `--color-surface` inset into
   `--color-surface-raised`, so the *only* two values large areas of these
   screens can take are the two already audited. There is no new neutral, and
   no place a warm one could enter.
2. **Black-with-acid-accent?** No. Light ground; the accent is petrol teal
   `--color-accent` and in this pass it appears in exactly two roles — the focus
   mark on an active field, and the entry edge on the two screens that have no
   category. Both are 4px marks, not fills.
3. **Hairline broadsheet?** **This is the real risk of Pass A and it is the one
   the pass had to answer positively.** Zero radius and a light ground are two
   of the three markers; a list of records is precisely where the third —
   hairline rules — arrives, because "table row separators" is the reflex. The
   pass introduces **none**. Separation is a `--space-2` gap of bare counter
   between raised entries, and the deactivated state is a material change rather
   than a rule or a tint. **I confirm this pass adds no border, no divider, and
   no `border-*` on any entry, field, or group heading.** The only `border-*`
   in the pass is the existing 4px `--size-cat-edge`, which is a colour mark of
   the same weight the till already uses, not a rule.
4. **Stock SaaS dashboard?** The named markers, one at a time:
   - *Card grids with soft shadows* — no shadow is a global `@layer base` rule
     on `*`; and these are single-column entry stacks, not card grids.
   - *Muted greys* — there is no grey in the token surface. `--color-ink-muted`
     is a desaturated sage drawn from the surface hue.
   - *A lone accent colour on primary buttons* — **the pass initially failed
     here. See A.3.**
   - *Web density* — entries are 76px and fields are 68px, both above the 60px
     touch floor. A web admin table row is 40–48px. The screens hold fewer
     entries per viewport than a webpage would, deliberately.
5. **Does it read as the same product as the till?** This is the strongest
   argument for the pass and also the thing to keep checking at A.4. Every
   structural token these screens use is one the till already uses for the same
   job: `--size-line-block` for an entry, `--size-received-block` for a field,
   `--size-panel-title-block` for the title track, `--size-cat-edge` for the
   category mark, the existing floating keypad for every number. A cashier who
   knows the till has already met every dimension on these screens.

#### A.2.2 Where the plan was generic, before revision

Three findings, stated plainly.

**Finding 1 — the primary action was a teal button, which is markers 4 and 3 of
the AI-default list arriving together.** A.1.1's title track originally put
`قسم جديد` in a filled `--color-accent` button. That is *precisely* "a lone
accent colour on primary buttons", it is the reference screenshot's own
vocabulary, and the 2026-08-15 amendment names that button as one of the things
that does not come across. It also spends the accent — which the token file
reserves for *the selected payment method and the focus ring* — on back-office
furniture, which weakens it where it matters.

**Finding 2 — the item form's category field was a `▾` select.** A native
select is a control whose affordance is a glyph, which fails FR-098 outright,
and whose open state is an OS-drawn list this design system does not control —
it will have rounded corners and a shadow on Windows, breaking two absolutes at
once. It is also the single most templated control in web software.

**Finding 3 — the settings groups had no answer to "why is this not a
preferences dialog?" beyond a claim.** A.1.6 asserted grouping by *when you
would change it*, which is right, but the plan still described three headings
over three boxes. Boxed groups on a light ground are cards, and cards are the
dashboard.

#### A.2.3 Honest residual risk

The **items** screen is the one at real risk of reading as a data table, because
it is the only list here that will routinely hold 70+ entries and the eye starts
looking for columns at that length. The pass mitigates it with the category edge
(which makes the stack read as bands of colour rather than as rows) and with
one-line truncation, but this is the screen to look hardest at in the A.4
screenshot critique, at 1920×1080 where the most entries are visible at once.

---

### A.3 Revision

Three changes, one per finding, plus one consequence.

**Change 1 — the primary action is a plate, not an accent button.**
`قسم جديد` / `صنف جديد` / `مستخدم جديد` / `حساب جديد` render as an
`--color-ink` field with `--color-surface` text, at `--size-touch-action`
height, zero radius. Near-black rather than teal.

*Why*: it removes "a lone accent colour on primary buttons" entirely, and it
keeps `--color-accent` reserved for the two roles the token file assigns it, so
the selected payment method on the till stays the only filled teal in the
application. Ink-on-counter at 15.17:1 is also the highest-contrast pairing
available, which is the right place to spend contrast on a cheap panel. `حفظ`
takes the same treatment; `إلغاء` is text on the raised entry with no field at
all, so the two actions are not visually equal — saving is the one you can see
from across the room.

**Change 2 — the category field is a plate row, not a select.**
The item form's category control is a horizontally scrolling row of the actual
category plates — the same tiles the till's band shows, at `--size-touch-card`
— and the administrator taps one. The selected plate is marked the way the
till's band marks selection: it lights its own ramp value while the others sit
at counter tone.

*Why*: it deletes an icon-only affordance and an OS-drawn popup this system
cannot style, it reuses the band grammar the cashier already knows, and it makes
the category's colour visible **at the moment it is being chosen** — which is
the same argument A.1.5 makes for the plate preview, applied to the other end of
the relationship. It costs more inline space than a select; at 460px+ of form
width with eight categories, that is affordable, and the row scrolls.

**Change 3 — settings groups are headings with space, not boxes.**
A group is a `--text-footer-label` heading in `--color-ink-muted` with
`--space-7` of counter above it and `--space-4` below. The fields under it are
the same raised entries used everywhere else. There is no container, no box, no
border, and therefore no card.

*Why*: whitespace grouping is what a printed price list does and what a
preferences dialog does not. It also removes the last place in the pass where a
container edge could have been drawn, which is what keeps finding 3 of the §4
checklist honest.

**Consequence — the `موقوف` slot moved.** With Change 1 making the primary
action ink-filled, the deactivated entry's counter-tone background needed
re-checking against it; they are never adjacent (the action is in the title
track, the entries are below it), so no change was needed. Recorded because it
was checked, not because it moved.

**What did not change**: the entry-not-row idea, the gap-as-rule separation, the
76px/68px tracks, reorder by text buttons, the image slot showing the real
plate, and the A.1.5 category-colour decision. Those are the pass.

### A.4 Screenshot critique — settings (T068)

*Written 2026-08-15 against `settings-1366.png`, `settings-1920.png`,
`settings-keypad-1366.png`, `settings-keypad-1920.png`, captured by
`tests/e2e/screenshots-002.spec.ts`. The remaining Pass A screens (categories,
items, users, bank accounts) are critiqued in Story 2/3 and appended here.*

#### Three defects the screenshots found, all fixed

**1. Every field was invisible.** The wells are `--color-surface`; the first
build put the sheet on `--color-surface` too. Identical values — so the label
and the value rendered and *the field did not*. Only the focused accent edge
hinted that a control was there.

§A.1.2 says "a filled well inset into the **raised** ground" and the build put
it on the counter. Nothing in the code looked wrong: `--color-surface` on a
screen whose background is `--color-surface` is a perfectly reasonable-looking
pair of token names, and it type-checks, passes `check:tokens`, and passes
every behavioural spec — the input is present and fillable, it just cannot be
seen. **A screenshot was the only thing that could catch this**, which is
precisely the argument Principle XIV makes for requiring one.

Fixed: the sheet is `--color-surface-raised`.

**2. The sheet was two thirds empty.** A single column at the panel's measure
against a wide band of bare counter reads as a screen that failed to finish
loading, not as a deliberate measure. The till earns its empty space by having
a grid and a panel in it; this screen has neither.

Fixed: groups sit in two columns of `--size-panel-inline`, `alignContent:
start`. The sheet fills, and every field keeps a width where its label is still
beside it.

**3. Group headings were indistinguishable from field labels.** `المطعم` and
`اسم المطعم` rendered in the same face, size and colour, so a group heading
read as just another label. With no box around a group (§A.3, Change 3) the
heading is the *only* thing marking where a group starts, so it has to carry
that alone.

Fixed: headings take `--color-ink` and the display face against the labels'
`--color-ink-muted` body face. No new token, no change to the type scale.

#### The §4 checklist, against what was actually built

1. **Cream-and-terracotta?** No. The sheet is `#ffffff`, the ground `#f1f4f2`,
   the wells `#f1f4f2`. Cool and green-cast throughout; no warm neutral entered.
2. **Black-with-acid-accent?** No. Light ground. The only saturated colour on
   the whole screen is the accent focus edge on the active field — teal, 4px,
   and gone when the field is not focused.
3. **Hairline broadsheet?** **Confirmed clean.** Zero borders, dividers, or
   rules anywhere on the screen. Separation is entirely the raised/counter step
   and gaps. The one `border-*` in the whole screen is the well's 4px focus
   mark, which is a colour mark of the same weight the till already uses.
4. **Stock SaaS dashboard?** No card, no shadow, no grey — and the primary
   control (`شبكة`) is an **ink plate**, not a teal button, which was §A.3's
   Change 1. Density is well above web: 68px fields, 60px actions.
5. **Same product as the till?** Yes, and visibly. The header and nav rail are
   pixel-identical to the till's — asserted, not eyeballed, by
   `us1-settings.spec.ts` comparing both bounding boxes across a navigation.
   The keypad is the same component in the same place.

#### One thing the screenshots settled that the plan had left open

§A.1.6 said settings "is the form pattern, not a new pattern". The screenshot
confirms it *reads* as the same instrument, but also shows that the two-column
layout is a genuine addition to the pattern — the categories and items screens
are lists, not forms, so they will use one column. Recorded so Story 2 does not
inherit two columns by imitation.

#### Residual, carried into Story 2

The **items** screen remains the screen at real risk of reading as a data
table, for the reason §A.2.3 gave: it is the only list that will hold 70+
entries. Nothing here changes that assessment, and it is the thing to look at
hardest at 1920 in the Story 2 critique.

---

### A.4 (continued) — the four list screens (T097, T122)

*Written 2026-08-15 against `categories-*.png`, `items-*.png`,
`item-form-*.png`, `bank-accounts-*.png`, `users-*.png`.*

#### Two defects the screenshots found, both fixed

**1. The header named a user who was not signed in.** Feature 001 hard-coded
`إبراهيم قادري / كاشير` in `AppHeader`, correctly at the time: there was no
authentication, so it was fixture content like the menu's real dish names.

The `items-1366.png` capture showed that block reading **كاشير while an
administrator was signed in and editing the menu**. The moment sign-in existed,
that stopped being placeholder content and became a lie — on the one screen
whose entire job is recording who did what (FR-037), naming the wrong person is
the worst available failure. It now reads from the session.

Worth noting how it survived: no test asserted the header's *contents*, only its
bounding box (for FR-099). A screenshot was again the only gate that could see
it.

**2. A nav label was clipped.** `المستخدمون` overflowed `--size-nav-inline` and
rendered as `لمستخدمون` — a word with its first letter cut off. FR-098 requires
every control to carry a text label, and a clipped label is worse than none: it
looks like a rendering fault and it is unreadable at arm's length.

Fixed by naming it `الموظفون`, which fits — and which is what the staff call
themselves. The brief asks for their vocabulary rather than the schema's, so the
shorter word is also the more correct one. The rail, the screen title, the
create button and the refusals were all aligned to it: *"a button says what
happens when it is pressed, and the confirmation uses the same word."*

#### The §4 checklist

1. **Cream-and-terracotta?** No — unchanged ground.
2. **Black-with-acid-accent?** No. The entry edge is `--color-accent` at 4px on
   screens without a category; everything else is ink on raised.
3. **Hairline broadsheet?** **Confirmed clean, and this is the pass's closest
   call.** Four list screens, zero borders and zero dividers: separation is a
   `--space-2` gap of bare counter between raised entries. The screenshots show
   the gap doing the work.
4. **Stock SaaS dashboard?** No shadow, no card, no grey, and every primary
   action is an ink plate.
5. **Same product as the till?** Yes — header and rail pixel-identical, same
   keypad, same edge grammar.

#### The residual §A.2.3 predicted, now observed

**The items screen does read as a table, and the mitigations only partly hold.**

`items-1366.png` shows four visually aligned columns — name, price, `نفد اليوم`,
`إيقاف` — down a list of 71. The category edge is present but every visible
entry is `مشويات`, so the "bands of colour" argument that was supposed to break
up the stack contributes nothing on the screen where it is most needed: a long
list is usually long *because* it is one category deep.

Two things do hold: entries are 76px against a web table's 40–48px, and nothing
is ever taller than its neighbour. So it reads as a *spaced* table rather than a
dense one.

**Not fixed here, and that is a decision rather than an omission.** The obvious
fix — grouping the stack under category headings — changes the list pattern
itself, which is approved and instantiated on four screens. Changing it now to
solve one screen's density would be a fifth pattern arriving without a pass.
Recorded as the open question for whoever revisits Pass A, with the honest
assessment that the pass's own prediction was right and its mitigation was
optimistic.

---

## §B — Pass B: Modal and interruption

**Screens**: administrator authorization prompt, shift open, shift close,
payout, void reason, print retry banner, sign-in, first-run wizard
**Gates**: Stories 3, 4, 5, and the banner in Story 6
**Deliverable**: one interruption pattern these eight instantiate

### B.1 Pass plan

*Produced 2026-08-15 behind the `frontend-design` skill, against
`design-brief.md` including its 2026-08-15 amendment.*

**No new tokens**, with one exception argued for in B.1.6 and withdrawn in B.3.

#### B.1.0 The governing idea: the interruption takes a track, it does not float

**Settling §B.2's question first, because everything else follows from it: not a
full-screen takeover, and not an overlay. The interruption replaces the item
grid, and leaves the frame standing.**

The frame is `AppHeader` (64px), `NavRail` (80px, inline-start), and the order
panel (460px, inline-end). All three stay exactly where they are. The
interruption occupies the grid region — the largest track on the screen — and
nothing else moves.

That resolves the tension §B.2 names, rather than trading one horn for the
other:

- *Fixed positions / muscle memory* is satisfied because **nothing moves**. The
  order panel's total is in the same place during an authorization prompt as it
  was a second earlier. On a full-screen takeover it would be gone; on a
  centred overlay it would be dimmed and unreadable.
- *The interrupted state stays visible* is satisfied **literally**, at full
  contrast, with no backdrop and no dimming. The cashier authorizing a discount
  can still read the order they are discounting. That is not a nicety — it is
  the thing being decided about.

And it is the answer the material already suggests. A cash register does not
open a dialog: it **presents a different surface** — the drawer comes out, the
receipt rolls, the display changes. The grid region is this instrument's
surface, and swapping what is on it is the honest translation.

There is a fourth benefit worth naming because it is what makes the pass
buildable: an interruption that occupies a declared grid track needs no
`position: fixed`, no z-index stack, no focus trap fighting a portal, and **no
shadow to lift it off anything**, because it is not on top of anything.

```text
1366×768 — the administrator authorization prompt, mid-sale

┌────────────────────────────────────────────────────────────────────────┐
│  [header 64 — unchanged]                                               │
├──────┬──────────────────────────────────────┬──────────────────────────┤
│      │                                      │  الطلب                   │
│ nav  │   تصريح المدير                       │  ── still fully readable │
│ 80   │                                      │  شواية لحم ضاني   3,800  │
│      │   الخصم 600 ج.س يتجاوز الحد المسموح  │  شاي بالنعناع       400  │
│      │   (500 ج.س). اختر مديرًا ليصرّح به.   │                          │
│      │                                      │  ────────────────────    │
│      │   ┌────────┐ ┌────────┐              │  المجموع        4,200    │
│      │   │ حسن    │ │ فاطمة  │   ← step 1   │  الخصم            600    │
│      │   └────────┘ └────────┘              │  الإجمالي       3,600    │
│      │                                      │                          │
│      │   الرقم السري                        │  [ نقدًا ] [ بنك ]       │
│      │   ■ ■ ■ □ □ □       ← step 2         │  المبلغ المستلم          │
│      │                                      │  الباقي                  │
│      │   [ إلغاء ]                          │                          │
└──────┴──────────────────────────────────────┴──────────────────────────┘
   grid region — the interruption          panel — untouched, undimmed
```

#### B.1.1 The pattern, stated as rules

1. **The interruption fills the grid region exactly.** No margin, no inset, no
   floating box. It is `--color-surface-raised` where the grid was
   `--color-surface`, which is the same 1.11 material step used everywhere else
   — so the region reads as *lifted* without a shadow and without a rule.
2. **A title at `--text-total` (32px numeric 700 / display for words), block-start
   aligned**, in the same position on every interruption in the pass. That
   position is where the eye already goes when the grid changes.
3. **One sentence of plain Arabic under the title** saying what happened and
   what to do. Not a subtitle, not helper text — the sentence *is* the
   instruction. Errors do not apologize (brief, *Copy*).
4. **Actions in a fixed row at the block-end**, never floating with content.
   Dismissal is always the inline-start action and always the word `إلغاء`.
   The confirming action is always inline-end and always names what happens:
   `افتح الوردية`, `سجّل الصرف`, `أقفل الوردية`, `ألغِ الطلب`.
5. **Dismissal by touch is the `إلغاء` button, and nothing else.** No tap-outside
   to close, no Escape-only path, no ✕. Tap-outside on a touch instrument means
   a mis-tap discards work; a ✕ is an icon-only control (FR-098). Escape works
   as well, for keyboard, but is never the only way.
6. **What is never dismissible**: shift open. FR-040 says that with no open
   shift the till is unavailable, so there is nothing to go back to — the shift
   open screen has no `إلغاء` and takes the panel track as well, since the panel
   has nothing to show.

#### B.1.2 Sign-in and first run are the two full takeovers

The exception, and it is a principled one: **the frame is only meaningful once
somebody is signed in.** Before that the nav rail's destinations are all
unreachable, the header's user block has no user, and the order panel has no
order. Rendering them would be furniture pretending to be a frame.

So sign-in and the first-run wizard take the whole screen. They are the only
two screens in the application that do.

**Sign-in** (FR-030) — two steps, in this order, always:

```text
┌────────────────────────────────────────────────────────────────────────┐
│                                                                        │
│                  مطعم النيل                                            │
│                  اختر اسمك                                             │
│                                                                        │
│      ┌──────────┐  ┌──────────┐  ┌──────────┐                          │
│      │  حسن     │  │  فاطمة   │  │  عثمان   │      ← name tiles,       │
│      │  مدير    │  │  كاشير   │  │  كاشير   │        --size-touch-card │
│      └──────────┘  └──────────┘  └──────────┘                          │
│                                                                        │
│                  الرقم السري — حسن           ← step 2, same position   │
│                  ■ ■ ■ □ □ □                                           │
│                  [ 1 ][ 2 ][ 3 ]                                       │
│                  [ 4 ][ 5 ][ 6 ]                                       │
│                  [ 7 ][ 8 ][ 9 ]                                       │
│                  [ حذف ][ 0 ][ تم ]                                    │
└────────────────────────────────────────────────────────────────────────┘
```

A name tile is the **category plate grammar applied to a person**: a filled
field with knocked-out light text. Administrators take `--color-ink`, cashiers
take `--color-ink-muted` — so role is legible without a badge, and the two
values are ones already in the surface. The tiles are `--size-touch-card`.

**The lockout state** (FR-031) replaces the keypad in place, keeping the name
and the title where they are:

> **تم إيقاف الإدخال مؤقتًا**
> حاول بعد 43 ثانية، أو اسأل مستخدمًا آخر أن يسجّل الدخول.

In `--color-ink-muted` on the raised ground — **not `--color-alert`**. Red is
reserved for an underpayment, which is money going wrong. A cashier who mistyped
their PIN during a rush has not done anything wrong, and the brief's *errors
state what went wrong and what to do; they do not apologize* cuts both ways:
they also do not accuse. The seconds count down live, because a static number
that is already stale is worse than none.

**The first-run wizard** (FR-004, SC-001, FR-006) — two steps, one screen each,
same geometry as sign-in so the operator is already oriented when they reach it:

1. `اسم المطعم` — one field, one action `التالي`.
2. `المدير الأول` — name field, then PIN on the keypad, then `ابدأ`.

Two steps is the floor: FR-005 forbids a seeded account and FR-004 requires the
restaurant name, so neither can be dropped. Under two minutes (SC-001) is
comfortable at two fields and a six-digit PIN; it would not be at five fields,
which is why nothing optional is added here — the logo, the printer, and the
backup path all belong to settings and none of them blocks trading.

**Resume on interrupt** is driven entirely by `get_first_run_state`, never by
local component state (FR-006). Because `complete_first_run` writes the name,
the administrator, and the flag in one transaction, there is no half-state to
design for: either the wizard has never completed and starts at step 1, or it
has and is never shown again.

#### B.1.3 The register question

The brief reserves a *different register — quieter, larger, unmistakable* for the
payment moment, and §1 is explicit that the signature is spent on the change
window. Several Pass B screens are money moments. How much do they borrow?

**The rule: money moments in this pass borrow the received field's register, and
never the change window's.**

| Figure | Token | Rationale |
|---|---|---|
| Opening float, counted cash, payout amount | `--text-received` 28px | The same size as the till's received field, because it is the same act: a person keying an amount they have counted. |
| Shift close **variance** | `--text-total` 32px | The one figure the owner actually reads. Larger than the inputs, smaller than the change window. |
| Everything else on these screens | `--text-line` / `--text-footer-*` | Supporting. |
| **Change due** | `--text-change` 52px | **Untouched. Nothing in this pass approaches it.** |

52 ÷ 32 = 1.63, which is the ratio `--text-total` already holds against the
change window on the till. So the loudest thing in the application is unchanged
and its lead is unchanged. That is the whole answer: these screens are the same
register as the *received field*, which is a quiet register, and the change
window remains the only loud one.

#### B.1.4 Shift close — the densest screen in the pass

FR-047 and SC-012 require cash and bank to be visibly two separate figures,
never summed into one revenue number. The layout makes that structural rather
than careful: **they are in two blocks, separated by counter, with different
headings, and no total spans them.**

```text
┌──────────────────────────────────────────────────────────────┐
│  إقفال الوردية                                               │
│  عُدّ النقد في الدرج وأدخل المبلغ.                            │
│                                                              │
│  النقد في الدرج                                              │
│  ┌────────────────────────────────────────────────────────┐  │
│  │  رصيد البداية                              2,000 ج.س   │  │
│  │  مبيعات نقدية                             38,400 ج.س   │  │
│  │  مصروفات                                 − 1,500 ج.س   │  │
│  │  ────────────────────────────────────────────────────  │  │  ← see B.2.1
│  │  المتوقع                                  38,900 ج.س   │  │
│  │  المعدود                        [ 38,600        ] 28px │  │
│  │  الفرق                                  − 300 ج.س 32px │  │
│  └────────────────────────────────────────────────────────┘  │
│                                                              │
│  تحويلات بنكية — لا تدخل في حساب الدرج                       │
│  ┌────────────────────────────────────────────────────────┐  │
│  │  بنك الخرطوم ····4471                     12,000 ج.س   │  │
│  │  بنك أم درمان ····9903                     4,500 ج.س   │  │
│  └────────────────────────────────────────────────────────┘  │
│                                                              │
│  [ إلغاء ]                              [ أقفل الوردية ]     │
└──────────────────────────────────────────────────────────────┘
```

The bank heading **carries its own disclaimer in the heading itself** —
*لا تدخل في حساب الدرج* — rather than in a footnote. A footnote is not read
under pressure, and the single most expensive misreading available on this
screen is treating a bank transfer as cash in the drawer.

**Variance is the only figure that changes colour**: `--color-alert` when
negative (short), `--color-ink` when zero or positive. A shortfall is the
condition the whole screen exists to surface. It is never red merely for being
non-zero — an over is not an error.

#### B.1.5 The two shared components (§3)

**The administrator authorization prompt.** Name first, then PIN (FR-030), as
wireframed in B.1.0. It is an interruption slab like any other, with two
properties specific to it:

- It states **what it is authorizing**, with the figure — *"الخصم 600 ج.س
  يتجاوز الحد المسموح (500 ج.س)"* — because an administrator asked for a PIN
  with no context will type it, and that is the whole control defeated.
- It lists only **active administrators**. A cashier sees a list they cannot
  satisfy, which is correct: FR-064 means they must fetch someone.
- Its refusal keeps the order intact and says so: *"لم يتم التصريح. الطلب كما
  هو."*

One component, both call sites (discount and void), one command
(`authorize_admin`). Two call sites for one primitive is how the discount flow
and the void flow drift apart.

**The numeric keypad — extracted, not rebuilt** (§3.2). The existing 4×3 matrix
and the portalled floating slab stay; a `mode` prop is added.

```text
    money mode                    PIN mode
  ┌────┬────┬────┐            ┌────┬────┬────┐
  │ 1  │ 2  │ 3  │            │ 1  │ 2  │ 3  │
  │ 4  │ 5  │ 6  │            │ 4  │ 5  │ 6  │
  │ 7  │ 8  │ 9  │            │ 7  │ 8  │ 9  │
  │حذف │ 0  │ 00 │            │حذف │ 0  │ تم │  ← 00's slot, reused
  └────┴────┴────┘            └────┴────┴────┘
```

- **Identical geometry between modes.** `--size-keypad-inline`,
  `--size-key-inline`, and the 4×3 grid are unchanged, and the `00` key's slot
  is **reused** for `تم` rather than left empty. That keeps every key in the
  same physical place in both modes, which is the muscle-memory rule applied to
  the pad itself, and it is the "distinct affordance for entry complete" §3.2
  asks for — necessary because PIN length varies from 4 to 6 and there is no
  natural end.
- **The existing `data-key` attributes and the `dir="ltr"` island survive the
  extraction**, unchanged. They are part of the layer 1 test contract.
- **No decimal key in either mode** (FR-093b, SC-012a).
- **Masked display is filled and empty squares**, not asterisks and not dots:
  `■ ■ ■ □ □ □`. Six slots always rendered, so entering a digit does not resize
  the field. A square reads at arm's length; a 6px dot does not.

#### B.1.6 The print retry banner — the one that must be ignorable

The odd one out, and the only Pass B screen that is not an interruption slab.
FR-076 and SC-021: the sale is committed, the till must stay fully usable, and
this must never obstruct anything.

**It is a strip docked to the block-start of the grid region, `--size-touch-action`
(60px) tall, taking that height from the grid's own scroll area.** It does not
overlay the grid, so nothing is hidden behind it; the grid simply has 60px less
room and scrolls, which it already does.

```text
├──────┬────────────────────────────────────────────┬────────────────────┤
│ nav  │▌ لم تُطبع الفاتورة رقم 42.  [ أعد المحاولة ] [ تجاهل ]│  60px  │
│      ├────────────────────────────────────────────┤                    │
│      │  [ the item grid, fully usable ]           │   order panel      │
```

- **`--color-alert` appears as a 4px `--size-cat-edge` mark on the inline-start,
  not as a fill.** A filled red bar is a stop, and nothing is stopped — the sale
  is recorded and the till works. The edge grammar is the same one that marks a
  category on a card and a focused field on a form.
- Two text actions: `أعد المحاولة` and `تجاهل`. `تجاهل` dismisses the banner and
  leaves the job queued (`print_jobs` is a table precisely so it survives a
  restart), so dismissing is not discarding.
- **It never takes focus and it never steals a tap.** Its buttons are reachable
  by keyboard in order, but nothing moves focus into it.

#### B.1.7 The payout screen

Two required fields, amount and reason, both on the interruption slab, amount on
the money keypad. The reason is a free-text field and it is **required** — a
drawer that loses money to an unexplained payout is the reconciliation problem
this whole feature exists to solve. The refusal reads
*"اكتب سبب الصرف — يظهر في تقرير الوردية."*, which says why rather than merely
that.

#### B.1.8 The void reason screen

A required reason, then the administrator authorization prompt (FR-064). The two
are **sequential slabs in the same region**, not nested dialogs — reason first,
then the prompt replaces it, with the order still readable in the panel
throughout. `ألغِ الطلب` is the confirming action and the confirmation that
follows uses the same word.

---

### B.2 Genericness critique

#### B.2.1 The §4 checklist

1. **Cream-and-terracotta?** No. Ground stays `--color-surface`; the slab is
   `--color-surface-raised`. **Held in this pass by**: the interruption
   introduces no ground of its own — it is the *existing* raised value filling
   an *existing* track. There is no new large-area colour anywhere in Pass B.
2. **Black-with-acid-accent?** No. Light ground throughout. Notably the pass
   **adds no new use of `--color-accent` at all** — the name tiles use ink and
   ink-muted, the confirming actions use ink, and the alert edge uses alert.
   Teal remains the selected payment method and the focus ring.
3. **Hairline broadsheet?** **One failure, found and fixed.** The shift-close
   wireframe in B.1.4 drew a rule above `المتوقع` to separate the inputs from
   the result. That is a hairline, on a light ground, with zero radius — all
   three markers at once, in the densest screen of the pass, which is exactly
   where the reflex bites. **See B.3, Change 2.** Elsewhere the pass introduces
   no rule: the slab has no border, the fields are wells not outlines, and the
   bank block is separated from the cash block by counter, not by a line.
4. **Stock SaaS dashboard?**
   - *Card grids with soft shadows* — the central claim of this pass is that
     there is **no card**. The interruption is a filled track, not a floating
     box, and it needs no shadow because it is not above anything. A centred
     card on a dimmed backdrop — the default modal in every framework, and the
     specific risk §B.2 names — is not merely banned here, it is structurally
     unavailable: there is no overlay layer to put one on.
   - *Muted greys* — none; no grey exists in the token surface.
   - *A lone accent on primary buttons* — no accent on any button in this pass
     (see item 2).
   - *Web density* — 60px minimum on every control; the keypad key is 62px.
5. **Does it read as the same product as the till?** Stronger here than in Pass
   A, because the frame is literally still on screen during every interruption
   except the two that have no frame to show. The name tile borrows the category
   plate; the fields borrow the received field; the keypad *is* the keypad.

#### B.2.2 The specific risk, answered positively rather than by absence

§B.2 puts this precisely: zero radius and no shadow remove the two easiest ways
to build a default modal, *so the pass must find a positive answer, not just an
absence.*

The positive answer is **B.1.0's track substitution**, and the test of whether it
is genuinely positive is that it produces consequences a mere absence would not:

- It makes "the interrupted state stays visible" **literal and undimmed**,
  which no overlay can do at any radius.
- It makes the frame's stability structural — the header, rail, and panel are
  not redrawn, so they cannot move.
- It removes `position: fixed`, z-index, backdrop, and focus-trap machinery
  entirely, which is a real simplification and not a stylistic one.
- It gives the print banner a natural home (docked to the same region's
  block-start) rather than requiring a second, floating pattern for the one
  notification that must not block.

An absence-based answer — "a centred card, but square and without a shadow" —
delivers none of those. It would still dim the order the cashier is deciding
about.

#### B.2.3 Honest residual risks

- **The grid region is not square.** At 1366×768 it is 826×616; at 1920×1080 it
  is 1380×928. A slab whose content is centred in both will look composed at one
  and adrift at the other. The pass pins content to the block-start with a fixed
  measure rather than centring it, but this is the thing to check first in B.4,
  at 1920.
- **Two full takeovers are two exceptions**, and exceptions are where patterns
  rot. The justification in B.1.2 is principled — there is no frame to keep
  because nothing behind it is reachable — but a third takeover would mean the
  pattern is not holding, and that should be treated as a signal rather than a
  request.
- **`تم` on the PIN pad is a new key face** in a component the layer 1 suite
  already pins. The extraction must not disturb the existing `data-key` values
  for digits and `حذف`, or feature 001's specs fail for a reason that has
  nothing to do with what changed.

---

### B.3 Revision

**Change 1 — the shift-close rule is deleted; the result block separates by
counter.** `المتوقع`, `المعدود`, and `الفرق` move into their own raised block
with `--space-4` of counter between it and the inputs block above. Same
separation mechanism as everywhere else in both passes.

*Why*: it was a hairline, and finding 3 of the §4 checklist says the absence of
rules is the only thing holding this design away from AI-default #3. It also
reads better: the three figures the cashier is actually acting on become a
group, rather than a footer under a list.

**Change 2 — the payout reason is a required field with a stated consequence,
not a required field with a validation message.** Its label carries
*يظهر في تقرير الوردية* permanently, not only on refusal.

*Why*: the brief's *let each element do exactly one job* cuts against a label
that becomes an explanation only when you get it wrong. Telling the cashier the
reason will be read by the owner, before they write it, is what actually makes
the reasons useful — and it means the refusal can then be short.

**Change 3 — the lockout countdown is live, and the wording was rewritten to
offer the way out first.** *"حاول بعد 43 ثانية، أو اسأل مستخدمًا آخر أن يسجّل
الدخول."* — the alternative is in the same sentence, not implied.

*Why*: the spec's *lockout during service* edge case is a cashier locked out mid
rush with a queue. The per-user lockout exists precisely so someone else can
sign in immediately; the interface should say that rather than leave the cashier
staring at a timer.

**Change 4 — one proposed token was withdrawn.** B.1.6 initially proposed
`--size-banner-block` for the print retry strip. It is `--size-touch-action`
(60px), which is what it was always going to be — the strip is a row of primary
buttons and the touch floor sets its height.

*Why*: the token surface is closed and a name that duplicates an existing value
is how a closed surface stops being closed. Recorded rather than silently
dropped, because "we added one token" is exactly the kind of thing that should
be visible in a revision.

**What did not change**: track substitution, the two principled full takeovers,
name-then-PIN, the register table, cash and bank in two blocks with the
disclaimer in the heading, the reused `00` slot for `تم`, and the banner's edge
rather than fill. Those are the pass.

### B.4 Screenshot critique — the first-run wizard and the backup banner (T069)

*Written 2026-08-15 against `first-run-1-*.png`, `first-run-2-*.png`,
`backup-banner-*.png` and `empty-menu-*.png`. The remaining Pass B screens
(sign-in, authorization prompt, shift open/close, payout, void, print banner)
are critiqued in Stories 3–6 and appended here.*

#### The defect the screenshots found

**The keypad had no keys.** Same root cause as §A.4's first finding, and worse
because it hit the control the whole screen exists for: keys are
`--color-surface`, the wizard's ground was `--color-surface`, so
`first-run-2-1366.png` showed **ten digits floating in space with no keycaps
under them**, and the name field as a bare accent edge with text beside it.

This is exactly the failure the brief's *legible at arm's length, at an angle,
under fluorescent light, on a cheap panel* bar exists to prevent — and it was
invisible to every other gate. It passed `check:tokens` (only token references),
ESLint, `tsc`, and all eight behavioural specs, because the keys were present,
positioned, and clickable. They just were not visible.

Fixed: the wizard's content sits on a `--color-surface-raised` slab, which is
what `FloatingKeypad` already does on the till — the pad reads there for
exactly this reason, and this screen had to earn it the same way. No shadow, no
radius (§0).

**Two identical bugs, two screens, one cause.** Worth stating as a pattern
rather than as two incidents: `--color-surface` is both the counter *and* the
inset-control colour, so any control placed directly on the counter disappears.
The system's answer is that controls live on raised material. That is now true
of every screen in this feature, and it is the thing to check first on the next
one.

#### The §4 checklist, against what was actually built

1. **Cream-and-terracotta?** No. Bone slab on a cool green-cast counter.
2. **Black-with-acid-accent?** No. The only saturated mark is the accent focus
   edge on the name field. The confirming actions (`ابدأ`, `تم`) are **ink
   plates**, not accent — §B.2.1 item 2 said this pass would add no new use of
   `--color-accent`, and the screenshots confirm it did not.
3. **Hairline broadsheet?** **Confirmed clean.** No rule anywhere. The slab has
   no border; it separates from the counter by the raised step alone.
4. **Stock SaaS dashboard?** The slab is the one thing worth challenging here —
   a centred white panel on a grey ground is close to the default modal this
   pass was warned about. What holds it apart, and it is narrow: zero radius,
   zero shadow, no dimmed backdrop (there is nothing behind it to dim — this is
   one of the two principled full takeovers, §B.1.2), and it is not centred as
   a card but sized to its content at a fixed measure. **It is the closest
   anything in this feature comes to an AI default, and it is worth re-checking
   on the sign-in screen in Story 3**, which uses the same slab with more in it.
5. **Same product as the till?** Yes — the pad is the same component with the
   `00` slot reused for `تم`, asserted by `us1-first-run.spec.ts` comparing the
   digit column order between the two modes.

#### What reads well

- **The masked PIN.** Filled and empty squares at `--space-6` are legible at a
  glance and unmistakably countable — three filled, three empty, at arm's
  length. The dots-or-asterisks default would not survive the panel.
- **The copy.** *"لا يوجد حساب جاهز ولا رقم سري افتراضي"* states FR-005 as a
  fact about the product rather than as an apology, which is the register the
  brief asks for.
- **The backup banner.** `--color-alert` as a 4px edge rather than a fill reads
  as a notice and not a stop — correct, because nothing is stopped. The till
  behind it is fully usable, which `us1-settings.spec.ts` asserts.

#### One honest gap

The disabled `تم` renders as a filled grey key, which is *more* prominent than
the enabled digits beside it. It is legible and unambiguous, but the visual
weight is backwards. Not fixed, because the alternative — a hollow disabled key
— introduces an outline, and outlines are what §0 bans. Recorded for the
sign-in screen, where the same key appears and the same trade applies.

---

### B.4 (continued) — sign-in and role visibility (T122)

*Written 2026-08-15 against `sign-in-1-*.png`, `sign-in-lockout-*.png`,
`till-cashier-*.png`.*

#### What the screenshots confirm

**The slab held.** §B.2.1 item 4 flagged the wizard's slab as "the closest
anything in this feature comes to an AI default" and said to re-check it on
sign-in, which carries more inside it. It survives for the same reasons: zero
radius, zero shadow, no dimmed backdrop, and sized to its content rather than
centred as a card. The name tiles fill it, so it reads as a board of names
rather than as a login box.

**The name tile carries its role as a word.** `مدير` / `كاشير` under each name,
with ink for administrators and ink-muted for cashiers. The colour is the
secondary cue and the word is the primary one, which is the right way round
(FR-098) — a colour-only distinction would be unreadable to the person it
matters most to.

**Role visibility is legible in one glance.** `till-cashier-1366.png` shows a
rail with `الطلب`, `الورديّة` (disabled, Story 4) and `خروج` — and no
administrative destination at all. Against an administrator's rail, the
difference is obvious and undramatic: nothing is greyed, nothing is marked
forbidden, the entries simply are not there. That is the "absence rather than
disabled" decision from T117, and it looks correct rather than lossy.

#### The §4 checklist

1. **Cream-and-terracotta?** No.
2. **Black-with-acid-accent?** No. The lockout notice is `--color-ink-muted`,
   deliberately not `--color-alert` — red is for money going wrong, and a
   cashier who mistyped a PIN has not done anything wrong. Asserted by
   `us3-sign-in.spec.ts` comparing the computed colour against the alert token,
   so it cannot regress quietly.
3. **Hairline broadsheet?** Clean — no rule anywhere.
4. **Stock SaaS dashboard?** The nearest thing is the slab, addressed above.
5. **Same product as the till?** Yes; the pad is the same component and the name
   tile borrows the category plate's grammar.

#### Not captured, and why

**The administrator authorization prompt has no screenshot.** It is built and
unit-covered, but it has no call site until Story 5 wires it to the
over-threshold discount (T165) and the void (T169) — and capturing it through a
synthetic harness would photograph a component in a state the application never
puts it in, which is worse evidence than none.

It is the one Pass B screen whose §B.4 critique is genuinely outstanding, and it
belongs in Story 5's, where it can be captured mid-sale with the order still
readable in the panel behind it — which is the whole claim §B.1.0 makes about
it.

---

### B.4 (continued) — the three shift screens (T142)

*Written 2026-08-16 against `shift-open-*.png`, `payout-*.png`,
`shift-close-count-*.png`, `shift-close-handover-*.png`.*

#### Three defects the screenshots found, all fixed

**1. The handover's four blocks were not blocks.** §B.1.4 and §B.3 Change 1
are the pass's answer to its own worst genericness failure: the cash figures
and the bank figures sit in separate blocks, separated by **counter rather
than by a rule**, and the rule that was drawn in the B.1 wireframe was deleted
for being a hairline.

The build put four `--color-surface-raised` blocks **on a
`--color-surface-raised` slab**. Identical values — so there was no counter
between them to see, and `shift-close-handover-1366.png` showed one
undifferentiated white field with lines of text on it. The separation
mechanism the pass chose *over* a rule was doing nothing at all, which meant
the screen was one careless edit away from someone reintroducing the rule to
fix a problem the rule had already been removed from.

Fixed: the handover's ground is `--color-surface` and the blocks are raised —
which is not an exception to §B.1.1 rule 1 but the general case rule 1 is a
special case of. §A.1.1's mechanism, unchanged: raised things read because
bare counter is visible around them.

> **This is the third instance of one root cause in this feature.** §A.4
> finding 1 (invisible settings fields), §B.4's keyless keypad, and now this.
> Every one is *two adjacent regions given the same value, so one of them
> disappears*, and every one passed `check:tokens`, ESLint, `tsc`, and the
> whole behavioural suite — because in all three the markup was right and only
> the material was wrong.
>
> §B.4 already stated the rule as *"controls live on raised material"*. The
> general form, which is what should have been written down then, is:
> **before placing a region, name the value of the region it will sit on.**
> Rule 1's phrasing — "`--color-surface-raised` where the grid was
> `--color-surface`" — encodes an assumption about the neighbour that stops
> being true the moment an interruption contains anything.

**2. The shift-open screen reserved a track for data that was never coming.**
`shift-open-1366.png` showed an unexplained empty grey strip across the top:
the category band's `--size-rail-block` row, rendered empty.

It arrived by reflex from §2's rule — *reserve the track, never let content
size it, so nothing shifts as data loads*. That rule exists so a region does
not **move** when its data arrives. On this screen there is no menu and no
till; the data never arrives. Reserving space for it reserves space for
nothing.

Fixed: the no-shift frame declares two rows, not three. The rule is right; it
was applied to a screen it does not describe.

**3. Content was centred in the block axis, against §B.2.3.** The pass's own
first residual says the grid region is 826×616 at 1366 and 1380×928 at 1920,
that content centred in both *"will look composed at one and adrift at the
other"*, and that **the pass pins content to the block-start with a fixed
measure rather than centring it**.

The build centred it. `shift-close-handover-1920.png` confirmed the prediction
exactly — the figure column floating in the middle of a much taller region,
with the confirming action stranded in space — and at 1366 the same centring
pushed `تم` below the fold on the one screen whose last act is pressing it.

Fixed: all four Story 4 surfaces are block-start aligned and scroll, and the
handover's ground padding drops to `--space-5` so the action clears the fold
at 1366. **Recorded as a build defect, not a plan defect**: §B.2.3 was right
and was not followed.

#### The §4 checklist, against what was actually built

1. **Cream-and-terracotta?** No. Bone slabs and blocks on a cool green-cast
   counter, unchanged. The only warm value anywhere in the captures is the
   category band behind the interruption, which is feature 001's approved ramp.
2. **Black-with-acid-accent?** No. Light ground throughout, and **the pass's
   commitment to add no new use of `--color-accent` held**: `افتح الوردية`,
   `سجّل الصرف`, `أقفل الوردية` and `تم` are all ink plates, and the only teal
   in any capture is the focus edge on the payout reason field and the till's
   own selected payment method visible in the panel behind.
3. **Hairline broadsheet?** **Confirmed clean.** Zero borders, dividers, and
   rules across all four screens — asserted rather than eyeballed, by
   `us4-cash-bank-separation.spec.ts` reading the computed border widths on
   both blocks. Defect 1 above is worth re-reading in this light: it is what
   *makes* the ban expensive to hold, and it was fixed by making the
   rule-free mechanism visible rather than by drawing the rule.
4. **Stock SaaS dashboard?** No card, no shadow, no grey. The handover is the
   nearest thing in the feature to a report, and it is a labelled column, not
   a grid of figures. Density is well above web: 68px figure wells, 60px
   actions, 62px keys.
5. **Same product as the till?** Yes, and `payout-1366.png` is the strongest
   evidence in the feature for §B.1.0's central claim: the order — two lines,
   a subtotal, a discount, a total, and the change window in full alert red —
   is **completely readable beside the payout slab, at full contrast, with no
   backdrop and no dimming**. The pad on the slab is the same component in the
   same mode as the pad on the till.

#### What reads well

- **The bank disclaimer in the heading.** *تحويلات بنكية — لا تدخل في حساب
  الدرج* sits at the top of its own block, and with the counter-tone fix the
  block is now visibly separate from the cash block above it. The most
  expensive misreading available on this screen is now hard to make by
  accident.
- **The variance carries a word as well as a colour.** *النقد المعدود أقل من
  المتوقع* under the figure. That was built for FR-082's one-bit printed form
  (C.1.1), where the colour cannot survive — and it turns out to read better
  on screen too, because the sentence says which direction rather than leaving
  red to imply it.
- **The `موقوف`-style fixed slots hold.** Nothing moves between the count step
  and the handover except the content of the region itself.

#### Two honest gaps

**1. The nav rail has no edge on the shift-open screen.** The rail is
`--color-surface-raised` and so is the shift-open slab beside it, so
`shift-open-1366.png` reads as one continuous white sheet with the rail's
words floating at its inline-start. It is the same root cause as defect 1 and
it is *not* fixed, deliberately: the two remaining options are a rule (banned)
or making the rail's neighbour counter-toned, which would mean the shift-open
content stops being a slab and starts being bare controls on the counter —
which is the §B.4 defect this feature has now made three times. The rail's
words are legible, its active mark is present, and the screen has one action
on it. Recorded rather than patched.

**2. The header still offers menu search on a screen with no menu.** `ابحث عن
صنف` is present and functional on the shift-open screen, where there is
nothing to search. It is honest chrome rather than a fake control — the frame
genuinely persists — but it is a control that can do nothing, which is what
§B.1.2 argued against when it made sign-in a full takeover. The line between
those two cases is thinner than the plan implies, and it is worth revisiting
if a third such screen appears.

---

### B.4 (continued) — the authorization prompt, at last (T176)

*Written 2026-08-16 against `admin-auth-1366.png`, `discount-1366.png`, and
`till-mid-sale-1366.png`.*

§B.4 recorded the administrator authorization prompt as **the one Pass B screen
whose critique was genuinely outstanding**: it had no call site until Story 5
wired it to the over-threshold discount, and capturing it through a synthetic
harness would have photographed a component in a state the application never
puts it in. It now has one, and it is captured in the state §B.1.0 makes its
central claim about.

#### §B.1.0's claim, verified

**`admin-auth-1366.png` is the strongest evidence in the feature for track
substitution.** The prompt fills the grid region, and beside it — at full
contrast, with no backdrop, no dimming, and nothing overlapping — the order is
completely readable: two named lines with their prices, the subtotal 4,200, the
discount and total rows, and the change window in full alert red.

That is the thing being decided about, visible while it is being decided. No
overlay at any radius can do it, and it is what §B.2.2 meant by requiring a
positive answer rather than an absence.

**The prompt states what it is authorizing**, with both figures: *"الخصم 600
ج.س يتجاوز الحد المسموح (500 ج.س)"*. §B.1.5's argument was that an
administrator handed a bare PIN prompt will type it, and the capture confirms
the sentence carries the figure and the rule rather than a generic request.

**Only active administrators are listed.** One tile, `حسن`. The cashier who is
signed in does not appear, which is correct and is what FR-064 means by "cannot
self-authorize" at the interface layer.

#### The §4 checklist

1. **Cream-and-terracotta?** No.
2. **Black-with-acid-accent?** No, and Pass B's commitment to **add no new use
   of `--color-accent`** still holds at the end of the pass: the admin tile is
   an ink plate, `أتمم البيع` is an ink plate, and the only teal on the screen
   is the selected payment method in the panel — which is the role the token
   file assigns it.
3. **Hairline broadsheet?** Clean. No rule on the prompt, the discount slab, or
   the panel.
4. **Stock SaaS dashboard?** The prompt is a filled track, not a floating card,
   so the "centred card on a dimmed backdrop" this pass was warned about is
   structurally unavailable. Confirmed rather than asserted, now that there is
   a picture of it.
5. **Same product as the till?** Trivially — half the screen *is* the till.

#### What the till captures settled

**The commit action's third cell in the method row works.** `أتمم البيع` sits
beside `كاش` and `بنك` at the same height, reads at a glance, and does not
crowd them. It is an ink plate against the accent-filled selected method, so
"which payment" and "go" stay visually distinct inside one row — which was the
open question when the budget forced them together.

**The discount trigger reads as secondary, correctly.** `خصم` is quiet text in
the panel's title row beside the line count, not a plate. The panel has exactly
one near-black block on it and that is the commit action.

#### One gap, unchanged from §B.4

The prompt sits on `--color-surface-raised` and so does the order panel beside
it, so there is no material step between the two — the same edgeless boundary
recorded for the payout screen. It reads acceptably here because both sides are
dense with content and the eye separates them by structure rather than by tone,
but it is the third screen in the feature where two raised regions meet, and
the honest note is that the interruption pattern's "raised where the grid was
counter" phrasing keeps assuming a neighbour it does not have.

---

## §C — Pass C: Report presentation

**Screens**: shift report, daily sales report, product report, order history
**Gates**: Story 7 (and order history in Story 5)
**Deliverable**: one report pattern the four instantiate

### C.1 Pass plan

*Produced 2026-08-16 behind the `frontend-design` skill, against
`design-brief.md` including its 2026-08-15 amendment.*

**No new tokens.** Everything below references the closed surface in
`contracts/tokens.md`.

#### C.1.0 The governing idea: the answer, then the working

Pass A found *the entry, not the row*. Pass B found *the interruption takes a
track, it does not float*. Pass C's idea comes from the brief's own sentence
about who reads these screens:

> *once a day, the owner, who wants one question answered: how much came in,
> and does the cash in the drawer match.*

A dashboard answers that question badly, and it does so structurally rather
than stylistically: **a row of equal-weight figures makes the reader do the
synthesis.** Four cards across the top, each with a number and a label, is a
layout that has decided all four matter the same amount — which is exactly the
decision a report is supposed to have made for you.

So: **every report opens with one figure, larger than everything else on the
screen, and a plain sentence saying what it answers. Everything below it is the
working that produced it, in a single column, in the order the arithmetic
runs.**

| Screen | The one answer |
|---|---|
| Shift report | **الفرق** — does the cash in the drawer match? |
| Daily sales report | **الصافي** — how much came in? |
| Product report | **الأكثر مبيعًا** — what sold? (a name and a count, not money) |
| Order history | *(none — it is a list, not a report; see C.1.5)* |

The honest reference is not a database client and not an analytics tool. It is
the **daily reckoning sheet**: figures written down a column, the arithmetic
visible, the answer at the top where you look first. That is what the owner of
a restaurant already does on paper, and the screen should be the same act done
faster rather than a different act done in software.

#### C.1.1 The printed form is the constraint that chose the layout

FR-082 prints the shift report through the same renderer as a receipt: **576 or
384 dots wide, one bit deep.** One bit means no colour, no grey, no tint, no
shading — every pixel is black or white.

§C.1 flagged this as *"that constraint should shape the on-screen layout, not
be discovered afterwards"*, and taking it seriously is what settles the whole
pass:

- A single labelled column at ~460px **is already a receipt**. It survives the
  reduction to one bit with nothing lost, because nothing in it was carrying
  meaning in a colour or a fill.
- A card grid does not. Cards separate by ground tone, and at one bit there is
  no ground tone — a two-by-two of stat cards prints as four numbers floating
  in white with no indication of what grouped them.

So the on-screen report and the printed report are **the same document at two
resolutions**, not two designs kept in sync. That is the strongest argument
against the dashboard available in this feature, and it is a structural one
rather than a matter of taste.

The one thing the screen has that the paper does not is the variance's
`--color-alert`. On paper it becomes the word `ناقص` beside the figure — which
the screen also carries (§B.1.4's tone sentence, already built), so the colour
is genuinely secondary in both.

#### C.1.2 The report pattern, stated as rules

```text
1366×768 — the daily sales report, inside the admin frame

┌──────┬─────────────────────────────────────────────────────────────────┐
│      │  التقارير          [ اليوم ] [ أمس ] [ اختر يومًا ]              │  44 title track
│ nav  ├─────────────────────────────────────────────────────────────────┤
│ 80   │                                                                 │
│      │   الصافي                                                        │  ← the answer
│      │   47,300 ج.س                                              32px  │
│      │   دخل يوم الأحد 16 أغسطس، بعد الخصومات.                          │
│      │                                                                 │
│      │   ── الحساب ────────────────────────  (heading, no box, no rule) │
│      │   الإجمالي قبل الخصم                        48,700 ج.س          │
│      │   الخصومات                                 − 1,400 ج.س          │
│      │   الصافي                                    47,300 ج.س          │
│      │                                                                 │
│      │   ── من أين جاء ───────────────────────                          │
│      │   نقدًا                                     30,800 ج.س          │
│      │   بنك الخرطوم ····4471                      12,000 ج.س          │
│      │   بنك أم درمان ····9903                      4,500 ج.س          │
│      │                                                                 │
│      │   ── الطلبات ──────────────────────────                         │
│      │   عدد الطلبات                                        38          │
│      │   متوسط الطلب                                1,245 ج.س          │
└──────┴─────────────────────────────────────────────────────────────────┘
```

1. **One answer, at `--text-total` (32px), at the block-start.** It is the
   largest thing on the screen and it is never in a box. §B.1.3's register
   table is unchanged: `--text-change` (52px) stays the change window's alone,
   and nothing in this pass approaches it.
2. **One sentence under the answer**, naming the period and any qualification
   — *"بعد الخصومات"*, *"لا تشمل الطلبات الملغاة"*. It is the instruction, not
   a subtitle. This is also where the zero state does its work (C.1.4).
3. **The working is one column**, at the panel's measure
   (`--size-panel-inline`), label inline-start and figure inline-end, every
   figure through `<Amount>` and therefore LTR in Western digits (FR-095).
   **Never two columns of figures**, at either resolution: two columns is a
   table, and a table wants rules.
4. **Groups are a heading and space** — Pass A's §A.3 Change 3, reused
   verbatim. `--text-footer-label` in `--color-ink`, `--space-7` above,
   `--space-4` below. No box, no border, no rule.
5. **Gross, discounts, net are three lines, always** (FR-087). Never two of
   three, never a collapsed total. They are the first group on every report
   that has money in it, because they are the arithmetic the rest qualifies.
6. **Cash and each bank account are separate lines under one heading**
   (FR-047, FR-088). The heading is *من أين جاء* — where it came from — and
   there is **no line that sums them**. A reader who wants the total adds two
   numbers, which is the correct amount of friction for a figure that has
   caused the misreading FR-046 exists to prevent.
7. **At 1920 the column does not widen.** It stays at the panel measure and the
   counter takes the extra room. A figure column stretched to 1380px puts the
   label and its number at opposite ends of the screen, which is the single
   most common way a report becomes unreadable.

#### C.1.3 The hourly breakdown is a tally, not a chart

FR-084's hourly breakdown is the only thing in this feature that resembles a
chart, and §C.2 correctly names it as where the dashboard ban is hardest.

**The decision: each hour is a row carrying its own figure in numerals, with an
ink bar whose length is that figure. The bar is a comparison aid. The number is
the data, and the bar never replaces it.**

```text
── الساعات ──────────────────────────────────

  12:00   ████████                    4,200 ج.س   6 طلبات
  13:00   ██████████████████         11,900 ج.س  17 طلبات
  14:00   ███████████████             9,800 ج.س  14 طلبًا
  15:00   ███                         1,600 ج.س   3 طلبات
  16:00                                   0 ج.س   0 طلبات
  17:00   ██████                      3,100 ج.س   5 طلبات
```

- **No axis, no gridlines, no scale, no legend.** All four are broadsheet
  furniture made of hairlines, and §0 bans hairlines outright. The row's own
  figure is the scale.
- **The bar is `--color-ink` on the raised entry.** Not the accent — teal stays
  reserved for the selected payment method and the focus ring, and a screen of
  teal bars would be *"a lone accent colour"* arriving in the one place this
  pass is most at risk. Near-black on bone is also the highest-contrast pairing
  available, which is what the brief's *legible at arm's length on a cheap
  panel* bar asks for.
- **An empty hour renders its row at zero length**, not omitted. A restaurant's
  quiet hour is information — *"nobody came at four"* is a thing the owner
  wants to see — and dropping the row would make the day look continuous when
  it was not.
- The vernacular this borrows is **hash marks on a page**, which is what the
  bars literally are: a tally of the hour. That is a form the reader already
  knows from outside software, which is the test §1 sets for everything here.

At one bit, on paper, this survives unchanged: an ink bar is already black.

#### C.1.4 The zero state is designed, and there are two of them

SC-025 says *in 100% of cases*, and §C.2 is right that the zero state is the
thing that gets skipped. Two cases, and they are different:

**1. A period with no sales.** The layout is unchanged and every figure reads a
real `0 ج.س`. What changes is the sentence under the answer:

> **0 ج.س**
> لم تُسجَّل مبيعات في هذه الفترة. جرّب فترة أخرى.

Not an illustration, not a centred *"لا توجد بيانات"*, and **not a collapsed
layout**. The groups stay, holding their headings and their zeros, because a
report that shrinks when the number is zero teaches the reader that zero is a
malfunction. It is a Sunday.

**2. A shift where everything was voided.** The harder one, and the reason the
sentence carries the load: every money figure is zero and **the void count is
not**, so a screen showing only zeros would be actively wrong.

> **0 ج.س**
> لم تُسجَّل مبيعات في هذه الوردية. أُلغيت 4 طلبات — تفاصيلها في الأسفل.

The sentence names the one non-zero fact and points at it. The voids group is
then the only group on the screen with content in it, which is the honest
shape of that shift.

#### C.1.5 Order history is a list, and it reuses Pass A

FR-063 is the one report-ish surface that reads `orders` rather than
`v_active_orders`, because a voided order must be **shown as voided, not
hidden**.

That makes it a list, not a report — so it does **not** get an answer figure
and it does **not** invent a pattern. It is Pass A's entry stack (§A.1.1),
instantiated a fifth time:

```text
│  طلبات الوردية                                                  │  44
├─────────────────────────────────────────────────────────────────┤
│ ▌ 41                نقدًا                        3,800 ج.س      │  76
│ ▌ 42                بنك الخرطوم                  1,200 ج.س      │  76
│ ▌ 43     ملغي       نقدًا                          950 ج.س      │  76  ← voided
│ ▌ 44                نقدًا                        2,400 ج.س      │  76
```

- **A voided entry takes the deactivated treatment, unchanged**: it drops to
  the counter tone, its edge goes to `--color-ink-muted`, and it carries the
  word **`ملغي`** in the same fixed slot `موقوف` occupies elsewhere. One state,
  one treatment, two meanings — which is correct, because both mean *this is
  still here and it no longer counts*.
- **The slot exists in every entry**, occupied or not, so voiding one does not
  move the figures beside it.
- **The amount is still shown, and it is not struck through.** FR-063 wants the
  order shown as voided, not erased, and a strikethrough is a rule drawn
  through text — §0's ban on hairlines applies to the ones drawn over content
  too.
- Order numbers run LTR in Western digits, like every other numeral (FR-095).

Order history is reached from the shift interruption, not from the rail. It is
scoped to the current shift (FR-063) and a cashier needs it to void, so it
belongs beside *سجّل صرفًا* and *أقفل الوردية* rather than behind the
administrator-only `التقارير` destination.

#### C.1.6 Date selection is a list of days, not a calendar

FR-085 gives the daily sales and product reports today / yesterday / a custom
range. **A cashier's shift report carries no selection at all** (FR-090a) — the
control is simply absent, and the scope check lives in Rust regardless, because
the absence of a picker is not a control.

`اليوم` and `أمس` are two text actions in the title track, in Pass A's action
grammar. `اختر يومًا` opens **a list of the last thirty days as entries** —
the same 76px entry, tappable, one date each.

Not a calendar widget, for the reason §A.2.2 finding 2 gave about the native
select: a date picker is an OS-drawn or library-drawn surface this design
system does not control, it will arrive with rounded corners and a shadow, and
its affordance is a glyph. A list of days is touch-native, needs no keypad, and
is built from material the pass already has.

#### C.1.7 What this pass does NOT add

- **No signature element.** §1 is explicit that the signature is spent on the
  change window and that scattering signatures is what the brief warns against.
  "The answer, then the working" is a structural decision, not a signature.
- **No new colour, size, spacing, or motion token.**
- **No motion.** A report does not animate in. Figures appearing one after
  another is the single most dashboard-flavoured motion available.
- **No export.** FR-092, satisfied by absence — there is no command for it and
  no control for it.

---

*The original §C.1 brief, retained so the plan above can be checked against
what it was asked to cover:*

- **The reader is the owner, not the cashier.** The brief: *once a day, the
  owner, who wants one question answered: how much came in, and does the cash in
  the drawer match.* That question should be answerable from across the room
  before any other figure is read.
- **Three distinct lines, always**: gross, discounts, net (FR-087). Never two of
  three, never a single collapsed total.
- **Cash and bank never merge** (FR-047, FR-088, SC-012). Bank is broken out per
  account. If a combined figure appears at all, both components appear with it.
- **The zero state** (FR-091, SC-025) — *a deliberate zero state rather than a
  blank or broken layout*. Includes the harder case: a shift where every order
  was voided, so all figures read zero and the void count does not.
- **The hourly breakdown** (FR-084) is the only thing in this feature that
  resembles a chart. The brief bans dashboard vocabulary, and this is where that
  ban is hardest and most necessary.
- **Numerals are the content.** `--font-numeric` (Vazirmatn) and `tabular-nums`
  already exist and every figure goes through `<Amount>`. Amounts run LTR inside
  the RTL layout (FR-095).
- **The shift report prints** (FR-082) through the same renderer as a receipt,
  at 576 or 384 dots and one bit. Its on-screen and printed forms are different
  documents with the same content — that constraint should shape the on-screen
  layout, not be discovered afterwards.
- **Order history** (FR-063) shows voided orders **marked as voided**, not
  hidden — the one report-ish surface that reads `orders` rather than
  `v_active_orders`.

### C.2 Genericness critique

*Written against `design-brief.md`, per §5 and the §4 checklist.*

#### C.2.1 The §4 checklist

1. **Cream-and-terracotta?** No. The ground is `--color-surface` #f1f4f2 — L*
   95.9, cool, green-cast — and the report column sits on
   `--color-surface-raised`. **How the separation is held in this pass
   specifically**: Pass C introduces no ground of its own and no new large-area
   value. The one new *shape* it introduces, the tally bar, is `--color-ink`,
   which is the furthest thing in the surface from a warm neutral. There is
   nowhere a cream could enter.

2. **Black-with-acid-accent?** No — light ground throughout. **But this pass is
   the first to put a large amount of ink on screen**, in the tally, so the
   check is worth doing properly rather than by reflex. Two things hold it:
   the bars are confined to one group on one of four screens, and they are
   *shapes on a light ground*, not a dark ground with figures on it. The
   inversion that would make this AI-default #2 — a near-black field — appears
   nowhere. And **the pass adds no new use of `--color-accent` at all**: the
   answer figure is ink, the group headings are ink, the bars are ink, and teal
   remains the selected payment method and the focus ring. Pass B made the same
   commitment and kept it; this pass makes it again in the place where an
   accent is most tempting, on a figure the owner is meant to notice.

3. **Hairline broadsheet?** **This is the hardest instance of this check in the
   whole feature, and it is worth saying why rather than just answering no.**
   A report *is* a table. Three of these four screens are tables. Zero radius
   and a light ground are already two of the three markers, and every printed
   report the owner has ever seen — including the one this feature will print —
   has rules on it. The reflex here is not a stylistic slip; it is the correct
   answer to a different question.

   **The pass introduces none.** Specifically:
   - No rule under a group heading. Groups separate by `--space-7` of counter.
   - No rule above a total. §B.3 Change 1 already deleted exactly this rule
     from the shift-close screen, and the same reasoning binds here.
   - No row separators in the working column, the hourly tally, or order
     history. Separation is the `--space-2` gap of bare counter between raised
     entries — Pass A's mechanism, unchanged.
   - No axis line, gridline, tick, or baseline in the tally.
   - No strikethrough on a voided order, which is a rule drawn through text.

   **I confirm this pass adds no border, no divider, no rule, and no
   `border-*` on any figure line, group, tally row, or history entry.** The
   only `border-*` in the pass is Pass A's existing 4px `--size-cat-edge` on a
   history entry, which is a colour mark of the weight the till already uses.

4. **Stock SaaS dashboard?** The named risk of this pass, marker by marker:
   - *Card grids with soft shadows* — **the pass initially failed here. See
     C.3, Change 1.**
   - *Muted greys* — there is no grey in the token surface;
     `--color-ink-muted` is a desaturated sage drawn from the surface hue. The
     tally is ink, not grey, precisely so it does not read as chart furniture.
   - *A lone accent colour on primary buttons* — no accent on any control in
     this pass. `اليوم` / `أمس` / `اختر يومًا` are Pass A's action grammar:
     the selected one is an ink plate, the others are text.
   - *Web density* — figure lines are `--size-line-block` (76px) and entries
     are the same. A web report table row is 32–40px. The screens hold far
     fewer lines per viewport than a webpage would, deliberately.
   - *A sparkline* — **the pass initially failed here too. See C.3, Change 2.**

5. **Does it read as the same product as the till?** Yes, and by construction
   rather than by resemblance. Every figure goes through `<Amount>`, which is
   the same component the change window uses. The working column is at
   `--size-panel-inline`, which is the order panel's measure. History entries
   are `--size-line-block`, which is the order line's track. The date list is
   the same entry as the categories list. A cashier who knows the till has met
   every dimension on these screens.

#### C.2.2 The specific risk, answered positively rather than by absence

§C.2 sets the same bar Pass B was set: *the pass must find a positive answer,
not just an absence.* "A dashboard, but without the cards" is an absence.

The positive answer is **C.1.0's inversion — one answer, then the working —
and the test of whether it is genuine is that it produces consequences a mere
absence would not**:

- It **decides what matters**, per screen, in writing, and puts that decision
  in the layout. A card row explicitly declines to decide.
- It makes the printed report and the screen report **the same document**
  (C.1.1), rather than two artifacts that have to be kept agreeing. A card grid
  cannot survive one bit; a labelled column already is one.
- It gives the zero state somewhere to live: the sentence under the answer is a
  real slot in the pattern, so the all-voided shift (C.1.4 case 2) is
  *expressible* rather than something bolted on.
- It gives the tally a reason to carry its own numerals (C.1.3): if the working
  is the point, a bar that replaces a number is removing the working.

None of those follow from "we did not use cards".

#### C.2.3 Was the zero state designed, or defaulted?

Asked because §C.2 asks it, and because the honest answer is *nearly
defaulted*. The first draft of C.1.4 had one zero state — an empty period —
and treated the all-voided shift as the same thing with different data. It is
not: every money figure is zero **and the void count is not**, so the shared
treatment would have produced a screen that was factually wrong by omission,
in the one case FR-091 and SC-025 name explicitly.

The two cases are now designed separately, and the difference between them
lives in the one sentence under the answer. That is the pattern earning its
keep rather than absorbing an edge case.

#### C.2.4 Where the plan was generic, before revision

Three findings.

**Finding 1 — the daily sales report opened with gross, discounts and net as
three equal figures across the block-start.** That is a KPI strip. It is *"card
grids"* with the boxes taken off, which is not the same as not having built
one: three numbers of equal size in a row, above the fold, is the single most
recognisable dashboard gesture there is, and removing the borders leaves the
gesture intact. It also contradicted the brief directly — the owner has **one**
question, and a row of three answers is a refusal to answer it.

**Finding 2 — the hourly breakdown was a bar chart with an axis and no
numerals.** Two failures at once. The axis is hairline furniture, and it would
have been the only ruled thing in the feature. Worse, a bar *without* its
figure is a sparkline: it conveys shape and withholds the data, on a screen
whose entire job is figures. It would also have printed as a shape with no
number on a receipt the owner keeps.

**Finding 3 — custom date selection was a calendar picker.** The identical
failure to §A.2.2's finding 2 about the native `▾` select, arriving in a
different costume: an OS- or library-drawn surface this system cannot style
(rounded, shadowed), whose affordance is a glyph (FR-098), and which no other
part of this application resembles. That it took a second pass to catch the
same mistake in a new place is itself worth recording.

#### C.2.5 Honest residual risk

**The product report is the screen this pass is least confident about.** It is
a list of items with quantities and revenue — genuinely a table's worth of
data, with the weakest "one answer" of the four (the best-selling item is a
true answer but a thin one, and an owner reading it probably wants the whole
list). The mitigations are the same ones Pass A applied to the items screen —
76px lines, one line each, no columns beyond label-and-figure — and §A.4
recorded that on the items screen **those mitigations only partly held**.

Predicted, in advance, so the C.4 critique can check it rather than discover
it: the product report at 1920 with 40+ items will read as a table. The tally
above it is what breaks the stack up, which is a weaker version of the same
"bands of colour" argument that failed on the items screen. If it fails again,
the correct response is to change the pattern with a pass, not to patch one
screen — which is what §A.4 decided and should stay decided.

---

### C.3 Revision

Three changes, one per finding.

**Change 1 — the report opens with one answer, not three figures.**
`الصافي` alone, at `--text-total`, with its sentence. Gross and discounts move
down into the first group of the working column, where they are two of the
three lines FR-087 requires — so the requirement is satisfied *better* than by
the strip, because the three now sit together in the order the arithmetic runs
rather than side by side as peers.

*Why*: it removes the KPI-strip gesture entirely rather than de-styling it, and
it makes the screen answer the brief's one question in one figure. It is also
what makes C.1.1 work — three figures across the top do not survive 576 dots
and one bit, and a single column does.

**Change 2 — the tally carries its numerals, and loses its axis.**
Every hour row shows its own amount and order count in figures. The bar is a
comparison aid beside them, with no axis, no gridline, no scale label, and no
legend. An empty hour renders at zero length rather than being dropped.

*Why*: a bar without its number is a sparkline, and the brief bans the
vocabulary. This inverts the relationship — the numbers are the report and the
bar is the annotation, which is the correct way round for a document whose
whole purpose is figures, and the only version that prints.

**Change 3 — the custom range is a list of the last thirty days, as entries.**
The same 76px entry the categories list uses, one date per row, tapped.

*Why*: it deletes an OS-drawn surface this system cannot style and an icon-only
affordance (FR-098), and it reuses material the pass already has. It is also
better under the actual constraint: this is a touch instrument with no
keyboard, and picking a day off a list is one tap where a calendar is a
navigation.

**What did not change**: the answer-then-working inversion, the single column
at the panel measure and its refusal to widen at 1920, groups as headings and
space, cash and bank as separate lines with no summing line, the two designed
zero states, order history reusing Pass A's entry and its deactivated
treatment for `ملغي`, and the printed-form argument in C.1.1. Those are the
pass.

### C.4 Screenshot critique — order history (T176)

*Written 2026-08-16 against `order-history-1366.png` and
`order-history-1920.png`. The three report screens are critiqued in Story 7
and appended here (T227).*

Order history is the only Pass C surface built in Story 5, and it is the one
that instantiates §C.1.5 rather than the report pattern — so this critique is
narrower than §C.4 will eventually be, and deliberately does not claim to have
tested the answer-then-working inversion, which has no screen yet.

#### The defect the screenshots found

**The stack widened to the screen, and at 1920 that made it unreadable.**
`order-history-1920.png` showed each entry filling the full 1380 of the grid
region: the order number hard against one edge, its amount most of a screen
away, and the payment method adrift in the middle with nothing near it. The
same layout at 1366 reads perfectly well, which is exactly what makes this
worth catching in a screenshot — nothing about the code looks wrong, and one
of the two binding resolutions is fine.

§C.1.2 rule 7 already forbids this, in writing, for the report column: *"At
1920 the column does not widen… A figure column stretched to 1380px puts the
label and its number at opposite ends of the screen, which is the single most
common way a report becomes unreadable."* The rule was written about reports
and the same failure arrived on the list.

Fixed: the entry stack is capped at twice the order panel's measure — derived
from `--size-panel-inline` rather than adding a token, and wide enough that
the cap does nothing at 1366, where the region is already narrower.

**Worth noting what this did *not* need.** Pass A's list pattern is full-width
by design and four admin screens use it that way; §A.4 looked at
`items-1920.png` and accepted it. The difference here is content density — an
admin entry carries a long Arabic name that fills the row, and an order entry
carries a number, a word, and a figure. The cap is applied to this screen
rather than to the pattern, and Pass A is untouched.

#### The §4 checklist, against what was actually built

1. **Cream-and-terracotta?** No. Bone entries on the cool green-cast counter,
   unchanged. Pass C introduced no ground of its own, as promised.
2. **Black-with-acid-accent?** No. The live entry's edge is `--color-accent`
   at 4px — a mark, not a fill — and it is the only saturated colour on the
   screen apart from the category band behind.
3. **Hairline broadsheet?** **Confirmed clean, and this was the pass's hardest
   claim.** A list of orders with a number, a status, a method and an amount is
   a table in everything but presentation, and the screenshots show zero
   borders, zero dividers, and zero rules. Separation is the `--space-2` gap of
   bare counter, doing the work visibly. **The voided entry is not struck
   through**, which §C.1.2's rule 3 named specifically as the rule-drawn-through-
   text case.
4. **Stock SaaS dashboard?** No card, no shadow, no grey, no accent-filled
   button. The one action per row is quiet text; the title track's `إلغاء` is
   quiet text. Entries are `--size-line-block`, well above a web table row.
5. **Same product as the till?** Yes, and visibly: the entry is the order
   line's own track, the edge is the till's edge grammar, and the panel beside
   it is the real order panel, undimmed.

#### What reads well

- **The voided entry is unmistakable and undramatic.** It drops to the counter
  tone, its edge goes to `--color-ink-muted`, and it carries `ملغي` in the
  fixed slot. Beside two live entries it recedes without disappearing — which
  is the whole of §A.1.1's argument for a material change over an opacity drop,
  confirmed on a screen where the two states are adjacent.
- **The amount survives the void.** `3,800 ج.س` is still there on the voided
  row. FR-063 wants the order shown as voided, not erased, and the screenshot
  is the check on that.
- **The action is gone rather than disabled** on the voided row, with its width
  reserved so the amount beside it did not move. Nothing in the row shifted.

#### One honest gap

**The zero state has no screenshot.** `us5-order-history-void.spec.ts` asserts
it and it is a designed sentence rather than a blank, but the capture here
seeds three orders because the void treatment is what §C.1.5 is mostly about.
The two Pass C zero states that matter more — an empty period and the
all-voided shift (§C.1.4) — belong to the report screens and are outstanding
for T227.

---

### C.4 (continued) — the report screens (T227)

*Written 2026-08-16 against `shift-report-1366.png`, `shift-report-1920.png`,
`daily-sales-report-1366.png`, `daily-sales-report-1920.png`,
`product-report-1366.png`, and `product-report-1920.png` — all six on the
seeded fixture day (T212), because §C.1.2's rules are about density and none of
them can be judged on an empty report.*

The shift report is captured **closed and 300 short**, which is the densest
state the pattern reaches: a variance in `--color-alert` above two bank
accounts, two discount lines, and a void list.

**The committed images were regenerated after the two revisions below**, so they
show the built product rather than the state findings 2 and 3 were written
against. Both findings quote what the original capture showed, and both are
covered by `us7-*.spec.ts` from here on — the screenshot found them, the specs
keep them found.

#### What the captures confirm

**1. The dashboard is gone, and it is gone structurally.** There is no card, no
tile, no strip, no shadow, and no bordered container on any of the six. Every
group is a heading and a gap of bare counter — §A.3 Change 3, reused verbatim —
and the two report screens with money on them each open with exactly one figure
at `--text-total` rather than a row of peers. §C.3 Change 1 did the work it was
written to do: gross and discounts sit *under* the net, in the order the
arithmetic runs, and the eye reaches the answer before it reaches the working.

**2. The column refuses to widen, and the refusal is what makes 1920 read.**
At 1366 the column fills most of the grid region; at 1920 it holds the same
measure and the counter takes the extra ~800px. `us7-shift-report.spec.ts`
asserts the two widths are equal in pixels. On the 1920 captures the report sits
as a sheet of paper on a wide counter, which is exactly §C.1.1's claim — and the
alternative is visible in the §C.4 order-history finding that produced rule 7 in
the first place.

**3. The tally survived the reduction to a form.** On
`product-report-1920.png` the three hours read as hash marks on a page: ink
bars growing from the hour label toward the inline-end, each beside its own
amount and order count, with **no axis, no gridline, no scale label, and no
legend anywhere on the screen**. §C.3 Change 2 inverted the relationship
correctly — the numbers are the report and the bar is the annotation.

**4. Cash and bank are visibly two things.** `من أين جاء` holds three lines —
`نقدًا 25,400`, `بنك أم درمان 1,000`, `بنك الخرطوم 8,000` — and no fourth line
adds them. On the shift report the bank group carries its disclaimer *in the
heading*. `us7-shift-report.spec.ts` reads every rendered figure on the screen
and asserts the forbidden sums appear in none of them, which is a stronger claim
than "the label is absent".

#### Three findings

**Finding 1 — the tally's numerals are the smallest type on the screen, and
§C.3 Change 2 said they were the data.**

`product-report-1920.png` shows it plainly: the ink bar is the most prominent
thing in each row and the amount beside it is at `--text-footer-label`, the
smallest size in the surface. The revision's own sentence was *"a bar without
its number is a sparkline"* — the number is present, so the letter of the change
holds, but the bar still wins the row, which is the spirit of it inverted.

**Not revised, and the reason is recorded rather than assumed.** The row has
four things in it — hour, bar, amount, count — inside the panel measure, and the
amount is the only one of the four that can carry `--text-line-amount` without
the row wrapping at 384 dots on paper, where the same tally prints. Raising it
one step costs the bar its track. Between a small number beside a strong bar and
a wrapped row, the first is the lesser failure, and the *comparison* the bar
exists to make is the thing a glance actually wants from an hourly breakdown.
Recorded here so a future reader knows it was weighed.

**Finding 2 — an item name and its category ran together into one phrase.**
`دجاج مشويات` on `product-report-1920.png` reads as a two-word dish rather than
as a dish in a section. Two Arabic strings, differing only in size and tone,
separated by a single space, is not enough separation at arm's length — and the
same pairing appears on the printed shift report's discount lines, where the
tone difference does not exist at all because the paper is one bit deep.

**Revised.** `ReportLine` now separates a note with a **middle dot**, not a
space: `دجاج · مشويات`, `طلب 5 · بموافقة حسن`. A dot is a character rather than
a rule, so §0's ban costs it nothing, and it survives the reduction to one bit.

**Finding 3 — the date selection stayed on screen while one shift's report was
open, where it changed nothing the reader could see.**

`shift-report-1366.png` was captured with `اليوم`, `أمس`, and `اختر يومًا` in
the title track above a single shift's report. The period chooses which shifts
the *picker* offers; once a shift has been chosen the report is that shift's
regardless of the dates. Three prominent actions that appear to do nothing is
the failure the brief names when it says a control must say what it does — and
it is worse than a disabled control, because these were live and simply had no
visible effect.

**Revised.** The selection is **absent** while a shift report is open, and
returns with the picker. The tabs stay, because they do move you.

#### The §4 checklist, against the built screens

1. **Cream-and-terracotta?** No. The ground is `--color-surface` — cool,
   green-cast — with the report on it and nothing warm anywhere on the six
   captures.
2. **Black-with-acid-accent?** No. The only teal on any report screen is the
   rail's active mark and the picker entries' category edge. **The tally bars
   are `--color-ink`**, which was the specific decision §C.1.3 made to keep a
   screen of accent bars from arriving in the one place this pass was most at
   risk.
3. **Hairline broadsheet?** **Zero rules on all six captures.** No divider
   between groups, none under a heading, none between the tally rows, and none
   around the column. The gap is the rule, on all three screens, as it is on the
   five Pass A lists.
4. **Stock SaaS dashboard?** No — and this was the pass at direct risk. No card,
   no tile, no KPI row, no chart chrome, no export button (FR-092, satisfied by
   absence: `us7-read-only.spec.ts` enumerates the actions on a report screen
   and asserts the list is empty).
5. **Same product as the till?** Yes, and the shift report is the strongest
   evidence: it is the close screen's handover sheet again, in the same
   vocabulary — `النقد في الدرج`, the bank disclaimer in its heading, the
   variance's alert tone on a shortfall only — reached from a different route
   and rendered by a different component.

#### One honest gap

**The 1920 captures show the report occupying about a third of the region, and
the plan says that is correct.** Rule 7 is deliberate and the specs pin it, but
it is a decision a reader may want to revisit with the client in front of the
real panel rather than one this critique can settle from a screenshot. What the
captures do settle is the alternative: the §C.4 order-history finding above
shows what a stretched figure column looks like, and it is worse.

---

## §4 — The FR-044 checklist

Feature 001's FR-044 named the three AI-default looks as things to avoid. It
binds here too, carried forward as the explicit check each critique must run.

For each pass, answer in writing:

1. **Cream-and-terracotta?** No — the ground is cool and green-cast. The
   separation is narrow, so restate per pass how it is held.
2. **Black-with-acid-accent?** No — the ground is light and the accent is a
   deep petrol teal, used for one structural mark.
3. **Hairline broadsheet?** Zero radius and a light ground are two of its three
   markers. **The absence of rules is the only thing holding this away from it.**
   Every pass must confirm it introduced none — a table with row separators is
   the obvious way this breaks.

Plus, for this feature specifically:

4. **Stock SaaS dashboard?** Card grids with soft shadows, muted greys, a lone
   accent on primary buttons, web density. Pass A and pass C are both at direct
   risk.
5. **Does it read as the same product as the till?** Twelve screens that each
   look reasonable but do not look like one instrument is the failure mode of
   batching.

---

## §5 — Definition of done, per pass

A pass is complete when all of these hold:

- [ ] `frontend-design` skill loaded before the plan was written
- [ ] Pass plan produced (§X.1)
- [ ] Genericness critique written, including the §4 checklist (§X.2)
- [ ] Revision written with changes and reasons stated (§X.3)
- [ ] **Repository owner approved; the status line in the table at the top of
      this document reads APPROVED with a date**
- [ ] Screens built to the revised plan
- [ ] Playwright screenshots at 1366×768 and 1920×1080, critiqued against
      `design-brief.md` in writing (§X.4)
- [ ] `pnpm check:tokens` passes — zero hardcoded values (SC-026)
- [ ] ESLint passes — no arbitrary values, no physical directions
- [ ] The §2 constraint table verified by tests, not by inspection
- [ ] `pnpm build` and `cargo build` both pass

---

## Revision history

| Date | Change |
|---|---|
| 2026-08-15 | Scaffold created by `/speckit-plan`. Three passes defined, gates set to NOT STARTED, settled constraints and shared components recorded. No palette, wireframe, or pattern decided — those are produced behind the `frontend-design` skill as the first task of each pass. |
| 2026-08-15 | **Pass A written** (T030–T032). `frontend-design` skill loaded first. §A.1 plan — the entry-not-row list, gap-as-rule separation, the 76px/68px tracks, reorder by text buttons, the image slot showing the real plate, and the category-colour question **decided** (designed neutral fallback plus a live plate preview; no picker, no new token, no schema column). §A.2 critique — three findings, including a lone accent colour on primary buttons. §A.3 revision — ink plates instead of accent buttons, a plate row instead of a `▾` select, headings-with-space instead of boxed groups. **Zero new tokens. Gate T033 not flipped — awaiting repository owner approval.** |
| 2026-08-16 | **Pass C written** (T144–T146). `frontend-design` skill loaded first. §C.1 plan — **the answer, then the working**: one figure at the block-start answering the owner's one question, with the arithmetic beneath it in a single column at the panel measure; the printed 576-dot one-bit form named as the constraint that *chose* the layout rather than a translation done afterwards; the hourly breakdown as an **ink tally carrying its own numerals**, no axis and no scale; two separately designed zero states, including the all-voided shift where the void count is the only non-zero fact; order history reusing Pass A's entry with `ملغي` in the `موقوف` slot; date selection as a list of days. §C.2 critique — three findings, including a KPI strip and a sparkline, plus the recorded near-miss on the zero state and a predicted residual on the product report. §C.3 revision — one answer instead of three figures, numerals on the tally with the axis deleted, a day list instead of a calendar picker. **Zero new tokens. Gate T147 not flipped — awaiting repository owner approval.** |
| 2026-08-16 | **Pass C screenshot critique written** (T227). Six captures — the three report screens at both resolutions, all on the seeded fixture day. Confirmed: no card, tile, strip, or rule anywhere; the column holds the panel measure at 1920 and the specs pin the two widths equal; the tally reads as hash marks with no axis; cash and bank are three lines with no fourth summing them. Three findings — the tally's numerals are the smallest type on the screen (**weighed and kept**, with the reason recorded: raising them costs the bar its track and wraps the row at 384 dots); an item name ran into its category as one phrase (**revised** — a middle dot, not a space); the date selection stayed live above a single shift's report where it changed nothing visible (**revised** — absent while a shift report is open). Zero new tokens. |
| 2026-08-15 | **Pass B written** (T034–T036). `frontend-design` skill loaded first. §B.1 plan — the interruption **takes the grid track rather than floating**, so the frame never moves and the interrupted order stays visible and undimmed; two principled full takeovers (sign-in, first run); the register table pinning every money figure below `--text-change`; shift close with cash and bank in two blocks and the disclaimer in the heading; the keypad extracted with `00`'s slot reused for `تم`; the print banner as an edge-marked docked strip, never a fill. §B.2 critique — one hairline rule found in the shift-close wireframe. §B.3 revision — rule deleted, payout reason states its consequence up front, live lockout countdown offering the way out first, and one proposed token withdrawn. **Zero new tokens. Gate T037 not flipped — awaiting repository owner approval.** |
