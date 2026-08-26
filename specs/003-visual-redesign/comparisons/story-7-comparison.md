# Story 7 — the order screen's enhancement, compared against `oreder.png`

**Reference**: `design/reference/oreder.png`
**Captures**: `comparisons/story-7/` — `till`, `till-order`, `cash-payment`,
`band-scrolled`, plus `items`, `item-form` and `order-history` for the screens
the narrow frame moves. Each at `1024`, `1366` and `1920`.
**Date**: 2026-08-21

## What this story changed

Four things, three of them things the reference does and this build did not:

1. The category band is content-width chips over a scrolling track with arrows,
   where it was an equal-fraction grid that silently truncated every name once
   there were more categories than fitted.
2. The quantity control carries `+` and `−` where it carried `أكثر` and `أقل`
   (**Ruling A**).
3. The order line carries a delete control (**Ruling B**), and its layout was
   rebuilt around two fixed control columns with the name between them.
4. The frame adapts from 1024 to 1920, where every track was a fixed figure
   closing against 1366 and 1920 only.

Two things the request named turned out to need no work and were verified rather
than built: the panel's footer and payment area were **already** structurally
fixed — the panel is a four-row grid in which only the line list scrolls — and
the card and the invoice were **already** one quantity, because `TillScreen`
derives the card's figure from `state.lines` instead of mirroring it.

## The binding resolutions did not move

FR-021 and Constitution XI bind 1366×768 and 1920×1080. Measured on the rendered
page, before and after:

| | 1366 | 1920 | 1024 (new) |
|---|---|---|---|
| Category chips fully visible | 8 of 8 | 8 of 8 | 6 of 8, rest reachable by arrow |
| Band overflows | no | no | yes, by ~180px |
| Item grid columns | 4 | 6 | 3 |
| Item card width | 162px | 188px | 149px |
| Nav / panel | 80 / 460 | 80 / 460 | 64 / 400 |

The column counts at both binding resolutions are the figures the frame was
designed around and are unchanged; they are now *derived* from
`--size-item-card-min` through `repeat(auto-fill, minmax(…))` rather than
declared as `grid-cols-4 2xl:grid-cols-6`, which is what makes 1024 and 1280
correct as well.

## Differences from the reference

Every difference is classified against a frozen `exclusions.md` ID, or against a
dated ruling in `design-plan-003.md`. **Nothing is unclassified.**

| # | Difference | Classification |
|---|---|---|
| 1 | Sidebar on the inline-start edge, order panel on the inline-end, whole layout mirrored | **X-2a, X-2b, X-2c** |
| 2 | Arabic text throughout where the reference sets English | **X-2d** |
| 3 | Numerals run LTR inside the one permitted primitive | **X-2e** |
| 4 | No tax row, no donation row, no tip line in the totals block | **X-1a, X-1b, X-1c** |
| 5 | No table number, no floor plan, no dine-in/take-away/served chips | **X-1d, X-1e, X-1f** |
| 6 | Payment methods are `كاش` / `بنك`, not Cash / Card / Scan | **X-1g, X-1h** |
| 7 | No global search chrome in the reference's form | **X-1i** |
| 8 | Item cards carry a tinted disc and a line drawing, not a photograph | **X-3a** |
| 9 | The item name is set larger on a card with no photograph | **X-3b** |
| 10 | A category micro-label sits above the item name | **X-3c** |
| 11 | Cards in categories with no drawing take the neutral default | **X-3d** |
| 12 | Chips, cards and controls are less dense than the reference's | **Gate 2 item 2** — the till-density ruling. Constitution XI-a governs the till; the reference's density is explicitly not applied |
| 13 | The order line carries a category-tinted inline-start edge | **Gate 2 item 3** — retained divergence, signed off |
| 14 | The quantity control uses `+` / `−` glyphs | **Ruling A**. This is now a MATCH to the reference, and the entries recording the word-labelled control as a divergence in the Story 2 (#8) and Story 3 (#18) records are superseded |
| 15 | The order line carries a delete control the reference does not show | **Ruling B** |
| 16 | The category band has scroll arrows and a scrolling track | **Match** to the reference, which draws exactly this. New in this story |
| 17 | The band spans the full screen width rather than sitting inside the content column | **FR-016a**, amended before Story 3 and not reopened. `TillScreen` records the measurement |
| 18 | The line total sits on the row's second line beside the unit price, not on the reference's single line | **Consequence of Ruling B.** The reference's line has three things on it and ours has six; the delete could not be added without the row becoming two columns. Classified under Ruling B as part of what it approved |

### Resolved by this story rather than classified

Two differences present in earlier records are gone rather than reclassified:

- The word-labelled quantity control (Story 2 #8, Story 3 #18) — now matches.
- The equal-fraction category band. The reference always scrolled; this build
  now does too.

## Defects found and fixed during the comparison

Six. Three were caught by putting the capture beside the reference, two by the
new `1024` Playwright project, and one by reading a spec that had started to
assert something other than what it claimed.

1. **The delete glyph was tofu.** U+232B ERASE TO THE LEFT is not in the bundled
   Rubik subset, so the control rendered an empty box on the till while looking
   correct in any review on a machine with a full system font. Replaced with
   U+00D7, which is Latin-1 and certainly present.
2. **The scroll arrows pointed the wrong way.** U+2039 and U+203A are
   Bidi_Mirrored, so writing the pair "correctly" for RTL made the engine
   reverse them a second time and the arrow at the inline-start edge pointed
   away from the content it scrolled to.
3. **The category picker on the item form never scrolled.** Pre-existing, and
   only visible once the frame narrowed: its `overflow-x-auto` sat inside a flex
   parent with the default `min-width: auto`, so the row grew past the form and
   spilled off the edge instead of scrolling. It now wraps, which is the better
   answer for a form field — every category is an equally valid answer to it, and
   a second line shows all of them where a scroller hides some.
4. **The band resized itself mid-scroll.** The arrows are siblings of the track,
   so mounting each one as its end became reachable meant the track was one
   width at rest, narrower in the middle of the journey, and wider again at the
   far end — every chip shifting under a finger already moving toward one, which
   is FR-015. The pair is now reserved together the moment the band can scroll
   at all, and reaching an end changes only an arrow's `visibility`. The
   reachability check in `viewport-fit-002.spec.ts` had to learn the difference:
   a `visibility: hidden` element keeps its box, so a bounding-rect test alone
   would have counted an arrow nobody can see as a way to scroll.
5. **The floating keypad swallowed the item form's save button.** Its inline
   offset was written as `calc(--size-panel-inline + --space-4)` — the order
   panel's width — but the administrative screens have no order panel, so the
   pad had always been sitting in the middle of a screen with nothing there to
   avoid. Latent until the frame could narrow: at 1024 the pad drifted inward
   with the panel and came to rest exactly on `حفظ`, intercepting the click that
   saves the price the pad had just been used to key. Fixed through contract §2
   rather than a branch — the offset is now `--register-keypad-inset`, defined
   in both register blocks, and the component still reads one variable and never
   asks which register it is in.
6. **A spec had stopped asserting what it said.** `us7-shift-report`'s "the
   report column does not widen with the screen" measured once at whatever the
   project's viewport was, called it `at1366`, and compared it against 1920.
   That was true while every project was 1366 or 1920. At 1024 the column is
   bounded by the screen rather than by its own cap, so the test failed on a
   screen that was behaving correctly. It now sets both viewports explicitly, so
   it tests the claim rather than the runner's configuration.

## Verification

- `pnpm check:tokens` — 0 hardcoded values across 75 files.
- `node scripts/extract-reference-tokens.mjs` — clean; all seven new tokens carry
  a stated derivation.
- `pnpm build` — token checks, ESLint (including the build-blocking
  physical-direction rule), `tsc`, Vite build.
- `pnpm test` — 348 unit tests, including 8 new `REMOVE_LINE` cases covering the
  discount re-resolution and the retained cash entry.
- `pnpm test:e2e` — the full suite at **1024, 1366 and 1920**.

### On the six that failed the first full run

The first full three-viewport run reported ten failures, all at 1024. Six of them
passed on re-run in isolation and were load-related flake under a 1.7-hour
three-project run, not defects. The other four were two real problems — the
keypad collision above, which accounted for three of them, and the shift-report
spec's viewport assumption. Both are fixed above rather than retried.
