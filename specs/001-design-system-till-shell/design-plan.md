# Design Plan — Till Screen & Token System

**Feature**: `001-design-system-till-shell`
**Binding brief**: `design-brief.md` (repo root — the authoritative copy)
**Governing**: FR-009, FR-043 … FR-054, SC-013, SC-014, Constitution Principle XIII

---

## ✅ GATE STATUS: APPROVED — revision 2

Revision 2 was approved by the repository owner on **2026-08-15**, with §0–§6 as
written below and no requested changes. Three costs were put to the owner
explicitly and accepted: the ramp's loss of its two-tier structure (§5.1), the
order line list falling from ~2.8 to ~2.5 visible rows at 1366 (§3), and the
omission of the reference's Print / Place Order controls (§6.14). Implementation
is unblocked.

**Revision 1** was approved by the repository owner on **2026-08-14** at T023 and
built in full. It described a **dark** petrol-green screen with a permanently
pinned keypad. That build is complete and green.

**Revision 2** — this document — is a design change requested by the repository
owner on **2026-08-15** against a supplied reference screenshot. Four decisions
were taken before it was written:

1. **Light theme, instrument rules kept.** A light ground; zero radius, no
   shadows, flat saturated colour fields and arm's-length type all survive.
2. **The keypad floats on focus** rather than sitting permanently in the panel.
   FR-031 is amended in `spec.md` to match.
3. **Four structural additions** from the reference: a top header, an
   inline-start nav rail, category tiles carrying item counts, and in-grid
   quantity steppers.
4. **A new display and body face**, with a retuned scale.

Sequence status:

1. ✅ Produce §0–§4.
2. ✅ Write the critique in §5 — genericness against the brief, including the
   explicit FR-044 check for a *light* ground.
3. ✅ Revise, and state in §6 what changed and why.
4. ✅ **Human approval**, 2026-08-15.
5. ✅ Unblocked: `theme.css`, then components.

Changes to §0–§6 after this line reads APPROVED are design changes and require
re-approval. §7 is the exception — it is written after the build, by design.
Revision 1's post-build critique is preserved verbatim in **Appendix A**; it is
the record of what the dark build actually got wrong, and revision 2 answers two
of its findings directly.

`frontend-design` was loaded before any content below was written.

---

## 0. Direction

**The enamelled counter.**

Revision 1's direction was *the lit ticket rail*: vitreous enamel plates on dark
oxidised steel. Revision 2 keeps the material and inverts the ground.

This is not a concession. Vitreous enamel is **classically a white ground with
saturated plates on it** — the enamelled steel of a butcher's counter, a
kitchen scale, a hospital sign, a street-food serving hatch. Revision 1 chose the
weathered version of that material; revision 2 chooses the clean version. The
grammar is unchanged: flat saturated colour fields, hard square edges, heavy
knocked-out lettering, no gradient, no shadow, no bevel. Colour is carried by
whole surfaces rather than by strokes or badges.

So the screen is a **white enamelled counter**, and on it, **eight saturated
plates** — the categories. The cashier does not find مشروبات باردة by reading;
they find the blue plate in the fifth position. The grid is where colour lives.

The payment moment gets the opposite treatment, and the inversion makes it
sharper than revision 1 managed. The payment area is still the one place where
**no category colour appears at all** — but the change window, which in revision
1 was a dark recess in a dark slab (a 1.14 luminance step, subtle by design), is
now a **near-black aperture cut into a white slab**. A 15:1 step. The signature
element got louder for free, and it now reads as exactly what §4 always claimed
it was: the glass of a mechanical totalizer.

Two rules carry over from revision 1 unchanged and are enforced everywhere below:

- **Zero border radius, screen-wide.** Enamel plates and register keys have
  square edges. The token surface needs no radius token, and this is what puts
  the design at maximum distance from the soft-shadowed rounded card grid FR-043
  rejects. **This is the rule the reference screenshot most obviously breaks, and
  it does not come across.**
- **No hairline rules anywhere.** Separation is done with colour fields and gaps.
  A 1px divider is broadsheet vocabulary (FR-044), and it is the first thing that
  disappears on a cheap panel at an angle (FR-049).

A third rule is added by revision 2, because a light ground makes it necessary:

- **No shadow, and no grey.** A white-on-white interface reaches for a drop
  shadow and a grey card to separate its planes. Both are banned. The panel and
  the cards separate from the ground by a 1.11 luminance step and by butted
  edges — the same discipline revision 1 applied in the other direction.

---

## 1. Palette

### Core — six named values (FR-001, at the ceiling, not over it)

All ratios below are **computed WCAG 2.1**, not estimated, and are re-derived
from `theme.css` by `tests/unit/contrast.test.ts`.

| Token | Value | L\* | vs `--color-surface` | vs `--color-surface-raised` | What it is for |
|---|---|---|---|---|---|
| `--color-surface` | `#F1F4F2` | 95.9 | — | 1.11 | The counter: a cool off-white with a faint green cast, drawn from the same hue family as revision 1's ground. Deliberately **not pure white and not neutral grey** — pure white is the reference screenshot's answer and it is also the page-background of every SaaS product ever shipped; a neutral grey would make the eight plates read as stickers on cardboard rather than as enamel on enamel. |
| `--color-surface-raised` | `#FFFFFF` | 100 | 1.11 | — | The nav rail, the header, the order panel, the item cards. The same material catching more light. The 1.11 step is deliberately small — identical reasoning to revision 1's 1.14, inverted: a large jump would make the panel compete with the plates. |
| `--color-ink` | `#12201D` | 10.9 | **15.17** | **16.80** | Primary text, and the ground of the change window. Near-black with the same green cast, so dark text reads as the counter's own shadow rather than as a second material. 15.2:1 is over triple the AA floor, which is the margin FR-049's arm's-length / fluorescent / cheap-panel bar actually asks for. |
| `--color-ink-muted` | `#4F615C` | 39.6 | **5.93** | **6.57** | Labels and the currency marker. A desaturated sage drawn from the surface hue, so quiet text is the *same material dimmed* rather than a second grey system. |
| `--color-accent` | `#0B6E68` | 41.6 | **5.51** | **6.10** | Petrol teal — the reference screenshot's brand colour, and the hue revision 1 spent on its ground. The one structural accent: the selected payment method, and the focus ring. Bone text on it clears **5.80**. |
| `--color-alert` | `#8E1F14` | 31.3 | **8.05** | **8.91** | Underpayment only (FR-030). It fills the change window and the figure knocks out of it in `--color-surface` at **8.05**. A deep signal red rather than revision 1's bright one, because the ground inverted: on white, a bright red reads as a highlight; a deep red reads as a stop. |

**Six is the ceiling and this is six.** A seventh structural colour would be a
design failure, not a token addition.

**Reserved hue band.** `--color-accent` sits at **176°**. The band **170°–190° is
reserved** for it and excluded from the ramp, so the accent can never be mistaken
for a category. This is the same rule revision 1 applied to saffron's 35°–55°;
that band is now free and the ramp uses it.

**Why the accent is still not the selected tab.** Selection in the band is
expressed through the **category ramp** — the selected tile is its own plate,
fully lit. Overriding it with a single teal would break the colour→category
association the entire item grid depends on, and would teach the cashier that
teal means "selected here" while meaning "cash" a foot below. Unchanged from
revision 1 §6.6.

### Category ramp — eight values, one tier (FR-002a, SC-013a)

**Revision 1's two-tier structure does not survive the inversion, and this is the
most significant loss in revision 2.** Its bright tier (L\* 70–81, dark ink) only
worked because the ground was L\* 11.7 — a bright plate had 7:1 against it. On an
L\* 95.9 counter, a bright plate has roughly 1.3:1 and its edge disappears. Every
plate must therefore be **dark**, which collapses the ramp to a single tier and
gives up the *dark-plate/light-writing versus light-plate/dark-writing* cue that
revision 1 called "the ramp's strongest at-a-glance cue".

What replaces it is threefold, and it is honestly weaker on one axis and stronger
on two:

1. **Every plate now separates hard from the ground.** Revision 1's deep tier had
   2.0–3.2:1 against its dark ground; these have **4.6–7.9:1** against the
   counter. Plate *edges* — where one category ends and the next begins — are
   more legible than they were.
2. **Hue does more of the work, and is spaced to take it.** Minimum adjacent hue
   gap is 24°, and every tight hue pair is separated by lightness.
3. **A second non-colour cue is added**: FR-054's item count on each tile. The
   dark design had nothing but the label.

All eight take bone ink `#F7FAF8`.

| Token | Value | L\* | Hue | bone-ink ratio | vs counter |
|---|---|---|---|---|---|
| `--color-cat-hot-drinks` | `#6B4210` | 31.9 | 33° | **8.29** | 7.86 |
| `--color-cat-sandwiches` | `#4A3E9E` | 32.6 | 248° | **8.08** | 7.66 |
| `--color-cat-desserts` | `#7A2A8C` | 33.3 | 289° | **7.88** | 7.47 |
| `--color-cat-stews` | `#A32B62` | 38.5 | 333° | **6.49** | 6.16 |
| `--color-cat-cold-drinks` | `#1F5FA8` | 40.1 | 212° | **6.13** | 5.82 |
| `--color-cat-grills` | `#B4361F` | 41.9 | 9° | **5.73** | 5.44 |
| `--color-cat-rice` | `#687417` | 46.3 | 68° | **4.88** | 4.63 |
| `--color-cat-salads` | `#2E7D46` | 46.6 | 138° | **4.83** | 4.58 |

Every plate clears **4.5:1 against its own ink** — the AA body-text floor,
applied to text that is in fact 21–24px display type, so the real margin is well
past AA. FR-049's bar is met by margin, not by minimum.

Hue spacing across the eight: 9, 33, 68, 138, 212, 248, 289, 333. Gaps: 24, 35,
70, 74, 36, 41, 44, 36. The tightest is **grills 9° / hot-drinks 33°**, and that
pair is separated by 10 points of L\*.

**Two assignments changed from revision 1, both for the better.** `hot-drinks`
moves from teal to a dark coffee-amber — teal is now the reserved accent band,
and coffee-amber is what شاي and قهوة actually look like. `cold-drinks` moves
from bright cyan to a deep blue, forced by the single-tier constraint. Two
assignments remain deliberately non-literal, carried over and restated rather
than hidden: **rice is olive and desserts is magenta-purple.** Hue separation
across eight simultaneous plates beats mnemonic literalism, the label is always
present (FR-048 forbids any label-less surface), and the tile position is fixed
forever. Colour is the *fast* cue here, never the *only* one.

**The ramp stops at the panel footer.** No category colour appears in the payment
area. That single rule is most of what makes FR-046's "different register" real.

---

## 2. Type

Revision 1's faces were Reem Kufi (display), IBM Plex Sans Arabic (body),
Vazirmatn (numeric). Revision 2 replaces the first two and keeps the third.

| Role | Revision 1 | Revision 2 | Why |
|---|---|---|---|
| `--font-display` | Reem Kufi | **Alexandria** | Geometric Arabic with an Inter-adjacent Latin. Reem Kufi's Kufi counters close up below ~24px (measured at T016), which is what forced revision 1's chunky rhythm and its hard 24px display floor. Alexandria holds at 14px, and that is precisely what buys the reference's tighter hierarchy — the tile count, the smaller labels, the denser panel. |
| `--font-body` | IBM Plex Sans Arabic | **Readex Pro** | Humanist, drawn for Arabic legibility first rather than as the Arabic extension of a Latin family. Pairs with Alexandria the way the reference's single family pairs with itself, without collapsing to one voice. |
| `--font-numeric` | Vazirmatn | **Vazirmatn — kept** | FR-005 asks for unambiguous digit forms at speed and Vazirmatn was verified against that at T016. Swapping it would re-open a solved requirement for no gain: the reference's digits are its least distinctive feature, and every digit on this screen already passes through one component. |

All three are SIL OFL 1.1 and self-hosted `woff2` (FR-004). Fallbacks if either
new family proves unvendorable: **Almarai** (display), **Noto Sans Arabic**
(body). Licences go in `THIRD-PARTY-LICENSES.md`; Reem Kufi and IBM Plex Sans
Arabic are deleted from the tree rather than left as dead weight.

### Scale

Retuned, not merely rescaled. Revision 1's scale had one job — survive Reem
Kufi's floor. This one has a hierarchy to express, because the screen now has
more levels in it: a header above a band above a grid, and a panel with a title,
a list, a footer and a payment register.

| Token | Rev 1 | Rev 2 | Face | Weight | LH | Notes |
|---|---|---|---|---|---|---|
| `--text-tab` | 24 | **20** | display | 600 | 1.2 | Category tile label. |
| `--text-tab-count` | — | **14** | numeric | 500 | 1 | **New.** The item count under each tile label (FR-054). Muted. |
| `--text-card-name` | 24 | **21** | display | 700 on a plate / 600 in a caption | 1.3 | Same token both card states. |
| `--text-card-price` | 20 | **19** | numeric | 600 | 1.2 | |
| `--text-line` | 20 | **18** | body | 500 | 1.45 | Order line item name. |
| `--text-line-amount` | 20 | **19** | numeric | 600 | 1.2 | |
| `--text-footer-label` | 16 | **15** | body | 500 | 1.4 | `المجموع` / `الخصم` / `الإجمالي`. |
| `--text-footer-amount` | 22 | **21** | numeric | 600 | 1.2 | Subtotal and discount. |
| `--text-total` | 34 | **32** | numeric | 700 | 1.15 | The order total, in the panel footer. |
| `--text-received` | 30 | **28** | numeric | 600 | 1.2 | |
| `--text-change` | 52 | **52** | numeric | 700 | 1.05 | **Unchanged.** See below. |
| `--text-key` | 28 | **28** | numeric | 600 | 1 | Keypad and method faces. |
| `--text-nav` | — | **14** | display | 600 | 1.2 | **New.** Nav rail item labels (FR-051). |
| `--text-brand` | — | **20** | display | 700 | 1.2 | **New.** The header wordmark. |

Everything moved down by 1–3px except the two that did not move at all. That is
the point: **`--text-change` and `--text-key` are frozen.** The scale tightened
around the payment figures rather than with them, so the signature element gains
prominence from the retune instead of losing it.

### FR-028 / SC-004 — the arithmetic, not the intent

Every text size that occurs **inside the payment area**, including the floating
keypad while it is open:

| Element | Token | Size |
|---|---|---|
| `الباقي` window label | `--text-footer-label` | 15px |
| `المستلم` label | `--text-footer-label` | 15px |
| Method selector face (`كاش` / `بنك`) | `--text-key` | 28px |
| Keypad key face | `--text-key` | 28px |
| Amount received | `--text-received` | 28px |
| **Change due** | **`--text-change`** | **52px** |

Largest competitor is 28px. **52 > 28**, a factor of **1.86** — up from revision
1's 1.73. Against the loudest figure anywhere else on the screen,
`--text-total` (32), it is **1.63×** — up from 1.53. Strictly largest in every
state, by construction rather than by ordering convention, and still asserted by
a computed-font-size test because a CSS mistake would break it silently.

### Arabic line-height

Unchanged reasoning from revision 1: Arabic needs more leading than Latin at the
same size, because ascenders, descenders and the dot clusters below the baseline
collide at Latin-tuned values. Running text is set at **1.4–1.45**. Display type
tightens to **1.2–1.3**. Figures sit at **1.0–1.2**: they carry no Arabic marks
at all — every digit on this screen is Western Arabic (FR-005a) — and tight
leading is what lets a 52px figure sit inside a 100px window.

Every element rendering digits sets `font-variant-numeric: tabular-nums`, applied
once by `<Amount>` (FR-015, SC-010).

---

## 3. Layout

### One deliberate departure from the reference

The reference places its category row **inside** the main column, beside the
sidebar and the order panel. At 1366 with a nav rail and a 460px panel, that
leaves ~95px per tile for eight categories — and `research.md` R2 already
measured and rejected exactly this geometry, because it forces abbreviated
labels. FR-016 requires every category one tap away in a single band that neither
wraps nor scrolls, and FR-016a makes tab width a design-time constraint.

**The band therefore stays a full-width row under the header.** That is the one
place the reference's structure is not followed, and it is followed nowhere else
by accident: the header, the nav rail, the tiles, the in-grid steppers and the
sectioned panel are all adopted as drawn.

### Frame arithmetic

```
1366 × 768                                1920 × 1080
  header             64                     header             64      identical
  category band      88                     category band      88      identical
  content row       616                     content row       928      grew
  ──────────────────────                    ──────────────────────
  nav rail           80                     nav rail           80      identical
  item grid         826                     item grid        1380      grew
  order panel       460                     order panel       460      identical
  80 + 826 + 460 = 1366  ✓                  80 + 1380 + 460 = 1920  ✓

  band tiles  (1366−24−42)/8 = 162          band tiles  (1920−24−42)/8 = 231
  grid cols   4 × ~191                      grid cols   6 × ~216
```

Panel internals, summing exactly to the content row at both resolutions:

```
                       1366    1920
  panel title            44      44    identical
  line list             192     504    the ONLY track that grew
  panel footer          108     108    identical
  payment area          272     272    identical
                      -----   -----
                        616     928    ✓
```

Payment area budget, inside the 272px block:

```
  padding             2 × 12   =  24
  change window                = 100     --size-change-window-block
  gap                          =   8
  received field               =  68     --size-received-block   ← the keypad's trigger
  gap                          =   8
  method row                   =  64     --size-method-block
                                 ---
                                 272  ✓ exact
```

The change window's inner width is **436px** at both resolutions. `data-model.md`
measures the widest possible figure, `-113,800 ج.س`, at 312px. Holds with 124px
to spare (SC-010).

### The cost, stated plainly

The header and the nav rail are new chrome, and chrome is paid for out of the
panel. At 1366 the line list goes from revision 1's ~212px to **192px** — from
about 2.8 visible rows to 2.5. **This is the one measurable regression in
revision 2**, and it is the direct price of the structure the owner asked for. It
is partly offset by the floating keypad, which returned 200px that revision 1
spent on a pad that is idle for most of a transaction; without that trade the
line list would have fallen to roughly 1.2 rows and the change would not have
been buildable. At 1920 the list grows from 524 to nothing — it is 504, a 20px
loss on a 900px column, which is noise.

### Wireframe — 1366 × 768

Drawn as the cashier sees it. **RTL: inline-start is the right edge**, so the nav
rail is on the **right** and the order panel — pinned inline-end — is on the
**left**. This is the exact mirror of the reference, which is what RTL means.

```
 inline-end ←                                                    → inline-start
┌───────────────────────────────────────────────────────────────────────────────┐
│ HEADER                              1366 × 64                                 │
│  [ الحساب  ▸ إبراهيم ]        [ 🔍 ابحث عن صنف            ]      ▪ محطة الذوق  │
│   user block, inline-end        search: filters ALL items (FR-052)  wordmark  │
├───────────────────────────────────────────────────────────────────────────────┤
│ CATEGORY BAND                       1366 × 88   fixed, never wraps or scrolls │
│ ┌────────┬────────┬────────┬────────┬────────┬────────┬────────┬────────┐     │
│ │ حلويات │ باردة  │ ساخنة  │ سلطات  │  ملاح  │  أرز   │ساندويتش│ مشويات │     │
│ │  ١٩    │  ١٢    │  ٠٣    │  ٠٧    │  ٢٤    │  ٠٩    │  ١١    │  ٢٢    │     │
│ │ ▓▓▓▓▓▓ │        │        │        │        │        │        │        │     │
│ └────────┴────────┴────────┴────────┴────────┴────────┴────────┴────────┘     │
│   each tile 162 × 88.  label 20px display, count 14px numeric muted (FR-054). │
│   selected = its own plate, fully lit, bone ink.                              │
│   unselected = white + 4px block-end edge in the plate colour.                │
├─────────────────────┬───────────────────────────────────┬─────────────────────┤
│ ORDER PANEL 460×616 │ ITEM GRID          826 × 616      │ NAV RAIL   80 × 616 │
│ ┌─────────────────┐ │ ① SCROLLS · 4 cols × ~191 · 236   │  ┌───────────────┐  │
│ │ الطلب        44 │ │ ┌──────┐┌──────┐┌──────┐┌──────┐  │  │  ▪  الطلب     │  │
│ ├─────────────────┤ │ │▓image││██████││▓image││██████│  │  │  ← ACTIVE     │  │
│ │ LINE LIST   192 │ │ │▓▓▓▓▓▓││█plate││▓▓▓▓▓▓││█plate│  │  ├───────────────┤  │
│ │ ② SCROLLS       │ │ │──────││█ اسم ││──────││█ اسم │  │  │  ▫  الورديّة  │  │
│ │ ┌─────────────┐ │ │ │ اسم  ││█كبير ││ اسم  ││█كبير │  │  │  ▫  التقارير  │  │
│ │ │شاورما لحم ▌ │ │ │ │ ١٢٥٠ ││██████││ ٨٥٠  ││██████│  │  │  ▫  الإعدادات │  │
│ │ │1,500 ج.س    │ │ │ ├──────┤├──────┤├──────┤├──────┤  │  │  ▫  خروج      │  │
│ │ │أقل  2  أكثر │ │ │ │أقل 0 أكثر│ ... in-grid stepper  │  │  all four are  │  │
│ │ │   3,000 ج.س │ │ │ └──────┘└──────┘└──────┘└──────┘  │  │  aria-disabled │  │
│ │ ├─────────────┤ │ │ ┌──────┐┌──────┐┌──────┐┌──────┐  │  │  (FR-051) —    │  │
│ │ │شاي بالنعناع▌│ │ │ │ ~2.5 rows visible, grid scrolls │  │  icon PLUS a   │  │
│ │ └─────────────┘ │ │ └──────┘└──────┘└──────┘└──────┘  │  │  word, never   │  │
│ │  ▌ = 4px edge   │ │                                   │  │  icon alone    │  │
│ ├─────────────────┤ │  Tapping the card body adds the   │  └───────────────┘  │
│ │ FOOTER 108 PINNED│ │  item (FR-021). Tapping أقل/أكثر  │                     │
│ │  المجموع  3,500 │ │  changes qty without adding       │  Nav is white on    │
│ │  الخصم      200 │ │  twice (FR-053).                  │  the counter, with  │
│ │  الإجمالي 3,300 │ │                                   │  no category colour │
│ │           ←32px │ │                                   │  anywhere in it.    │
│ ├─────────────────┤ │                                   │                     │
│ │ PAYMENT 272 PIN │ │  ╔═══╗ = the change window: an aperture cut through the │
│ │ white slab.     │ │  white slab down to --color-ink. THE SIGNATURE (§4).    │
│ │ NO cat colour.  │ │  A 15:1 step, where revision 1 managed 1.14.            │
│ │ ╔═════════════╗ │ │                                                         │
│ │ ║ الباقي  15px║ │ │  Underpayment: the whole window fills --color-alert,    │
│ │ ║ 1,700   52px║ │ │  figure knocks out in --color-surface at 8.05:1.        │
│ │ ╚═════════════╝ │ │                                                         │
│ │ ┌─────────────┐ │ │  ┌─────────────────┐                                    │
│ │ │المستلم    68│ │ │  │ 7  8  9   حذف   │  ← THE FLOATING KEYPAD (§4a).      │
│ │ │  5,000 ج.س  │◄┼─┼──┤ 4  5  6   00    │    Opens on focus of المستلم.      │
│ │ └─────────────┘ │ │  │ 1  2  3   0     │    Fixed position, over the grid,  │
│ │ ┌─────────────┐ │ │  └─────────────────┘    block-end flush with the panel. │
│ │ │ كاش  │ بنك  │ │ │   312 × 224, keys 67×62  Out of flow: NOTHING moves.    │
│ │ └─────────────┘ │ │                                                         │
│ └─────────────────┘ │                                                         │
└─────────────────────┴───────────────────────────────────┴─────────────────────┘
   ① item grid   ② order line list — the only two scroll containers (FR-020,
   FR-024). Header, band, nav, panel title, footer and payment area are fixed
   tracks and cannot be reached by content (FR-015, SC-003).
```

### The empty order state — identical footprint (FR-025, SC-003)

```
├─────────────────┤
│ الطلب        44 │   ← identical
├─────────────────┤
│ LINE LIST   192 │   ← identical track, empty designed state
│                 │
│   ابدأ الطلب    │      Alexandria 21px, --color-ink
│ اضغط على أي صنف │      Readex 15px, --color-ink-muted
│                 │      Centred. Not an error, not a spinner, not a dashed box.
├─────────────────┤
│ FOOTER 108 PIN  │   ← identical position, figures read zero
│  المجموع      0 │
│  الخصم        0 │
│  الإجمالي     0 │
├─────────────────┤
│ PAYMENT 272 PIN │   ← identical position, byte for byte
│ ╔═════════════╗ │
│ ║ الباقي      ║ │
│ ║      0 ج.س  ║ │
│ ╚═════════════╝ │
│ ┌─────────────┐ │
│ │المستلم      │ │   ← the field is ALWAYS here, always 68px, whether or not
│ │      0 ج.س  │ │      the keypad is open. FR-031 as amended.
│ └─────────────┘ │
│ ┌─────────────┐ │
│ │ كاش  │ بنك  │ │   ← cash still preselected (FR-027)
│ └─────────────┘ │
└─────────────────┘
```

Footer, payment area and received field bounding boxes are **identical** across
empty, populated, overflowing, keypad-open and keypad-closed. The keypad is out
of flow, so opening it cannot move anything — that is the whole reason it is
positioned rather than inserted.

### Wireframe — 1920 × 1080

Everything fixed stays fixed. Only the two scroll containers grow.

```
┌──────────────────────────────────────────────────────────────────────────────────────┐
│ HEADER                        1920 × 64   ← IDENTICAL HEIGHT                         │
├──────────────────────────────────────────────────────────────────────────────────────┤
│ CATEGORY BAND                 1920 × 88   ← IDENTICAL HEIGHT (FR-016a)               │
│ ┌───────────┬───────────┬───────────┬───────────┬───────────┬───────────┬──────────┐ │
│ │  حلويات   │   باردة   │   ساخنة   │   سلطات   │   ملاح    │    أرز    │ مشويات   │ │
│ │    ١٩     │    ١٢     │    ٠٣     │    ٠٧     │    ٢٤     │    ٠٩     │   ٢٢     │ │
│ └───────────┴───────────┴───────────┴───────────┴───────────┴───────────┴──────────┘ │
│   each tile 231 × 88.  Same 20px label, more air. No reflow, no wrap.                │
├─────────────────────┬────────────────────────────────────────────────┬───────────────┤
│ ORDER PANEL 460×928 │ ITEM GRID              1380 × 928              │ NAV RAIL  80  │
│  ↑ SAME 460 (FR-014)│ ① SCROLLS · 6 cols × ~216 · card 236 · ~3.5 rows│ ↑ SAME 80    │
│ ┌─────────────────┐ │ ┌────┐┌────┐┌────┐┌────┐┌────┐┌────┐           │               │
│ │ الطلب        44 │ │ └────┘└────┘└────┘└────┘└────┘└────┘           │  Identical.   │
│ ├─────────────────┤ │ ┌────┐┌────┐┌────┐┌────┐┌────┐┌────┐           │               │
│ │ LINE LIST   504 │ │ └────┘└────┘└────┘└────┘└────┘└────┘           │               │
│ │ ② SCROLLS       │ │ ┌────┐┌────┐┌────┐┌────┐┌────┐┌────┐           │               │
│ │                 │ │ └────┘└────┘└────┘└────┘└────┘└────┘           │               │
│ │ ~6 lines instead│ │                                                │               │
│ │ of ~2.5. THIS   │ │  The cashier's hands do not relearn anything   │               │
│ │ TRACK IS THE    │ │  between a 1366 terminal and a 1920 terminal.  │               │
│ │ ONLY ONE THAT   │ │  Header height, band height, nav width, panel  │               │
│ │ GREW.           │ │  width, footer height, payment height, keypad  │               │
│ ├─────────────────┤ │  size and every type size are the same number  │               │
│ │ FOOTER 108 SAME │ │  at both resolutions. Only the two scroll      │               │
│ ├─────────────────┤ │  containers show more.                         │               │
│ │ PAYMENT 272 SAME│ │                                                │               │
│ │ ╔═════════════╗ │ │                                                │               │
│ │ ║ الباقي      ║ │ │                                                │               │
│ │ ║   1,700 ج.س ║ │ │                                                │               │
│ │ ╚═════════════╝ │ │                                                │               │
│ │ ┌─────────────┐ │ │                                                │               │
│ │ │المستلم      │ │ │                                                │               │
│ │ └─────────────┘ │ │                                                │               │
│ │ ┌─────────────┐ │ │                                                │               │
│ │ │ كاش  │ بنك  │ │ │                                                │               │
│ │ └─────────────┘ │ │                                                │               │
│ └─────────────────┘ │                                                │               │
└─────────────────────┴────────────────────────────────────────────────┴───────────────┘
```

### Frame tokens this fixes

```
--size-header-block         64px    NEW  identical at both resolutions
--size-nav-inline           80px    NEW  identical at both resolutions
--size-rail-block           88px    was 72 — the band now carries a count line
--size-panel-inline        460px    was 520 — never changes with content (FR-014)
--size-panel-footer-block  108px    reserved, unchanged
--size-payment-block       272px    was 332 — the keypad left the flow
--size-change-window-block 100px    unchanged
--size-received-block       68px    NEW  the keypad's trigger; always present
--size-method-block         64px    NEW
--size-keypad-float-inline 312px    NEW  288 pad content + 2 × 12
--size-keypad-float-block  224px    NEW  3 × 62 + 2 × 7 gap + 2 × 12 pad
--size-panel-title-block    44px    unchanged
--size-card-block          236px    was 220 — the in-grid stepper row (FR-053)
--size-line-block           76px    unchanged
--size-cat-edge              4px    unchanged
--size-touch-card           90px    floor; actual card short side 191px
--size-touch-action         60px    floor; actual qty, method, nav controls 62px+
--size-touch-key            62px    actual, above the floor
--size-key-inline           67px    unchanged
--size-keypad-inline       288px    unchanged
REMOVED: --size-payment-row-block   the keypad no longer shares a row
```

Spacing scale: `--space-1…8` = **4, 6, 8, 12, 16, 20, 28, 40**, unchanged. Every
gap and pad in the wireframes above resolves to one of these eight.

---

## 4. Signature element

### The change window — kept, and sharpened by the inversion

**One element. It lives in the payment area.** Unchanged from revision 1 in
every respect except the one the light ground changes for the better.

It is an **aperture cut through the payment slab** — a full-panel-width rectangle
where `--color-surface-raised` stops and `--color-ink` shows through, as if a
window had been cut in the enamel to reveal the mechanism behind it. Inside it,
one figure: the change due, Vazirmatn 700 at 52px, LTR-isolated, tabular, in
`--color-surface`, with the `ج.س` marker set quiet so the number itself is the
loud part. Above it, `الباقي` at 15px in the same muted tone. Nothing else is in
the window. Ever.

**What the inversion bought.** In revision 1 the recession was a 1.14 luminance
step — `#16211F` inside `#1E2C29` — and §5 conceded it was subtle. Here it is
`#12201D` inside `#FFFFFF`: a **15:1 step**. The aperture now reads as an
aperture from across the room, and white-on-black tabular figures are precisely
what a mechanical totalizer, a fuel pump and a weighing scale actually show. The
element revision 1 described is the element revision 2 finally draws.

Hard square edges, no radius, no shadow, no border — the recession is done with
colour alone, which is the only way it survives a low-contrast panel.

**On underpayment it does not turn the text red.** The entire window fills with
`--color-alert` `#8E1F14` and the figure knocks out of it in `--color-surface` at
**8.05:1**. The aperture *changes state*. A cashier not looking at the panel
still catches a 436 × 100px field going from near-black to deep red in their
peripheral vision — which a red numeral, at any size, does not achieve. This is
what FR-030's "visually distinct treatment, not a formatting variant" asks for.

### 4a. The floating keypad — a mechanism, not a second signature

FR-031 as amended puts the keypad on screen only while the received field has
focus. That risks a second attention-getting object, which §4 forbids. Three
rules keep it a mechanism:

- **It has a fixed position.** It is not placed by a collision solver. It sits
  over the item grid, immediately inline-start-adjacent to the panel, with its
  block-end flush to the panel's block-end — the same rectangle every single
  time. Muscle memory is the primary interaction model per the brief, and a
  keypad that appears somewhere slightly different is worse than no keypad.
- **It is the same white slab as the panel**, with the same square keys and the
  same `--text-key` faces revision 1 used. It is the panel extending sideways,
  not a dialog arriving. No shadow, no scrim, no backdrop blur, no radius.
- **It is out of flow.** Opening and closing it moves nothing. The received field
  holds its 68px whether the pad is open or shut.

Motion: none, or a single `--motion-confirm` (140ms) fade inside the existing
`prefers-reduced-motion: no-preference` guard. No new motion token. Nothing
springs, scales or slides.

### Where the signature deliberately does not appear

Recession is used **exactly once on the screen**. Nothing else is cut, inset or
windowed:

- **No item card** is recessed. Cards are white plates or images. Never both.
- **No category tile** is recessed. Selection is expressed by lighting the plate.
- **No order line row** is recessed. Lines are flat on the panel with a 4px
  category edge.
- **The search field is not recessed** — it is a white field with a 4px
  block-end edge in `--color-ink-muted`, the same grammar as an unselected tile.
  This is the most tempting place to put a second window and the answer is no.
- **The panel footer's total is not windowed**, despite being the second-loudest
  figure on the screen. The total is what the cashier tells the customer; the
  change is what the cashier hands back and can get wrong.
- **The amount received is not windowed**, even though it sits inches away and is
  also a payment figure. Two windows would be no window.

If a later feature wants a window, the answer is no. There is one.

---

## 5. Genericness critique

Hostile to §0–§4. Where the answer is "this is fine", it says *why* in terms of a
specific alternative that was available and rejected. Where the answer is "this
is a real weakness", it says so.

**The threat model has changed and this section is rewritten from scratch, not
edited.** Revision 1's dangerous adjacency was *black-with-acid-accent*. A light
ground makes that one impossible and two others live.

### FR-044 — the three AI-default looks, named individually

**1. Cream-and-terracotta (warm cream ~`#F4F1EA`, high-contrast serif, terracotta accent).**
**This is now one of the two adjacencies that actually threaten this design.** A
light off-white ground *is* the same neighbourhood, and the honest thing is to
name what separates them rather than to assert a difference.

- The ground is **cool, not warm**. `#F1F4F2` is a green-cast off-white at hue
  ~140°; the default's `#F4F1EA` is a warm cream at hue ~45°. Placed side by side
  they are obviously different materials — one is enamel, one is paper. This is a
  narrow separation and it is load-bearing, so it is written down: **if
  `--color-surface` is ever warmed toward cream, this design collapses into
  default #1.**
- There is **no serif anywhere** in the system. Three faces, all Arabic sans.
- Terracotta is absent. The nearest value is `--color-cat-grills` `#B4361F`, a
  high-chroma ember red rather than muted clay, and critically it is **one of
  eight peers, not an accent**. That default's entire grammar is *one warm accent
  on a neutral field*, and this design has no neutral field — it has eight
  saturated ones.
- The accent is **teal at 176°**, which is roughly the complement of terracotta.

**2. Black-with-acid-accent.** Not applicable, and not close. The ground is L\*
95.9. Revision 1's most dangerous adjacency is revision 2's least.

**3. Hairline broadsheet (hairline rules, zero radius, dense newspaper columns).**
**This is the other live threat, and it is more dangerous here than it was in
revision 1**, because two of its three markers are now present: zero radius, and
a light ground. Only the third is missing, and it is missing on purpose.

- **Hairline rules are banned outright** in §0. Separation is by colour field and
  gap. This is the single rule holding the design away from default #3, which is
  why it is stated as a rule rather than left to taste. **If 1px dividers ever
  appear between order lines or around cards, this design collapses into default
  #3.**
- Density is **appliance-scale**, the opposite of newspaper: 20px tile labels,
  62px keys, 236px cards, ~10 items visible where a broadsheet would fit sixty.
- There are **no columns**. The grid is butted plates, not measures of text.
- A broadsheet is monochrome with one accent; this has eight saturated fields.

### FR-043 — instrument, not dashboard

**This is where the reference screenshot has to be resisted most, because the
reference *is* a stock SaaS dashboard.** The owner asked for its structure, not
its vocabulary, and the two were separated deliberately:

| Stock SaaS tell | In the reference? | In this plan? |
|---|---|---|
| Soft-shadowed card grid | Yes | **No.** No `box-shadow` token exists. Cards are flat plates butted with 12px gutters. |
| Rounded corners, pill buttons | Yes, throughout | **No.** Zero radius, screen-wide, enforced by one global rule. |
| Muted greys as surfaces | Yes | **No.** The only grey is `--color-ink-muted`, a *text* colour. Every surface is white or a saturated plate. |
| Pastel-tinted category chips | Yes | **No.** Plates are saturated fields at L\* 32–47 with bone ink. See the failure mode below. |
| A lone accent on primary buttons | Yes (teal) | **No.** Selection in the band is the category's own colour; `--color-accent` appears on the method selector and the focus ring, and nowhere else. |
| Avatar + search + bell chrome | Yes | **Partly, and only where it earns its place.** Search is a real filter (FR-052). The user block is a label, not a menu. There is no notification bell — an offline single-terminal till has nothing to notify. |
| Density borrowed from desktop web | Yes | **No.** Appliance scale throughout. |

**The failure mode, named so a later feature does not walk into it**: revision 1
warned that reducing the ramp to outlines or dots would collapse it into
black-with-acid-accent. On a light ground the equivalent trap is different and
closer: **if the category plates are ever lightened into pastel tints with dark
text — which is exactly what the reference does — this design becomes the
reference, and the reference is a dashboard.** The plates must stay saturated
fields with knocked-out bone ink. Recorded as a rule, not a preference.

**Residual concern, honestly**: the header is the weakest region in the plan. A
wordmark, a search field and a user block across the top *is* dashboard
vocabulary, and unlike the order panel — revision 1's stated weak region — it has
no functional excuse; the till worked without it. It is in the design because the
owner asked for it. The mitigations are that it is 64px rather than the
reference's 96, carries no bell and no menu, and uses the same flat white slab as
everything else. It is the first place to look if the built screen feels generic
in the §7 critique.

### FR-046 — does the payment area read as a genuinely different register?

Yes, and the inversion strengthened three of the four mechanisms revision 1
claimed:

1. It is the only region where **no category colour appears at all**. Unchanged.
2. It is the only region containing a **recession** — and that recession went
   from a 1.14 step to a **15:1** step. Substantially stronger.
3. It is the only region where **`--font-numeric` runs above 32px**.
4. It is the only part of the panel that is **mostly not text**.

The brief asks for "quieter, larger, unmistakable." Quieter is (1). Larger is
(3). Unmistakable is (2), and (2) is now genuinely unmistakable rather than
merely intended.

**One mechanism weakened**: revision 1's payment area was a permanent field of
keys, which made it visually distinct from the list above it at all times. With
the keypad floating, the resting payment area is a window, a field and a
two-button row — less obviously a different register when idle. Mechanisms 1–3
carry it, but this is a real cost of the floating keypad and it is not pretended
away.

### FR-048 / SC-015 — is any control icon-only?

Audited every control, including the four new ones. **Zero icon-only controls.**

| Control | Label |
|---|---|
| Nav rail items | Icon **plus** the word — `الطلب`, `الورديّة`, `التقارير`, `الإعدادات`, `خروج` |
| Search field | Placeholder `ابحث عن صنف`, plus a visible label association |
| Category tiles | Full Arabic name plus item count. No abbreviation. |
| In-grid stepper | `أقل` / `أكثر` as words, never `+` / `−` |
| Order line stepper | `أقل` / `أكثر` |
| Keypad backspace | `حذف`, never `⌫` |
| Method selector | `كاش` / `بنك` |
| Digit keys, `00` | Literal digits, which are their own labels |

The nav rail is the new risk here: a rail of icons is the reference's answer and
the universal one. It is rejected. 80px is wide enough for a 14px Arabic word
under a small mark, which is why `--size-nav-inline` is 80 and not 56.

### FR-047 / SC-016 — is any proposed motion ambient or on load?

Two animations, both confirming a tap, both under 140ms, both inside
`@media (prefers-reduced-motion: no-preference)`:

1. An added order line flashes its category colour. Carried over from revision 1.
2. The floating keypad appears. **This is new and it is the one addition that
   needs justifying**, because revision 1 had exactly one animation and boasted
   about it. The justification is that the pad appearing *is* the confirmation
   that focus landed — without it a tap on the received field produces a keypad
   with no felt causality. It reuses `--motion-confirm`; it does not get a token.
   If it looks at all decorative in the build, it is cut to zero.

Nothing animates on load. Nothing animates at rest. No skeleton, no shimmer, no
pulse, and **still no transition on the change figure** — deliberately: the
change due is read under pressure and a number in motion is a number that gets
misread. The one place a designer would reach for a count-up is the one place it
is banned.

### FR-050 — staff vocabulary or schema vocabulary?

Revision 1's copy is unchanged and correct. The new surfaces:

| Surface | Copy | Check |
|---|---|---|
| Search placeholder | `ابحث عن صنف` | "Search for an item" — what it does. Not "بحث" alone, which labels nothing. |
| Nav — till | `الطلب` | Same word as the panel title. One name for one thing. |
| Nav — shift | `الورديّة` | The staff word for a work shift. |
| Nav — reports | `التقارير` | Plain. |
| Tile count | bare numeral | No `صنف` suffix — the numeral under a category name is unambiguous, and the suffix would push the label to two lines. |
| Empty search | `لا يوجد صنف بهذا الاسم` | States what happened. Not "No results". |

Carried from revision 1 and still correct: `ملاح` (the Sudanese word, not the
pan-Arab `يخنة`), `كاش` / `بنك` (what staff say, not `نقدًا` / `تحويل بنكي`),
`الباقي`, `المستلم`, `أكثر` / `أقل`, `حذف`, `ابدأ الطلب`.

The stated assumption carries too: `ملاح` and `كاش` are correct for Sudan and
wrong for a generic Arabic build. That is the right trade — the brief describes
one restaurant, not a product for sale.

### FR-049 — legibility at arm's length, at an angle, on a cheap panel

Every number in this plan is a computed ratio. Body ink is 15.17:1 (>3× the AA
floor). Muted ink is 5.93:1. The weakest plate/ink pair is 4.83:1 carrying 20–21px
display type where the AA-large floor is 3.0:1. No information is carried by a
hairline, a shadow or a 1px border — all three vanish first on a bad panel.

**The honest caveat for a light theme**: a white screen under fluorescent light on
a glossy panel produces more veiling glare than a dark one did. Revision 1's dark
ground was chosen partly for that reason and revision 2 gives it up. What
compensates is that every ratio in the light system is *higher* than its dark
counterpart — ink 15.17 vs 14.60, plates 4.6–7.9 against the ground vs 2.0–3.2 —
so the design has more contrast headroom to lose. It is a trade, not a wash, and
it cannot be settled on a development monitor. **It is the single thing to check
first on the real terminal.**

### The brief's own test — cash register, or other software?

Saturated enamel plates, square keycaps, a black totalizer window with white
tabular figures, two fixed rails. The nearest reference is a register and a
serving counter. **It is not other software** — but it is closer to other
software than revision 1 was, because a header and a nav rail are software
furniture and revision 1 had neither. Mechanisms: keep them thin, keep them
white, keep colour out of them entirely, and let the grid and the window carry
the identity.

### The three real weaknesses, stated rather than buried

1. **The ramp lost its two-tier structure.** Revision 1's strongest
   accessibility claim — that a cashier separates *dark plate/light writing* from
   *light plate/dark writing* before resolving any hue, surviving both a bad
   viewing angle and red-green colour blindness — is gone, because a bright plate
   cannot hold an edge against a white ground. The single tier spans L\* 31.9–46.6,
   so lightness carries only 15 points of discrimination across eight plates. The
   weakest pair is now **sandwiches `#4A3E9E` (L\* 32.6, 248°) and desserts
   `#7A2A8C` (L\* 33.3, 289°)**: 0.7 points of lightness and 41° of hue. Under
   deuteranopia that pair is hard. Partial compensations: they are not adjacent in
   the band, both always carry their full Arabic name, and FR-054's item count is
   a second non-colour cue revision 1 did not have. **Accepted, named, not
   solved — and it is a genuine regression against revision 1.**
2. **`--color-alert` `#8E1F14` sits 4° from `--color-cat-grills` `#B4361F`.**
   Carried over from revision 1, where they were 16 L\* apart; here they are 10.6
   apart, so it is slightly worse. They never appear in the same region — the ramp
   stops at the panel footer and alert appears only in the change window. Two reds
   on one screen is a compromise, taken because red for underpayment is the
   strongest convention available and worth more than hue purity.
3. **Glare, per FR-049 above.** Unresolvable before the hardware is in the room.

---

## 6. Revisions — what changed between revision 1 and revision 2, and why

Revision 1's seven changes (§6.1–§6.7) stand as history and are preserved in
Appendix B. Revision 2 adds seven more. The reasoning is recorded here rather
than only in `theme.css`, because later features inherit the reasoning and not
the hex values.

**8. The ground inverted: dark petrol-green → cool off-white.**
*Was*: `--color-surface` `#16211F`, an oxidised-steel slate.
*Now*: `#F1F4F2`, a white enamelled counter.
*Why*: requested by the owner against a supplied reference. The direction
survives because enamel is *classically* a white ground with saturated plates —
revision 1 chose the weathered reading of the same material, revision 2 chooses
the clean one. Three consequences were forced and are recorded separately below:
the ramp lost a tier (9), the change window gained 13 points of contrast (11),
and a "no shadow, no grey" rule had to be added to §0 because a light interface
reaches for both by default.

**9. The category ramp collapsed from two tiers to one, and two hues moved.**
*Was*: five deep plates with bone ink, three bright plates with surface ink.
*Now*: eight plates at L\* 31.9–46.6, all bone ink.
*Why*: forced arithmetic, not taste. A bright plate at L\* 77 has ~1.3:1 against
an L\* 95.9 ground — its edge disappears and it reads as a tint, which §5 names
as the specific way this design would collapse into the reference. `hot-drinks`
moved teal → coffee-amber because teal became the reserved accent band (and
because coffee-amber is what tea actually looks like); `cold-drinks` moved bright
cyan → deep blue because the bright tier no longer exists. This is the one change
in revision 2 that is a **net loss** against revision 1, and §5.3 states it as
such rather than dressing it up.

**10. `--color-accent` moved from saffron `#E8A317` to petrol teal `#0B6E68`,
and the reserved hue band moved with it.**
*Was*: saffron, with 35°–55° excluded from the ramp.
*Now*: teal at 176°, with 170°–190° excluded.
*Why*: saffron on white fails contrast at any usable saturation — `#E8A317`
against `#F1F4F2` is 1.9:1, unusable for a focus ring, let alone text. Teal is
the reference's own brand hue, it is the hue revision 1 spent on its ground so
there is continuity in the system, and freeing 35°–55° is what let `hot-drinks`
take amber. The token *name* and its two assignments (selected method, focus
ring) are unchanged, so the contract holds.

**11. The change window inverted from a 1.14 step to a 15:1 step.**
*Was*: `--color-surface` recessed inside `--color-surface-raised`, both dark.
*Now*: `--color-ink` recessed inside `#FFFFFF`.
*Why*: a free consequence of (8), and the best thing in revision 2. §4 always
claimed the reference was a mechanical totalizer window; a near-black aperture
with white tabular figures is actually that, where a 1.14 luminance step was a
description of one. The underpayment fill deepened from `#F4533F` to `#8E1F14`
for the same reason a stop sign is not pink: on white, a bright red reads as a
highlight and a deep red reads as a stop.

**12. The keypad left the flow and now floats on focus.**
*Was*: permanently visible, 200px of the payment block, never dismissible
(FR-031 as originally written).
*Now*: appears when the received field takes focus, at a fixed position over the
item grid, out of flow.
*Why*: requested by the owner; FR-031 and FR-031a are amended in `spec.md` to
match, rather than being quietly contradicted. It is also what made the rest of
revision 2 fit: the header and nav rail cost 96px of panel height, and without
the 200px the keypad returned, the order line list would have fallen to about
1.2 visible rows. Three rules in §4a keep it from becoming a second signature
element: fixed position, same material as the panel, out of flow. The cost is
recorded in §5 — the resting payment area is less obviously a different register
without a permanent field of keys.

**13. Reem Kufi → Alexandria, IBM Plex Sans Arabic → Readex Pro; the scale
retuned down by 1–3px, except the payment figures, which are frozen.**
*Why*: requested by the owner. The mechanism that makes it work is Reem Kufi's
measured 24px floor (T016) — that floor is what set revision 1's entire rhythm,
and removing it is what allows a 20px tile label with a 14px count under it, a
14px nav label, and a panel with four levels of hierarchy instead of two.
Freezing `--text-change` and `--text-key` while everything else shrinks is
deliberate: FR-028's ratio improves from 1.73× to 1.86× as a *result* of the
retune rather than in spite of it. Vazirmatn is kept because FR-005 is a solved
requirement and re-opening it buys nothing.

**14. Four structural additions from the reference — header, nav rail, category
tiles with counts, in-grid steppers — and two deliberate omissions.**
*Why added*: requested by the owner, and each is given a functional job rather
than shipped as chrome. The search field is a **real filter** over the item set
(FR-052), not decoration. The tile count is a **second non-colour cue** for
category identity (FR-054), which partly answers the ramp regression in (9). The
in-grid stepper (FR-053) removes a trip to the panel for the commonest correction
a cashier makes. The nav rail (FR-051) carries one live destination and four
`aria-disabled` ones.
*Why two things from the reference are omitted*: the reference's **Print** and
**Place Order** buttons implement tendering and printing, which `spec.md` places
out of scope and for which `data-model.md` defines no action. Shipping them inert
would be a lie in the interface, and shipping them working would be a different
feature. Their 68px goes to the order line list. The reference's **notification
bell** is omitted because an offline single-terminal till has nothing to notify.
*Also omitted, and this is the one the reference makes hardest to resist*:
**tables**. The reference is built around `Table No #04`, and Constitution XVI
places tables and floor plans out of scope for v1. The owner confirmed this
directly. No table concept enters the data model, the tokens or the layout.

---

## 7. Post-implementation critique (FR-036, SC-012)

**Not yet written.** It is written after the build, against four screenshots
captured at 1366×768 and 1920×1080 in both the empty and populated states, and it
judges what was built rather than what was planned. Where the build diverges from
§0–§4, the build is what gets criticised.

Revision 1's post-implementation critique is preserved in **Appendix A**. Two of
its six findings are answered by revision 2 and should be checked first:

- **A-2** (the panel footer separates each label from its figure by the full
  panel width) — the panel narrowed from 520 to 460 and the footer is being
  restyled, so this is an opportunity to fix it rather than carry it.
- **A-1** (a third of the plates read red at 1920) — the ramp was redrawn in (9);
  verify at 1920 whether the new hue spacing actually fixed it.

Findings A-3 (fixture images do not read as food) and A-4 (a large empty band at
1920 with a short order) are unchanged by revision 2 and carry forward. A-5 and
A-6 were defects, fixed in revision 1.

---

## Appendix A — revision 1 post-implementation critique (preserved)

Written at T076 against the dark build's four screenshots. Retained because it is
the record of what that build actually got wrong, and because revision 2's §7
must not repeat findings that were already known.

**A-1. The category ramp's `grills` red sat close to `--color-alert` in hue.**
`#b4361f` (13°) against `#f4533f` (8°). Two lightness tiers apart and the alert
only ever filled the change window, so nothing was ambiguous — but `till-1920.png`
showed a grid where a third of the plates were red, and a screen that reads
"mostly red" is not the screen §1 described.

**A-2. The panel footer separated each label from its figure by the full panel
width.** `المجموع` at the inline-end and `15,700 ج.س` at the inline-start, ~450px
apart. Conventional for a receipt, and the total's size carried it, but the
subtotal and discount rows asked the eye to travel further than they should for
figures read in a hurry.

**A-3. The fixture images did not read as food.** Abstract renders, not
photographs. FR-037 was satisfied — every name and price is real Sudanese menu
content — but the with-image card state was being judged against imagery a real
menu would never ship.

**A-4. At 1920 with a short order, the line list left a large empty band.** The
direct cost of the fixed-track frame — the same property that makes SC-003 true.
The right trade for a till, but a genuine emptiness.

**A-5. The confirm flash existed in `theme.css` with no consumer until T072.** A
stated design behaviour went four phases without existing. The build gates cannot
catch this class of gap: `check:tokens` and ESLint verify that no value escapes
the token file, not that every token has a consumer.

**A-6. `leading-none` was overriding `--text-change--line-height` on the change
figure.** Tailwind's default type scale winning over the token, on the single
most important figure on the screen. The mechanical FR-007 layers do not see
this — `leading-none` contains no hex, no px and no rem — so only reading the
generated CSS revealed it. That is the honest limit of the three enforcement
layers.

---

## Appendix B — revision 1 revisions (preserved)

1. The category ramp gained a lightness ladder and a two-tier structure —
   superseded by revision 2 §6.9.
2. The change window moved from beside the keypad to full panel width above it —
   still in force.
3. The keypad became 4 columns × 3 rows, keys 67 × 62px — still in force; only
   its mounting changed (§6.12).
4. `⌫` became the word `حذف`; `+`/`−` became `أكثر`/`أقل` — still in force, and
   extended to the new in-grid stepper.
5. Tab labels were 24px rather than R2's estimated 17–18px, because Reem Kufi's
   counters closed below 24 — superseded by revision 2 §6.13, which removes the
   floor by removing the face.
6. Tab selection is expressed by the category ramp, not by `--color-accent` —
   still in force (§1).
7. Zero border radius screen-wide, hairline rules banned outright — still in
   force, and load-bearing against FR-044 default #3 (§5).
