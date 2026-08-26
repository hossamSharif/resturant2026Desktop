# Story 8 — the density and type pass, compared against `oreder.png`

**Reference**: `design/reference/oreder.png`
**Captures**: `comparisons/story-7/` (redeployed at the new scale) — `till`,
`till-order`, `cash-payment`, `band-scrolled`, `items`, `item-form`,
`order-history`, each at `1024`, `1366` and `1920`.
**Ruling**: **Ruling C**, `design-plan-003.md`, 2026-08-21.
**Date**: 2026-08-22

## Why this pass exists

Story 7 finished with every extracted token matching the reference and the
screen still not looking like it. Placed side by side on a real terminal the
difference was not colour, radius, shadow or tint — all of those had been
sampled and were right. It was **scale**, and it came from three requirements
that were each individually defensible and collectively fatal:

- Constitution XI-a floored a till card at 90px on its shorter side and a
  primary action at 60px — deliberately *above* the reference's own 98 and 36 —
  and said in as many words that the reference's density is not applied here.
- FR-016a required the category band to span the full screen width, which took
  the top of the order panel away from it.
- The type scale was retained from feature 001, on the reasoning that a 2×
  downscale cannot settle a type size to the pixel.

The result was a 264px item card, a 60px stepper key beside a 21px item name, a
272px payment area in a panel that started below the band, and an order line
list barely two rows tall. On a terminal at OS scaling an order of four items
showed one and a half of them.

Ruling C resolves it: **where the reference and the constitution disagree about
size, the reference wins.**

## What changed

| | before | after | source |
|---|---|---|---|
| `--register-card-min` (till) | 90 | 70 | the reference's card, shorter side |
| `--register-button-block` (till) | 60 | 40 | the reference's primary button |
| `--register-gutter` (till) | 36 | 24 | the reference's measured gutter |
| `--size-card-block` | 264 | 176 | the reference's card, measured |
| `--size-panel-inline` | 460 | 360 | the reference's order panel |
| `--size-line-block` | 76 | 56 | — |
| `--size-payment-block` | 272 | 244 | — |
| `--size-rail-block` | 88 | 68 | — |
| stepper key | 60 × 44 | 26 × 26 | the reference's round mark |
| body type (`--text-line`) | 18 | 13 | the reference's proportion |
| `--text-change` | 52 | 28 | — |
| display / body family | Rubik | Noto Kufi Arabic | instruction |

Three structural changes follow from it:

1. **The order panel spans the category band's row**, running from under the
   header to the bottom of the screen exactly as the reference's does. The band
   now spans the nav and grid columns only.
2. **The settle action returns to its own full-width row**, where the reference
   sets `Place Order`. It shared the method row only because the panel had no
   height for a fourth track.
3. **The category chip is a row, not a column** — the mark at the inline-start
   edge with the name on one line and its item count under it, which is the
   reference's arrangement. The count is quiet text rather than a filled pill;
   the pill was this build's own invention and was most of what made the chip
   too tall.

### What that bought, measured

| | 1366 | 1920 |
|---|---|---|
| order line list | 176px → **332px** | 176px → **644px** |
| lines visible at once | 2.3 → **5.9** | 2.3 → **11.5** |
| item grid columns | 4 → 4 | 6 → 7 |

## Differences from the reference

Every difference is classified against a frozen `exclusions.md` ID or a dated
ruling. **Nothing is unclassified.**

Entries 1–11 of `story-7-comparison.md` (RTL mirroring X-2a–e, the absent
reference features X-1a–i, the image-less card X-3a–d) are unchanged and are not
repeated here. What this pass changes:

| # | Difference | Classification |
|---|---|---|
| 12 | ~~Chips, cards and controls are less dense than the reference's~~ | **RESOLVED.** Gate 2 item 2's till-density ruling is superseded by Ruling C; the density now matches |
| 13 | The order line carries a category-tinted inline-start edge | **Gate 2 item 3** — retained divergence, signed off |
| 14 | The quantity control uses `+` / `−` glyphs | **Ruling A** — a match to the reference |
| 15 | The order line carries a delete control the reference does not show | **Ruling B** |
| 16 | The category band scrolls, with arrows | **Match** |
| 17 | ~~The band spans the full screen width~~ | **RESOLVED by Ruling C.** The band now ends where the panel begins, as the reference's does |
| 18 | The line total sits on the row's second line | **Ruling B** |
| 19 | The type family is Noto Kufi Arabic, not the brief's Rubik | **Ruling C.** A direct instruction; `design-brief.md`'s family is superseded for the Arabic faces. Vazirmatn is retained for numerals |
| 20 | The money keypad is larger than anything the reference draws | **Ruling C, stated exception.** The one place the override deliberately stops — a mis-keyed digit is a wrong amount of money taken and it looks exactly like a right one |
| 21 | The selected payment method is an outline, not a fill | **Match.** The reference outlines its chosen segment; the fill was this build's own |

## Defects found and fixed during this pass

1. **The category picker's pill made the chip too tall.** Replaced with quiet
   text, which is what the reference sets.
2. **`us1-browse-and-add` and `us2-quantities` were scrolling things that no
   longer overflow.** At the new density 28 cards fit on screen at 1920 and 8
   order lines fit in the panel, so both tests were asserting `scrollTop > 0`
   against a container with nowhere to go. Both now guarantee an overflow first
   — the grid through a search that matches 66 of the 79 fixture items, the
   panel through 16 lines — and assert that the overflow exists before relying
   on it. A test whose premise has silently expired passes for the wrong reason
   until the day it fails for the wrong reason.
3. **The band's scroll test read its offset mid-animation.** `scroll-behavior:
   smooth` means the offset immediately after a press is a frame in the middle
   of the animation, so the test saw the band part-way, concluded there was
   further to go, and clicked an arrow that had hidden itself by the time the
   click landed. Every read now waits for two consecutive samples to agree.

## Assertions updated, not deleted (FR-032, SC-010)

Six specs encoded the old floors or the old frame. Each was **rewritten to what
replaces it**, with the reason recorded in the file:

- `tokens.test.ts` — the XI floors, the payment budget (now four rows), and a
  new assertion that the step floor stays *below* the action floor, so the
  rescale cannot quietly undo itself.
- `touch-targets.spec.ts`, `touch-targets-002.spec.ts` — two floors chosen per
  control by the `data-glyph="ruling-a"` marker, not one floor for everything.
- `rail-band.spec.ts` — the band's height and width, plus a new assertion that
  the panel runs from the header to the bottom.
- `us3-pin-keypad.spec.ts`, `us3-payment.spec.ts` — the keypad floor read from
  its token instead of written as a literal.

## Follow-up: the payment panel (Ruling D)

Four instructions after the rescale, recorded as **Ruling D**. Three are
presentation, one changes behaviour:

| | change | note |
|---|---|---|
| Currency | the `ج.س` marker leaves the SCREEN | `formatSDG` unchanged — printed documents still carry it, because a receipt leaves the building and has to name its currency. Amends FR-012a and SC-010 |
| Totals | labels at the inline-start, figures at the inline-end | The three summary figures now fall in the same column as the line totals they add up. Reverses revision 1's finding A-2 |
| Received | **defaults to the order total** | *Behaviour.* An untouched order is no longer an underpayment. FR-057 unchanged — cash that is short still cannot settle the sale |
| Layout | received and change share one row | `--size-payment-block` 244 → 188; the line list takes the difference |

The default is derived from a `receivedTouched` flag rather than seeded into
`receivedEntry`, and that is the part worth keeping: a seeded figure goes stale
the moment a line is added after it, and the sale would commit short with nobody
seeing it. Derived, it follows the total through an added line, a removed line
and an applied discount — all asserted.

Two more differences from the reference, both classified:

| # | Difference | Classification |
|---|---|---|
| 22 | No currency marker beside on-screen amounts | **Ruling D.** The reference sets `$` beside each of its figures, so this is a real difference and not a match |
| 23 | The panel carries a received field and a change window the reference has no counterpart for | **Pre-existing**, and the reference's `Payment Summery` is its analogue. FR-028 and FR-030 require both |

### Defects Ruling D exposed, and fixed

1. **Switching to bank lit the change window red.** `changeDueMinor` was
   `received − total` for every method, and `receivedMinor` is deliberately zero
   for a bank payment (nothing is handed over; `received_minor` is null in the
   payload). So tapping `بنك` announced a shortfall the size of the whole order.
   A transfer produces no change, and `changeDueMinor` now says so directly —
   kept separate from `receivedMinor` because what the cashier was handed and
   what they give back are two different facts, and only one of them is null on
   a transfer. This was pre-existing and only became visible once the two
   figures sat side by side.
2. **`large-order-limits` had no six-digit change left to measure.** It seeded a
   six-figure order and relied on the untouched field reading zero to produce
   the shortfall. It now keys one pound against that order, which is the same
   shortfall reached deliberately.
3. **`baseline-equality` compared the marker along with the figures.** The
   baseline was captured while amounts carried `ج.س`. The marker is now
   normalised out of **both** sides before comparing — the baseline file is NOT
   re-captured, every digit and sign is still compared against the pre-redesign
   record, and a figure that moved still fails. What the normalisation gives up
   is that the marker returning to the screen would not fail here, which is why
   `five-digit-amounts.spec.ts` asserts its absence directly.

### A note on the suite's flakiness

Three full runs each reported around thirty failures that all passed on re-run
in isolation — different specs each time, clustered under three parallel
workers. They are load, not defects. Every failure reported in this document was
confirmed by re-running the spec alone before being treated as real.

## Follow-up: the ground and the sign-in screens (Ruling E)

| | change |
|---|---|
| Discount | a tinted button, where it was muted text. The reasoning that kept it quiet — "a plate here would compete with `أتمم البيع`" — expired when Ruling C moved the settle action to its own row |
| Ground | `bg.png` bundled as `--ground-image`, painted on `body` under an opaque colour fill, visible app-wide through the gutters |
| Sign-in | rebuilt to `users.png`: an app-name bar, one centred card, initial discs, and `تأكيد الاختيار` |

Two differences from `oreder.png`, both classified:

| # | Difference | Classification |
|---|---|---|
| 24 | A line-drawing ground behind the whole application | **Ruling E.** `oreder.png` sets a flat ground, so this is a real difference and not a match. The asset was supplied by name |
| 25 | The discount action carries a tint the reference has no counterpart for | **Ruling E.** The reference's order panel has no discount at all — X-1 covers the reverse direction only, so this needed the ruling |

**Blocked, and recorded rather than worked around**: `design/reference/login.png`
is 0 bytes. The PIN step takes the names step's card, bar and ground so the two
halves of one flow look like one flow, but it is not built to a reference and
should be revisited when the file exists.

### A defect this pass exposed

**Two full-viewport wrappers were painting a lid over the page.** `App.tsx`'s
register wrapper and `TillScreen`'s frame both carried a flat `bg-surface` fill
spanning the whole viewport, so the ground was invisible everywhere no matter
what sat below them. Both dropped the fill. Nothing about contrast changed —
every card, panel, rail and field inside them is opaque on its own, which is
also what makes the drawing safe to put behind them.

### A test that had quietly forked

`us3-role-access` spelled the sign-in sequence out by hand — tap the name, key
the PIN, press done — rather than calling `signInAs`. That was harmless until
the flow gained a step: the helper grew the confirm tap and the copy did not, so
it sat clicking a keypad that was not on screen yet. It now calls the helper.
One place writes the sequence down; a spec that repeats it is a second copy that
drifts silently.

## Verification

- `pnpm build` — 0 hardcoded values across 75 files; ESLint, `tsc`, Vite.
- `node scripts/extract-reference-tokens.mjs` — clean; every rescaled value
  carries a stated derivation rather than a retained one.
- `pnpm test` — 353 unit tests.
- `pnpm test:e2e` — the full suite at 1024, 1366 and 1920.
