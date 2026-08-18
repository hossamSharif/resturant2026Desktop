import type { CSSProperties } from 'react';

import { illustrationForCategory } from '../lib/categoryIllustration';

/*
 * The card's image area, in both of its states (FR-030, exclusion X-3a).
 *
 * ---------------------------------------------------------------------------
 * ONE SHAPE, TWO STATES — and that is the whole idea
 * ---------------------------------------------------------------------------
 * The reference sets a circular photograph at the top of every menu card. This
 * client will not supply food photography for roughly two thirds of the menu,
 * which is the problem Story 2 exists to solve and the reason gate 2 exists.
 *
 * The resolution is to keep the reference's COMPOSITION exactly — same disc,
 * same diameter, same position — and change only what fills it. A card with a
 * photograph shows the photograph in the disc. A card without one shows the
 * category's tint in the disc, carrying the category's line drawing.
 *
 * That choice is deliberate about what it costs at gate 2. Filling the image
 * area differently is a difference the exclusion list already licenses (X-3a).
 * Moving, resizing, or removing the disc would be a difference in composition,
 * which X-3 explicitly does NOT cover — "X-3 covers the treatment of the image
 * area", not the card's geometry. So the image-less card is one classified
 * difference rather than four unclassified ones, and a grid mixing both states
 * still reads as one grid rather than two designs.
 *
 * ---------------------------------------------------------------------------
 * WHY THE DRAWING IS A MASK AND NOT AN <img>
 * ---------------------------------------------------------------------------
 * The illustration takes `--cat-ink` — the tint's own paired ink, the same
 * colour the tint already guarantees AA against. An <img> cannot inherit a
 * colour, so it would need nine two-tone SVGs whose colours were baked in, and
 * a baked-in colour is a colour that escaped theme.css (FR-007).
 *
 * `mask-image` plus `background-color: currentColor` inverts that: the SVG
 * supplies the SHAPE and the token supplies the COLOUR. Add a tint later and
 * every drawing pairs with it correctly without being redrawn.
 *
 * It also makes the drawing decorative by construction — it is a background,
 * not a replaced element, so there is no `alt` to write, nothing for a screen
 * reader to announce, and nothing to localise (spec assumptions, FR-030).
 */

const DISC: CSSProperties = {
  /*
   * A circle, from the pill radius rather than from a hand-written 50%: the
   * radius scale is the contract, and `--radius-pill` is "fully rounded".
   *
   * The disc takes its diameter from the block axis and squares itself. That is
   * what lets the card's media area be `flex: 1` — the text below it is fixed,
   * the disc absorbs whatever block space is left, and a name that wraps to two
   * lines shrinks the disc instead of changing the card's height (T042).
   */
  blockSize: '100%',
  aspectRatio: '1',
  borderRadius: 'var(--radius-pill)',
  overflow: 'hidden',
};

const FILL: CSSProperties = {
  ...DISC,
  backgroundColor: 'var(--cat)',
  color: 'var(--cat-ink)',
};

/*
 * The drawing, at 55% of the disc. Large enough to read at arm's length on a
 * cheap panel, small enough that the tint still reads as the card's colour
 * rather than as a border around a glyph.
 */
const DRAWING: CSSProperties = {
  inlineSize: '55%',
  blockSize: '55%',
  backgroundColor: 'currentColor',
  maskRepeat: 'no-repeat',
  maskPosition: 'center',
  maskSize: 'contain',
  WebkitMaskRepeat: 'no-repeat',
  WebkitMaskPosition: 'center',
  WebkitMaskSize: 'contain',
};

interface CategoryMediaProps {
  /** A resolved photograph URL, or undefined for the designed tinted state. */
  src?: string;
  /**
   * The category's NAME, not its id — the drawing is resolved by name on
   * purpose (design decision D3). The tint beside it comes from the id, via the
   * `--cat` custom property an ancestor has already set.
   */
  categoryName: string;
}

export function CategoryMedia({ src, categoryName }: CategoryMediaProps) {
  if (src !== undefined) {
    return (
      <img
        src={src}
        alt=""
        style={DISC}
        className="object-cover"
        // Nothing on this screen animates on load, and a late-decoding image is
        // a layout shift by another name.
        decoding="sync"
        data-figure="item-photo"
      />
    );
  }

  const drawing = illustrationForCategory(categoryName);

  return (
    <span
      style={FILL}
      className="flex items-center justify-center"
      data-figure="item-illustration"
    >
      <span
        aria-hidden="true"
        style={{
          ...DRAWING,
          // Quoted. An unquoted url() token cannot contain every character a
          // bundler puts in a fingerprinted asset path, and the failure mode is
          // silent: the declaration is dropped as invalid, the mask never
          // applies, and the drawing renders as a filled block.
          maskImage: `url("${drawing}")`,
          WebkitMaskImage: `url("${drawing}")`,
        }}
      />
    </span>
  );
}
