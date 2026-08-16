import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

import { defaultSeed, installMockIpc } from './helpers/mockIpc';
import { openKeypad, openTill, seedOrder } from './helpers/seed';

/*
 * T203 — a long order's receipt renders and prints in full, without clipping
 * (FR-080).
 *
 * ---------------------------------------------------------------------------
 * WHAT "WITHOUT CLIPPING" ACTUALLY MEANS HERE, IN TWO PLACES
 * ---------------------------------------------------------------------------
 * FR-080 says *render and print*, and those are two different failures with
 * two different causes, so this spec pins both:
 *
 *   RENDER — `renderDocument` measures every block before it sizes the canvas,
 *            so a taller document produces a taller canvas. The failure this
 *            guards is a fixed canvas height: the first twenty lines would
 *            look perfect and everything after them would be gone, silently,
 *            with no error anywhere. So the last block on the document — the
 *            thank-you line — is asserted to carry ink.
 *
 *   PRINT  — the raster carries its own height, and the byte length must stay
 *            `ceil(width / 8) * height` at any height. Thermal paper is
 *            continuous: there is no page, no pagination and nothing to
 *            overflow. A length that stopped growing would be a receipt cut
 *            off mid-roll, and Rust's `Validation` check would reject it.
 *
 * And one more, on screen rather than on paper: the PREVIEW of a receipt
 * taller than the viewport must scroll rather than crop. A `max-height` on
 * the canvas would satisfy every assertion about the canvas itself while
 * showing the operator half a document.
 */

/*
 * Distinct items, each becoming its own line — a party order, not a mash.
 *
 * Forty-one lines rather than a comfortable twenty, for one reason: the
 * preview is scaled to a FIXED measure, so at 1920 the same document renders
 * shorter in CSS pixels than it does at 1366. Twenty-five lines overflowed the
 * viewport at 1366 and not at 1920 — and a scrolling assertion that only holds
 * at one of the two binding resolutions is worth very little. This length
 * overflows at both.
 *
 * Grouped by category rather than interleaved, because `seedOrder` taps a
 * category tab before each item and a shuffled list pays for forty of them.
 */
const LONG_ORDER = [
  // grills
  'shawaya-dani',
  'kabab-hella',
  'tikka-lahm',
  'shish-tawook',
  'rish-dani',
  'kofta-mashwiya',
  'dajaj-nisf',
  'dajaj-kamil',
  'samak-bulti',
  'kibda-mashwiya',
  'tihal-mashwi',
  'lahm-mafroom',
  'ajniha-thoom',
  'shawaya-mushakkala',
  'sujuk-sudani',
  // sandwiches
  'sand-shawarma-lahm',
  'sand-shawarma-dajaj',
  'sand-falafel',
  'sand-kibda',
  'sand-taamiya',
  'sand-burger',
  'sand-sujuk',
  'sand-bayd-jibna',
  // rice
  'ruz-khalta',
  'biryani-dajaj',
  'biryani-lahm',
  'ruz-abyad',
  'kabsa-dani',
  'ruz-khudar',
  // stews
  'mulah-rob',
  'mulah-taglia',
  'mulah-weka',
  'mulah-bamia',
  'mulah-sharmoot',
  'mulah-naimiya',
  // salads
  'salata-khadra',
  'salata-zabadi',
  'salata-aswad',
  'salata-tamatim',
  'dagga-sudaniya',
  // desserts
  'basbousa-gishta',
];

const SHORT_ORDER = ['shawaya-dani'];

async function sell(page: Page, items: string[]) {
  await seedOrder(page, items);
  await expect(page.locator('[data-line]')).toHaveCount(items.length);

  await openKeypad(page);
  // Six digits is the entry ceiling and sits above any order the menu can
  // reach, so one amount covers both the short and the long order.
  for (const digit of '999999') await page.locator(`[data-key="${digit}"]`).click();
  await page.locator('[data-action="commit-order"]').click();
  await expect(page.locator('[data-line]')).toHaveCount(0);
}

async function previewLatest(page: Page) {
  await page.locator('[data-nav="shift"]').click();
  await page.locator('[data-action="open-history"]').click();
  await page.locator('[data-action="preview-1"]').click();
  await expect(page.locator('[data-region="receipt-preview"] canvas')).toBeVisible();
  return page.locator('[data-region="receipt-preview"] canvas');
}

/** The canvas's own dot dimensions — not its CSS size. */
async function dots(canvas: ReturnType<Page['locator']>) {
  return canvas.evaluate((el) => {
    const c = el as HTMLCanvasElement;
    return { width: c.width, height: c.height };
  });
}

test.beforeEach(async ({ page }) => {
  /*
   * Forty-one real card taps, each preceded by a category tab where the
   * category changes, is genuinely slower than the 30-second default — and
   * seeding the order through the actual controls is the point (`seedOrder`'s
   * own comment). This is a raised budget for a deliberately large order, not
   * cover for a slow screen: SC-013's thirty-second bound is measured on the
   * ordinary sale, in `us5-cash-sale.spec.ts`, and is untouched by this.
   */
  test.setTimeout(120_000);

  await installMockIpc(page, {}, defaultSeed());
  await openTill(page, 'cashier');
});

test('a long receipt produces a taller canvas at the same width (FR-080, FR-068)', async ({
  page,
}) => {
  await sell(page, SHORT_ORDER);
  const short = await dots(await previewLatest(page));

  await installMockIpc(page, {}, defaultSeed());
  await openTill(page, 'cashier');
  await sell(page, LONG_ORDER);
  const long = await dots(await previewLatest(page));

  // The width is the paper and does not move with content. The height is the
  // document and must.
  expect(long.width).toBe(short.width);
  expect(long.width).toBe(576);

  /*
   * Twenty-four extra lines at the body size — 26 dots plus 8 of leading —
   * is upward of 800 dots of additional document. Asserting the real
   * arithmetic rather than merely `>` is what catches a canvas that grew a
   * little and then hit a cap.
   */
  const perLine = 26 + 8;
  const added = (LONG_ORDER.length - SHORT_ORDER.length) * perLine;
  expect(long.height - short.height).toBeGreaterThanOrEqual(added);
});

test('every line of the long order is on the receipt (FR-080)', async ({ page }) => {
  await sell(page, LONG_ORDER);
  const canvas = await previewLatest(page);

  /*
   * Counting rows of the raster that carry ink, rather than reading text back
   * off a bitmap. A document of N item lines plus the header, the totals and
   * the footer has strictly more inked bands than N — if a cap had truncated
   * it, the count would fall short of the line count alone.
   */
  const inkedBands = await canvas.evaluate((el) => {
    const c = el as HTMLCanvasElement;
    const { data } = c.getContext('2d')!.getImageData(0, 0, c.width, c.height);
    let bands = 0;
    let inPrevious = false;
    for (let y = 0; y < c.height; y += 1) {
      let inked = false;
      for (let x = 0; x < c.width && !inked; x += 1) {
        const offset = (y * c.width + x) * 4;
        if (data[offset]! < 128 && data[offset + 3]! > 0) inked = true;
      }
      if (inked && !inPrevious) bands += 1;
      inPrevious = inked;
    }
    return bands;
  });

  expect(inkedBands).toBeGreaterThan(LONG_ORDER.length);
});

test('the last block on the document carries ink — nothing is cut off (FR-080)', async ({
  page,
}) => {
  await sell(page, LONG_ORDER);
  const canvas = await previewLatest(page);

  /*
   * `customerReceipt` closes with the thank-you line and then 48 dots of
   * blank paper so the tear-off does not cut the text. So the ink must reach
   * into the band just above that tail — and the very bottom must be blank,
   * which is the second half of the same claim: the canvas is exactly as tall
   * as the document, not arbitrarily taller.
   */
  const tail = await canvas.evaluate((el) => {
    const c = el as HTMLCanvasElement;
    const context = c.getContext('2d')!;
    const inkIn = (from: number, to: number) => {
      const { data } = context.getImageData(0, from, c.width, to - from);
      for (let i = 0; i < data.length; i += 4) {
        if (data[i]! < 128 && data[i + 3]! > 0) return true;
      }
      return false;
    };
    return {
      // The 40 dots ending where the closing gap begins.
      closingLine: inkIn(c.height - 88, c.height - 48),
      // The tear-off margin itself.
      blankTail: inkIn(c.height - 40, c.height),
    };
  });

  expect(tail.closingLine, 'the receipt is truncated before its last line').toBe(true);
  expect(tail.blankTail, 'the tear-off margin is not blank').toBe(false);
});

test('the raster stays ceil(width / 8) × height at full length (FR-080, FR-068)', async ({
  page,
}) => {
  await sell(page, LONG_ORDER);
  const canvas = await previewLatest(page);

  /*
   * The print half of FR-080, driven through the real modules the print path
   * uses — `threshold` then `packRaster`, on the same canvas instance the
   * preview is showing. Both of those throw on a length mismatch, so a raster
   * that stopped growing fails here rather than reaching Rust's `Validation`
   * check at the till.
   */
  const packed = await canvas.evaluate(async (el) => {
    const c = el as HTMLCanvasElement;

    /*
     * The specifier goes through a variable so it stays a RUNTIME path.
     * These are dev-server URLs — the module graph Vite is already serving to
     * the page — and `tsc` resolving them as if they were source imports from
     * `tests/e2e/` is exactly what it should not do.
     */
    type Threshold = typeof import('../../src/lib/receipt/threshold');
    type Raster = typeof import('../../src/lib/receipt/raster');
    const load = (path: string): Promise<unknown> => import(/* @vite-ignore */ path);

    const [{ threshold }, { packRaster }] = (await Promise.all([
      load('/src/lib/receipt/threshold.ts'),
      load('/src/lib/receipt/raster.ts'),
    ])) as [Threshold, Raster];

    const { data } = c.getContext('2d')!.getImageData(0, 0, c.width, c.height);
    const bits = threshold(data, c.width, c.height);
    return {
      bytes: packRaster(bits, c.width, c.height).length,
      width: c.width,
      height: c.height,
    };
  });

  expect(packed.bytes).toBe(Math.ceil(packed.width / 8) * packed.height);
  // And it is genuinely a long document, not a short one that happened to
  // satisfy the arithmetic.
  expect(packed.height).toBeGreaterThan(1000);
});

test('the preview scrolls to show the whole document rather than cropping it', async ({
  page,
}) => {
  await sell(page, LONG_ORDER);
  const canvas = await previewLatest(page);

  const geometry = await canvas.evaluate((el) => {
    const c = el as HTMLCanvasElement;
    const box = c.getBoundingClientRect();
    const screen = c.closest('[data-screen="reprint"]')!;
    return {
      renderedHeight: box.height,
      renderedWidth: box.width,
      dotWidth: c.width,
      dotHeight: c.height,
      viewport: window.innerHeight,
      scrollHeight: screen.scrollHeight,
      clientHeight: screen.clientHeight,
      overflowY: getComputedStyle(screen).overflowY,
    };
  });

  // The document really is taller than the screen — otherwise this proves
  // nothing.
  expect(geometry.renderedHeight).toBeGreaterThan(geometry.viewport);

  /*
   * The canvas is displayed at its full aspect ratio: scaled by CSS, never
   * clamped. A `max-block-size` would show as a rendered height below the
   * ratio, which is precisely the clipping FR-080 forbids.
   */
  const ratio = geometry.dotHeight / geometry.dotWidth;
  expect(geometry.renderedHeight).toBeCloseTo(geometry.renderedWidth * ratio, 0);

  // …and the screen around it scrolls, so the operator can reach the bottom.
  expect(geometry.overflowY).toBe('auto');
  expect(geometry.scrollHeight).toBeGreaterThan(geometry.clientHeight);
});

test('the bottom of a long receipt is reachable by scrolling', async ({ page }) => {
  await sell(page, LONG_ORDER);
  await previewLatest(page);

  const screen = page.locator('[data-screen="reprint"]');
  await screen.evaluate((el) => el.scrollTo(0, el.scrollHeight));

  // The actions sit below the preview, so reaching them at all is the proof
  // that the long document did not push them out of the document's reach.
  await expect(page.locator('[data-action="reprint-receipt"]')).toBeInViewport();
});
