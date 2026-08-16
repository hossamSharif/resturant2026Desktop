/*
 * One-bit thresholding (FR-068).
 *
 * A thermal printer has exactly two states per dot: burnt or not. This turns
 * the canvas's RGBA pixels into that, and it is the **last** step before
 * packing — the preview shows the canvas *before* this runs, which is what
 * makes SC-019 structural rather than something the two paths have to be kept
 * agreeing on (contracts/commands.md, Principle IX).
 *
 * ---------------------------------------------------------------------------
 * A HARD THRESHOLD, NOT DITHERING
 * ---------------------------------------------------------------------------
 * Dithering is the right answer for photographs and the wrong one here. These
 * documents are Arabic text and horizontal rules at 203 dpi, where an error
 * diffusion pattern turns letter strokes into speckle and costs legibility at
 * exactly the size — a kitchen ticket read at arm's length in a hot kitchen —
 * where legibility is the whole requirement (design-brief.md).
 *
 * The renderer draws pure black on pure white, so almost every pixel is
 * already at one end and only anti-aliased edges are near the middle. Rounding
 * those to the nearer end is what a printer does anyway.
 */

/**
 * The midpoint. A pixel darker than this burns.
 *
 * 0.5 exactly, expressed in the 0–255 range. Anti-aliased text edges cluster
 * either side of it, and moving it in either direction thickens or thins every
 * stroke on the receipt.
 */
const MIDPOINT = 128;

/**
 * Perceptual luminance weights (Rec. 601).
 *
 * The documents are monochrome, so in practice R = G = B and any weighting
 * gives the same answer. They are correct rather than convenient because the
 * one thing that is *not* monochrome is a logo the restaurant supplies
 * (FR-072), which arrives as whatever colours its designer chose.
 */
const R = 0.299;
const G = 0.587;
const B = 0.114;

/**
 * RGBA canvas pixels → one bit per pixel, row-major, 1 = black.
 *
 * @param data   `ImageData.data` — four bytes per pixel.
 * @param widthDots  Document width, for the length check.
 * @param heightDots Document height, for the length check.
 */
export function threshold(
  data: Uint8ClampedArray,
  widthDots: number,
  heightDots: number,
): Uint8Array {
  const pixels = widthDots * heightDots;
  if (data.length !== pixels * 4) {
    throw new Error(
      `image data length ${data.length} does not match ${widthDots}×${heightDots}`,
    );
  }

  const bits = new Uint8Array(pixels);

  for (let i = 0; i < pixels; i += 1) {
    const offset = i * 4;
    const alpha = data[offset + 3]!;

    /*
     * A TRANSPARENT PIXEL IS WHITE.
     *
     * This is the trap the whole module exists to avoid. An untouched canvas
     * is transparent *black* — `rgba(0, 0, 0, 0)` — so a luminance test that
     * ignores alpha reads 0 and burns it. Every margin of every receipt is
     * untouched canvas, which means getting this wrong does not produce a
     * subtly wrong document: it produces a solid black roll of paper.
     *
     * Composited against white rather than simply skipped, so a semi-opaque
     * logo pixel lands where it would look.
     */
    const a = alpha / 255;
    const luminance =
      (R * data[offset]! + G * data[offset + 1]! + B * data[offset + 2]!) * a +
      255 * (1 - a);

    bits[i] = luminance < MIDPOINT ? 1 : 0;
  }

  return bits;
}
