import { useCallback, useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';

import type { Category, CategoryId } from '../fixtures/types';
import { illustrationForCategory } from '../lib/categoryIllustration';
import { categoryVars } from '../lib/categoryStyle';

/*
 * The category band (FR-016, FR-016a), rebuilt to the reference's chip
 * treatment (T049, Story 3 scenario 2) and made to SCROLL (Story 7).
 *
 * ---------------------------------------------------------------------------
 * WHAT THE REFERENCE DOES HERE
 * ---------------------------------------------------------------------------
 * A row of rounded chips, each carrying a small food icon, the category name,
 * and its item count on a second line. The selected chip is outlined in the
 * teal and filled in the mint; every chip's count sits in a pill. The row is
 * content-width and SCROLLS, with a pair of arrows to move it.
 *
 * All of that is adopted. What is NOT adopted is the reference's chip SIZE —
 * these are the till's primary navigation between menu sections, touched
 * constantly, and Constitution XI-a governs the band rather than the reference.
 *
 * ---------------------------------------------------------------------------
 * WHY IT SCROLLS NOW, AND WHAT THAT FIXED
 * ---------------------------------------------------------------------------
 * The band used to be `grid-template-columns: repeat(n, minmax(0, 1fr))` — one
 * equal fraction per category, always exactly filling the width. That is a
 * layout with no failure mode and therefore no floor: every category added made
 * every OTHER category narrower, and past about nine the names began to
 * ellipsise. Nothing warned about it, because nothing was overflowing; the
 * chips just quietly got worse, and `أرز` and `مشروبات باردة` were always the
 * same width no matter how little or much they needed.
 *
 * Content-width chips over a scrolling track is the reference's own answer and
 * it inverts that: a chip is as wide as its name needs, floored at
 * `--size-chip-min` so short names still make a comfortable target, and the
 * ninth category pushes the row wider rather than squeezing the other eight.
 *
 * The band still spans the FULL SCREEN WIDTH rather than sitting inside the
 * content column as the reference draws it. That decision is FR-016a's and is
 * not reopened here — `TillScreen` records why — and scrolling makes it cost
 * less, not more.
 *
 * ---------------------------------------------------------------------------
 * THE ICON IS THE CATEGORY'S OWN DRAWING
 * ---------------------------------------------------------------------------
 * The same bundled illustration the image-less card uses, at chip size, in the
 * category's own tint. That is not decoration for its own sake: the cashier
 * learns a category as a colour and a drawing on the cards, and the chip that
 * selects it shows the same colour and the same drawing. One category, one
 * mark, in both places it appears.
 *
 * It is never the only content of the chip — the name is always present in
 * words beside it (FR-020, SC-015). An icon that accompanies a label is not an
 * icon-only control.
 */

const TRACK: CSSProperties = {
  gap: 'var(--space-3)',
  paddingInline: 'var(--space-4)',
  paddingBlock: 'var(--space-2)',
  /*
   * The scrollbar is hidden and the row is still scrollable — by the arrows,
   * by a touch drag, by the keyboard, and by a wheel. A horizontal scrollbar
   * inside a band this shallow would eat a fifth of the chip's height to draw a
   * control nobody on a touch panel can grab.
   */
  scrollbarWidth: 'none',
  scrollBehavior: 'smooth',
};

const CHIP: CSSProperties = {
  borderRadius: 'var(--radius-control)',
  borderWidth: 'var(--size-hairline)',
  borderStyle: 'solid',
  paddingInline: 'var(--register-control-pad)',
  paddingBlock: 'var(--space-2)',
  // The mark and the label sit SIDE BY SIDE, which is how the reference draws
  // them — see the render below.
  gap: 'var(--space-3)',
  /*
   * Content-width, floored — never stretched, never shrunk. `flex: 0 0 auto`
   * is what makes the row overflow instead of compressing, which is the whole
   * point of the change; `--size-chip-min` is what stops a one-word category
   * from becoming a smaller target than a two-word one.
   */
  flex: '0 0 auto',
  minInlineSize: 'var(--size-chip-min)',
};

const UNSELECTED: CSSProperties = {
  ...CHIP,
  backgroundColor: 'var(--color-surface-raised)',
  borderColor: 'var(--color-hairline)',
  color: 'var(--color-ink)',
};

/*
 * Selected: the mint fill and the teal edge, exactly as the reference sets it.
 * The fill is `--color-primary-tint`, which carries `--color-ink` and never
 * white — so the label needs no colour of its own here.
 */
const SELECTED: CSSProperties = {
  ...CHIP,
  backgroundColor: 'var(--color-primary-tint)',
  borderColor: 'var(--color-accent)',
  color: 'var(--color-ink)',
};

/*
 * The count, in a pill (`--radius-pill`). Quiet when the chip is not selected,
 * and turning `--color-accent` teal when it is — the reference's own emphasis,
 * and the reason `--color-accent` was contrast-corrected against white.
 */
/*
 * The count, under the name, as a plain figure.
 *
 * The reference sets it as quiet grey text on a second line — `164 items` —
 * NOT as a filled pill. The pill was this build's own invention, and at the
 * reference's chip size it is the single thing that made the chip too tall:
 * a pill needs its own padding on both axes, and it was carrying a figure that
 * is already unambiguous as text under a category name.
 *
 * The selected chip's count takes the accent as its INK rather than as a fill,
 * so the emphasis the pill carried survives without the box.
 */
const COUNT: CSSProperties = {
  color: 'var(--color-ink-muted)',
};

const COUNT_SELECTED: CSSProperties = {
  color: 'var(--color-accent)',
};

/*
 * The chip's mark: the category's drawing on a tile filled with the category's
 * own tint — a small version of exactly what the card's image area does, which
 * is the point. The reference sets a rounded icon tile in each of its chips and
 * this is that tile.
 *
 * It is also this component's appearance of the tint for
 * `ramp-single-source.spec.ts`. That spec's real claim is that the tab, the
 * card and the order line resolve a category to ONE value through one source;
 * the chip has to carry `--cat` somewhere for the claim to still mean anything
 * here, and a tile the cashier can actually see is a better place for it than
 * the thin under-edge it replaced.
 */
const MARK_TILE: CSSProperties = {
  inlineSize: 'var(--space-8)',
  blockSize: 'var(--space-8)',
  backgroundColor: 'var(--cat)',
  color: 'var(--cat-ink)',
  borderRadius: 'var(--radius-control)',
};

const MARK: CSSProperties = {
  inlineSize: '68%',
  blockSize: '68%',
  backgroundColor: 'currentColor',
  maskRepeat: 'no-repeat',
  maskPosition: 'center',
  maskSize: 'contain',
};

/*
 * The scroll arrows (Ruling A).
 *
 * They sit in the flow at the band's two inline edges rather than floating over
 * the chips: an arrow overlaying the row would cover whichever chip happened to
 * be under it, and the chip it covered would still be tappable underneath,
 * which is how a cashier selects the wrong category.
 *
 * Each is `--size-glyph-key` square — the reference's own mark size, held to
 * `--size-touch-step` rather than to the action floor (Ruling C) — and rendered
 * only when there is somewhere to go in that direction. An arrow that is always there and sometimes does nothing
 * teaches the cashier to ignore it.
 */
const ARROW: CSSProperties = {
  blockSize: 'var(--size-glyph-key)',
  inlineSize: 'var(--size-glyph-key)',
  borderRadius: 'var(--radius-control)',
  backgroundColor: 'var(--color-surface-raised)',
  borderWidth: 'var(--size-hairline)',
  borderStyle: 'solid',
  borderColor: 'var(--color-hairline)',
  color: 'var(--color-ink)',
};

interface CategoryRailProps {
  categories: Category[];
  counts: Map<string, number>;
  selected: CategoryId;
  onSelect: (id: CategoryId) => void;
}

export function CategoryRail({
  categories,
  counts,
  selected,
  onSelect,
}: CategoryRailProps) {
  const ordered = [...categories].sort((a, b) => a.order - b.order);
  const track = useRef<HTMLDivElement>(null);

  /*
   * Whether the band can scroll at all, and which ends it has reached.
   *
   * Measured from the element rather than inferred from the category count,
   * because the count does not decide it: the same eight categories overflow at
   * 1024 and do not at 1366, and `--size-chip-min` changes what fits again.
   *
   * `scrollLeft` is NEGATIVE in an RTL container in every engine this ships on,
   * which is why the ends are read through `Math.abs` and compared against the
   * overflow rather than against zero and the width. Writing this as
   * `scrollLeft > 0` is the classic RTL carousel bug: correct in LTR, and the
   * inline-start arrow never appears in Arabic.
   *
   * `canScroll` is tracked SEPARATELY from the two ends, and that separation is
   * the whole reason the arrows do not move the band underneath the cashier —
   * see the render below.
   */
  const [overflow, setOverflow] = useState({
    canScroll: false,
    atStart: true,
    atEnd: false,
  });

  const measure = useCallback(() => {
    const el = track.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    // A sub-pixel remainder is not a scrollable distance. Without the slack the
    // end arrow stays visible forever on a fractional layout.
    const at = Math.abs(el.scrollLeft);
    setOverflow({ canScroll: max > 1, atStart: at <= 1, atEnd: max - at <= 1 });
  }, []);

  useEffect(() => {
    measure();
    const el = track.current;
    if (!el) return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [measure, ordered.length]);

  /*
   * Keep the selected chip in view.
   *
   * Selection can move without a tap on this band — the search field clears and
   * restores it, and `TillScreen` seeds it from the first category once the
   * menu arrives — so scrolling on click alone would leave the marked chip off
   * screen exactly when nobody pressed it.
   *
   * `block: 'nearest'` matters as much as the inline part: without it the
   * browser is entitled to scroll the whole page to bring the chip vertically
   * into view, and `body` does not scroll here.
   */
  useEffect(() => {
    const el = track.current?.querySelector(`[data-tab="${CSS.escape(selected)}"]`);
    el?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  }, [selected]);

  /**
   * One chip-and-a-bit per press, so the cashier keeps their place.
   *
   * The POSITIONAL `scrollBy(x, y)` rather than the options form. `{ left: … }`
   * is a physical direction and FR-011's ESLint rule fails the build on one —
   * correctly, even though this is a DOM call rather than a style property,
   * because there is no `inlineStart` scroll API and a physical name here would
   * be the one place the codebase reasons in left and right.
   *
   * `direction` is signed for the INLINE axis by the caller, and this resolves
   * it onto the physical one. That resolution is not optional and is not
   * something the browser does for you: `scrollBy`'s x is always physical, so
   * in RTL — where the scroll range runs from -max to 0 — moving toward the
   * inline END means a NEGATIVE delta. The first build of this asked the end
   * arrow for a positive delta, and it did nothing at all: the track was
   * already at scrollLeft 0 and the arrow was pushing it further into a range
   * that does not exist.
   *
   * Smooth motion comes from `scroll-behavior` on the track, which the
   * reduced-motion media query in theme.css can reach — an options object
   * naming `behavior: 'smooth'` here could not be suppressed.
   */
  const nudge = (direction: 1 | -1) => {
    const el = track.current;
    if (!el) return;
    const physical = getComputedStyle(el).direction === 'rtl' ? -1 : 1;
    el.scrollBy(physical * direction * Math.round(el.clientWidth * 0.6), 0);
  };

  const arrow = (
    /** Which end of the INLINE axis, not which side of the screen. */
    edge: 'start' | 'end',
    glyph: string,
    word: string,
    /** At this end already: nothing to scroll to, so nothing to press. */
    spent: boolean,
  ) => (
    <button
      type="button"
      data-control={`scroll-categories-${edge}`}
      // Ruling A's marker — see QtyStepper. `text-labels.spec.ts` exempts the
      // control and asserts this label in the same pass.
      data-glyph="ruling-a"
      aria-label={word}
      onClick={() => nudge(edge === 'end' ? 1 : -1)}
      className="flex shrink-0 items-center justify-center"
      /*
       * `visibility: hidden`, NOT unmounted, and not `opacity: 0`.
       *
       * Hidden rather than removed because removing it would give the track
       * back the arrow's width — see the render below for why that is the bug
       * this avoids. Hidden rather than transparent because `visibility` is the
       * one of the three that also takes the control out of the accessibility
       * tree and out of the tab order: a button a cashier can reach by keyboard
       * but not see, which does nothing when pressed, is worse than no button.
       * The cross-cutting specs skip hidden elements for the same reason.
       */
      style={spent ? { ...ARROW, visibility: 'hidden' } : ARROW}
    >
      <span aria-hidden="true">{glyph}</span>
    </button>
  );

  return (
    <div
      className="flex h-full w-full items-center"
      style={{ paddingInline: 'var(--space-3)', gap: 'var(--space-2)' }}
    >
      {/*
        * The glyphs are written as they read in LTR, and the BIDI ALGORITHM
        * turns them round.
        *
        * U+2039 and U+203A are Bidi_Mirrored characters: inside an RTL run the
        * engine draws them reversed. So `‹` — which points toward the start of
        * an LTR line — is drawn pointing RIGHT here, which is toward the start
        * of an RTL line. The mirroring is the feature, and writing the pair the
        * "obvious" way round defeats it: the first build set the start arrow to
        * `›` and shipped an arrow at the right-hand edge pointing left, away
        * from the content it scrolls to.
        *
        * This is also why they are not swapped in JSX. The FLEX ORDER already
        * mirrors — the start arrow is the first child and therefore sits at the
        * right in RTL — so reversing the glyphs as well would reverse them
        * twice. The words behind them say the same thing in Arabic and are not
        * mirrored by anything.
        */}
      {/*
        * BOTH slots, or neither — never one.
        *
        * The arrows are siblings of the track rather than an overlay on it (an
        * arrow drawn over a chip leaves that chip tappable underneath, which is
        * how a cashier selects the wrong category). That means each one takes
        * width away from the track, and THAT is why their presence cannot
        * follow the scroll position: a band showing one arrow at rest, two in
        * the middle and one at the far end would resize its own viewport twice
        * on the way across, shifting every chip under the finger already moving
        * toward one. FR-015 is exactly this rule.
        *
        * So the pair is reserved together the moment the band can scroll at
        * all, and reaching an end only changes an arrow's VISIBILITY. The track
        * is then one width for the whole journey.
        *
        * It also makes the measurement stable. `canScroll` is read while the
        * slots are in whatever state they are already in, and both transitions
        * are one-way: a band that overflows still overflows once the slots have
        * taken their width, and a band that fits still fits once they are gone.
        * There is no width at which showing the arrows hides them again.
        */}
      {overflow.canScroll
        ? arrow('start', '‹', 'مرّر إلى بداية المجموعات', overflow.atStart)
        : null}

      <div
        ref={track}
        role="tablist"
        onScroll={measure}
        data-region="category-track"
        /*
          * Rule 3's opt-in, read by `viewport-fit-002.spec.ts`. It is not
          * a free pass: the same spec asserts that whenever this track is
          * actually overflowing, visible `scroll-*` controls are on screen
          * to reach both of its ends. Removing the arrows below would fail
          * that assertion rather than quietly stranding a category.
          */
        data-inline-scroll="arrows"
        className="flex h-full min-w-0 flex-1 items-stretch overflow-x-auto overflow-y-hidden [&::-webkit-scrollbar]:hidden"
        style={TRACK}
      >
        {ordered.map((category) => {
          const isSelected = category.id === selected;
          const count = counts.get(category.id) ?? 0;
          const drawing = illustrationForCategory(category.name);
          return (
            <button
              key={category.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              data-tab={category.id}
              data-tab-count={count}
              onClick={() => onSelect(category.id)}
              /*
               * THE REFERENCE'S CHIP, which is a ROW and not a column.
               *
               * The mark sits at the inline-start edge and the two lines of
               * text beside it — the name on one line, the item count under
               * it. This build had them stacked and centred, which made the
               * chip both taller and wider than it needed to be and lost the
               * alignment that lets a row of chips be scanned down one edge.
               *
               * Inline-start rather than "left": in RTL the inline-start edge
               * is the right of the screen, so the mark leads the name exactly
               * as it does in the reference. Writing it as `left` would put the
               * mark after the word it belongs to (X-2a).
               */
              className="flex items-center justify-start overflow-hidden text-start"
              style={{
                ...categoryVars(category.id),
                /*
                 * The mark reads the tint's paired INK rather than the tint
                 * itself. A pastel drawing on a near-white chip is invisible at
                 * arm's length; the paired ink is the one colour guaranteed to
                 * clear AA against its own tint, which makes it dark enough to
                 * read on any surface this chip can take.
                 */
                '--cat-mark': 'var(--cat-ink)',
                ...(isSelected ? SELECTED : UNSELECTED),
              } as CSSProperties}
            >
              <span
                data-figure="tab-mark"
                style={MARK_TILE}
                className="flex shrink-0 items-center justify-center"
              >
                <span
                  aria-hidden="true"
                  style={{ ...MARK, maskImage: `url("${drawing}")` }}
                />
              </span>
              {/* `whitespace-nowrap` rather than `truncate`: the chip is sized
                * by this name now, so it must not offer to wrap or ellipsise —
                * it must make the chip wider and let the track scroll. */}
              {/* The name over its count, as one block beside the mark. */}
              <span className="flex min-w-0 flex-col items-start">
                <span
                  data-tab-label
                  className="font-display text-tab whitespace-nowrap"
                >
                  {category.name}
                </span>
                {/* No `صنف` suffix: the numeral under a category name is
                  * unambiguous, and the suffix is what pushes the chip wide
                  * enough to truncate the name it sits under. */}
                <span
                  className="font-numeric text-tab-count tabular-nums"
                  style={isSelected ? COUNT_SELECTED : COUNT}
                >
                  {count}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {overflow.canScroll
        ? arrow('end', '›', 'مرّر إلى بقية المجموعات', overflow.atEnd)
        : null}
    </div>
  );
}
