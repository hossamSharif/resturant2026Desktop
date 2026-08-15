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
| **C — Report presentation** | shift report, daily sales report, product report, **order history** | **Story 5** (order history), then Story 7 | ⛔ **NOT STARTED** |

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

## §C — Pass C: Report presentation

**Screens**: shift report, daily sales report, product report, order history
**Gates**: Story 7 (and order history in Story 5)
**Deliverable**: one report pattern the four instantiate

### C.1 Pass plan — *to be produced behind the `frontend-design` skill*

Must cover:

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

### C.2 Genericness critique — *to be written*

Must explicitly address:

- The three AI-default looks.
- **The specific risk of this pass**: *"analytics dashboard"* is the single
  strongest pull in the whole feature — stat cards in a row, a sparkline, a
  muted grey table, one accent colour. The brief bans every part of that, and a
  report screen is where it comes back.
- Whether the zero state was designed or defaulted. SC-025 says *in 100% of
  cases*, and a zero state is the thing that gets skipped.

### C.3 Revision — *to be written.*

### C.4 Screenshot critique — *after build.*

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
| 2026-08-15 | **Pass B written** (T034–T036). `frontend-design` skill loaded first. §B.1 plan — the interruption **takes the grid track rather than floating**, so the frame never moves and the interrupted order stays visible and undimmed; two principled full takeovers (sign-in, first run); the register table pinning every money figure below `--text-change`; shift close with cash and bank in two blocks and the disclaimer in the heading; the keypad extracted with `00`'s slot reused for `تم`; the print banner as an edge-marked docked strip, never a fill. §B.2 critique — one hairline rule found in the shift-close wireframe. §B.3 revision — rule deleted, payout reason states its consequence up front, live lockout countdown offering the way out first, and one proposed token withdrawn. **Zero new tokens. Gate T037 not flipped — awaiting repository owner approval.** |
