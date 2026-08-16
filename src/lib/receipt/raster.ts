/*
 * ESC/POS raster packing (contracts/commands.md, *Where the pixels are made*).
 *
 * ---------------------------------------------------------------------------
 * THE BIT ORDER IS THE CONTRACT
 * ---------------------------------------------------------------------------
 *   - MSB first: the leftmost of eight pixels is bit 7, not bit 0.
 *   - 8 horizontal pixels per byte.
 *   - `ceil(width / 8)` bytes per row; a row that is not a multiple of eight
 *     is padded with white.
 *   - **1 = black.** Thermal printers burn where the bit is set, which is the
 *     opposite of every image format that calls 0 black.
 *
 * Rust validates `bytes.length === ceil(widthDots / 8) * heightDots` and
 * refuses a mismatch (FR-068) — a wrong length prints garbage metres of paper.
 * This module is what makes that length right.
 *
 * Nothing here touches a canvas or the DOM. It takes an array of bits and
 * returns packed bytes, which is what lets `tests/unit/raster.test.ts` pin the
 * bit order without a browser.
 */

/**
 * Pack one-bit rows into ESC/POS raster bytes.
 *
 * @param bits   One entry per pixel, row-major, `widthDots * heightDots` long.
 *               Truthy is black. `Uint8Array` rather than `boolean[]` because
 *               that is what `threshold()` produces and what a canvas gives up.
 * @param widthDots  Document width in dots — 576 for 80 mm, 384 for 58 mm.
 * @param heightDots Document height in dots.
 */
export function packRaster(
  bits: Uint8Array,
  widthDots: number,
  heightDots: number,
): Uint8Array {
  if (widthDots <= 0 || heightDots <= 0) {
    throw new Error('a raster needs a positive width and height');
  }
  if (bits.length !== widthDots * heightDots) {
    // Caught here rather than in Rust, so the failure names the renderer that
    // produced it instead of the transport that received it.
    throw new Error(
      `raster bits length ${bits.length} does not match ${widthDots}×${heightDots}`,
    );
  }

  const rowBytes = bytesPerRow(widthDots);
  const out = new Uint8Array(rowBytes * heightDots);

  for (let y = 0; y < heightDots; y += 1) {
    const rowStart = y * widthDots;
    const outRow = y * rowBytes;
    for (let x = 0; x < widthDots; x += 1) {
      if (!bits[rowStart + x]) continue;
      // MSB first: pixel 0 of a byte is bit 7.
      out[outRow + (x >> 3)]! |= 0x80 >> (x & 7);
    }
  }

  return out;
}

/**
 * `ceil(width / 8)`.
 *
 * The same arithmetic as `bytes_per_row` in `src-tauri/src/print/escpos.rs`,
 * and the two must agree or Rust refuses every document this module produces.
 * Duplicated across the language boundary rather than sent over it, because a
 * value that crosses IPC is a value that can be wrong on arrival.
 */
export const bytesPerRow = (widthDots: number): number => Math.ceil(widthDots / 8);
