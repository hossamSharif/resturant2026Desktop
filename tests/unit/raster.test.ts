import { describe, expect, it } from 'vitest';

import { bytesPerRow, packRaster } from '../../src/lib/receipt/raster';
import { threshold } from '../../src/lib/receipt/threshold';

/*
 * T181 — the bit order and the byte length (FR-068).
 *
 * Two properties, and both are the kind that produce spectacular failures when
 * they are wrong rather than subtle ones:
 *
 *   - **the bit order**, because MSB-first reversed prints every byte
 *     mirrored, which looks like a font problem;
 *   - **`ceil(width / 8) * height`**, because a wrong length makes the printer
 *     read whatever follows as raster data and keep burning until the roll
 *     runs out.
 *
 * `src-tauri/src/print/escpos.rs` carries the matching fixture on the Rust
 * side. These two files are the whole agreement between the language that
 * makes the pixels and the language that transmits them.
 */

/** Bits for a `width × height` grid, from rows of `#` (black) and `.`. */
function bitsFrom(rows: string[]): Uint8Array {
  return Uint8Array.from(rows.flatMap((row) => [...row].map((c) => (c === '#' ? 1 : 0))));
}

describe('bytesPerRow — ceil(width / 8)', () => {
  it('is exact on a multiple of eight', () => {
    expect(bytesPerRow(8)).toBe(1);
    expect(bytesPerRow(384)).toBe(48); // 58 mm
    expect(bytesPerRow(576)).toBe(72); // 80 mm
  });

  it('rounds up, so the last byte is padded', () => {
    expect(bytesPerRow(1)).toBe(1);
    expect(bytesPerRow(9)).toBe(2);
    expect(bytesPerRow(385)).toBe(49);
  });
});

describe('packRaster — MSB first, 1 = black', () => {
  it('puts the leftmost pixel in bit 7', () => {
    // A single black pixel at x=0 must be 0x80, not 0x01. Reversed, every
    // byte of every document prints mirrored.
    const packed = packRaster(bitsFrom(['#.......']), 8, 1);
    expect([...packed]).toEqual([0x80]);
  });

  it('puts the rightmost pixel of a byte in bit 0', () => {
    expect([...packRaster(bitsFrom(['.......#']), 8, 1)]).toEqual([0x01]);
  });

  it('packs a hand-written row exactly', () => {
    //  1010_1010  0101_0101
    const packed = packRaster(bitsFrom(['#.#.#.#..#.#.#.#']), 16, 1);
    expect([...packed]).toEqual([0xaa, 0x55]);
  });

  it('packs the same fixture the Rust side tests against', () => {
    // The two files must agree byte for byte; this is that agreement, written
    // down twice on purpose.
    const packed = packRaster(bitsFrom(['#.#.#.#..#.#.#.#', '####........####']), 16, 2);
    expect([...packed]).toEqual([0xaa, 0x55, 0xf0, 0x0f]);
  });

  it('sets nothing for an all-white document', () => {
    const packed = packRaster(new Uint8Array(576 * 4), 576, 4);
    expect(packed.every((byte) => byte === 0)).toBe(true);
  });

  it('sets every bit for an all-black document', () => {
    const packed = packRaster(new Uint8Array(16 * 2).fill(1), 16, 2);
    expect([...packed]).toEqual([0xff, 0xff, 0xff, 0xff]);
  });

  it('pads a width that is not a multiple of eight with white', () => {
    // Nine dots across: two bytes, and the second carries one real pixel plus
    // seven pad bits that must be zero — a printer reads them as pixels.
    const packed = packRaster(bitsFrom(['#########']), 9, 1);
    expect(packed.length).toBe(2);
    expect([...packed]).toEqual([0xff, 0x80]);
  });

  it('produces exactly ceil(width / 8) * height bytes', () => {
    // The length Rust validates (FR-068). Checked across both paper widths and
    // an awkward one, because this is the assertion that stops a document
    // printing until the roll runs out.
    for (const width of [384, 576, 385]) {
      for (const height of [1, 7, 640]) {
        const packed = packRaster(new Uint8Array(width * height), width, height);
        expect(packed.length).toBe(bytesPerRow(width) * height);
      }
    }
  });

  it('refuses a bit array that does not match its dimensions', () => {
    // Caught here so the failure names the renderer, not the transport.
    expect(() => packRaster(new Uint8Array(10), 16, 1)).toThrow(/does not match/);
    expect(() => packRaster(new Uint8Array(0), 0, 0)).toThrow(/positive/);
  });

  it('rows are independent — row 1 cannot bleed into row 0', () => {
    // A bug in the row stride shows up exactly here and almost nowhere else.
    const packed = packRaster(bitsFrom(['........', '########']), 8, 2);
    expect([...packed]).toEqual([0x00, 0xff]);
  });
});

describe('threshold — RGBA canvas pixels to one bit', () => {
  /** An RGBA buffer of `n` pixels, all the same grey. */
  const grey = (n: number, value: number, alpha = 255) =>
    new Uint8ClampedArray(n * 4).map((_, i) => (i % 4 === 3 ? alpha : value));

  it('turns dark pixels black and light pixels white', () => {
    expect([...threshold(grey(2, 0), 2, 1)]).toEqual([1, 1]);
    expect([...threshold(grey(2, 255), 2, 1)]).toEqual([0, 0]);
  });

  it('treats a transparent pixel as white, not as black', () => {
    /*
     * The trap this exists to avoid: an untouched canvas is transparent
     * BLACK — rgba(0,0,0,0) — so a naive luminance test on it reads 0 and
     * burns the entire page. Every margin on every receipt is untouched
     * canvas, so getting this wrong prints a solid black roll.
     */
    expect([...threshold(grey(4, 0, 0), 4, 1)]).toEqual([0, 0, 0, 0]);
  });

  it('produces one bit per pixel, in row-major order', () => {
    const bits = threshold(grey(576 * 3, 0), 576, 3);
    expect(bits.length).toBe(576 * 3);
  });

  it('feeds packRaster directly', () => {
    // The two halves are designed to compose without an adapter, which is what
    // keeps `render → threshold → pack` a straight line.
    const bits = threshold(grey(16 * 2, 0), 16, 2);
    expect([...packRaster(bits, 16, 2)]).toEqual([0xff, 0xff, 0xff, 0xff]);
  });
});
