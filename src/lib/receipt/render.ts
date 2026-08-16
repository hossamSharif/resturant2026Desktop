/*
 * The document renderer (FR-067, FR-068, FR-069, FR-080, Principle IX).
 *
 * ---------------------------------------------------------------------------
 * ONE RENDERER, TWO CONSUMERS, AND THE PREVIEW IS THE SAME CANVAS
 * ---------------------------------------------------------------------------
 * FR-067 makes one renderer the source of both preview and print. That is not
 * a convention here — it is structural: `renderDocument` returns a canvas,
 * `ReceiptPreview` displays **that instance**, scaled, and the print path
 * takes the same instance and thresholds it. There is no second drawing code
 * path for the two to drift apart on, which is what makes SC-019 true by
 * construction.
 *
 * ---------------------------------------------------------------------------
 * WHY THE CANVAS IS IN THE WEBVIEW
 * ---------------------------------------------------------------------------
 * FR-069 requires Arabic to be **shaped** — letters joined and
 * context-dependent forms chosen — and then sent as an image, never as printer
 * text. A thermal printer's built-in font cannot shape Arabic at all.
 *
 * The webview already contains a text engine that shapes Arabic correctly,
 * because it is rendering the whole application in it. `fillText` on a canvas
 * goes through that engine. Putting the canvas in Rust would mean shipping a
 * shaping engine and the fonts to the native layer to reproduce, badly, what
 * the webview does already (contracts/commands.md, *Where the pixels are
 * made*).
 *
 * ---------------------------------------------------------------------------
 * THE DOT WIDTH IS A SETTING, NOT A CONSTANT
 * ---------------------------------------------------------------------------
 * 576 dots for 80 mm paper, 384 for 58 mm (FR-068). It arrives as a parameter
 * and **nothing else in the document changes with it** (T200, spec scenario
 * 10): the layout is expressed in fractions of the width and in dots derived
 * from it, so the same document description produces a correct receipt at
 * either width.
 */

export const DEFAULT_DOT_WIDTH = 576;

/** Type scale, in dots at 203 dpi. Roughly 3, 4, and 8 mm tall. */
export const SIZE = {
  small: 20,
  body: 26,
  large: 34,
  /** The kitchen ticket's order number, readable across a hot kitchen. */
  huge: 96,
} as const;

export type Align = 'start' | 'center' | 'end';

/**
 * A document, as blocks. Deliberately a small vocabulary — five kinds — so
 * that both layouts are descriptions rather than drawing code, and so a change
 * to how a `row` looks lands on every receipt at once.
 *
 * **There is no `rule` block.** §0 bans hairlines, and that reasoning survives
 * the trip to paper: separation is space here as it is on screen. A thermal
 * receipt reads perfectly well on spacing, and adding a rule for print would
 * make the printed document the one place in the product with a line in it.
 */
export type Block =
  | { kind: 'text'; text: string; size?: number; bold?: boolean; align?: Align }
  /** A label and a figure on one line — the shape most of a receipt is. */
  | { kind: 'row'; start: string; end: string; size?: number; bold?: boolean }
  | { kind: 'gap'; dots: number }
  /** The restaurant's logo (FR-072). Scaled to fit, centred. */
  | { kind: 'image'; source: CanvasImageSource; widthDots: number; heightDots: number };

export interface ReceiptDocument {
  blocks: Block[];
}

/** Dots of blank paper on each side, and above and below the content. */
const MARGIN = 16;
/** Extra dots between the baselines of consecutive lines. */
const LEADING = 8;

/**
 * Wrap `المصدر` in LTR isolates so digits and Latin read left-to-right inside
 * an RTL line (FR-095).
 *
 * `⁦` is LRI and `⁩` is PDI. The canvas text engine honours them the
 * same way the DOM does, which is why `<Amount>`'s `<bdi dir="ltr">` and this
 * produce the same result — one mechanism, two media.
 */
export const ltr = (value: string): string => `⁦${value}⁩`;

/**
 * Render a document to an offscreen canvas at `widthDots`.
 *
 * Two passes: measure every block to find the height, then draw. The canvas
 * cannot be sized until the height is known, and resizing it mid-draw clears
 * it — so measuring first is not an optimisation, it is the only order that
 * works.
 *
 * **A long receipt simply produces a taller canvas** (FR-080). There is no
 * page, no clipping and no pagination: the raster carries its own height and
 * thermal paper is continuous.
 */
export function renderDocument(
  document_: ReceiptDocument,
  widthDots: number = DEFAULT_DOT_WIDTH,
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = widthDots;

  const measuring = canvas.getContext('2d');
  if (!measuring) throw new Error('the webview provided no 2d canvas context');

  const contentWidth = widthDots - MARGIN * 2;

  // ---- pass 1: how tall? ------------------------------------------------
  let height = MARGIN;
  for (const block of document_.blocks) {
    height += blockHeight(block, contentWidth);
  }
  height += MARGIN;
  canvas.height = Math.max(1, Math.ceil(height));

  // ---- pass 2: draw -----------------------------------------------------
  const context = canvas.getContext('2d');
  if (!context) throw new Error('the webview provided no 2d canvas context');

  /*
   * White paper, black ink, from `--print-paper` / `--print-ink`.
   *
   * **Not `--color-*`**, deliberately: these are the two physical states of a
   * thermal dot, not entries in the interface palette, and FR-001's ceiling of
   * six structural colours is about the latter. `tokens.test.ts` enforces that
   * distinction by name.
   *
   * Read from the token file rather than written here, because
   * `scripts/check-tokens.mjs` is right that every value belongs in one place
   * — and naming them makes the constraint visible: a thermal dot has exactly
   * two states, so nothing on a receipt can be distinguished by colour. Every
   * distinction on a printed document is size, weight, or space.
   *
   * The fill is explicit rather than left to `threshold()`'s transparent-is-
   * white rule, so the PREVIEW shows paper instead of the page behind it.
   */
  const tokens = getComputedStyle(document.documentElement);
  context.fillStyle = tokens.getPropertyValue('--print-paper').trim() || 'white';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = tokens.getPropertyValue('--print-ink').trim() || 'black';
  // RTL, because the documents are Arabic. Numerals are isolated per-run by
  // `ltr()` rather than by switching direction, which would reorder the words
  // around them.
  context.direction = 'rtl';
  context.textBaseline = 'top';

  let y = MARGIN;
  for (const block of document_.blocks) {
    y = drawBlock(context, block, y, widthDots, contentWidth);
  }

  return canvas;
}

function fontFor(size: number, bold: boolean): string {
  /*
   * The application's own bundled faces, by their token names' families.
   * `--font-display` is Alexandria and `--font-body` is Readex Pro; both are
   * self-hosted (Principle X), so the printed document uses the same
   * typography as the screen and needs no network.
   *
   * A generic fallback is listed last rather than omitted: a receipt printed
   * before the webfonts load must still shape Arabic, and every system font on
   * Windows can.
   */
  return `${bold ? 700 : 400} ${size}px "Readex Pro", "Alexandria", sans-serif`;
}

function blockHeight(block: Block, contentWidth: number): number {
  switch (block.kind) {
    case 'gap':
      return block.dots;
    case 'image': {
      const scale = Math.min(1, contentWidth / block.widthDots);
      return Math.ceil(block.heightDots * scale) + LEADING;
    }
    case 'text':
    case 'row':
      return (block.size ?? SIZE.body) + LEADING;
  }
}

function drawBlock(
  context: CanvasRenderingContext2D,
  block: Block,
  y: number,
  widthDots: number,
  contentWidth: number,
): number {
  switch (block.kind) {
    case 'gap':
      return y + block.dots;

    case 'image': {
      const scale = Math.min(1, contentWidth / block.widthDots);
      const w = block.widthDots * scale;
      const h = block.heightDots * scale;
      context.drawImage(block.source, (widthDots - w) / 2, y, w, h);
      return y + Math.ceil(h) + LEADING;
    }

    case 'text': {
      const size = block.size ?? SIZE.body;
      context.font = fontFor(size, block.bold ?? false);
      const align = block.align ?? 'start';
      // `textAlign` is resolved against `direction`, so `start` is the RIGHT
      // edge here — which is what "start" means in an RTL document, and why
      // the logical name is used rather than `left`/`right`.
      context.textAlign = align === 'center' ? 'center' : align;
      const x =
        align === 'center'
          ? widthDots / 2
          : align === 'start'
            ? widthDots - MARGIN
            : MARGIN;
      context.fillText(block.text, x, y, contentWidth);
      return y + size + LEADING;
    }

    case 'row': {
      const size = block.size ?? SIZE.body;
      context.font = fontFor(size, block.bold ?? false);
      // Label at the inline-start (right in RTL), figure at the inline-end.
      context.textAlign = 'start';
      context.fillText(block.start, widthDots - MARGIN, y, contentWidth * 0.65);
      context.textAlign = 'end';
      context.fillText(block.end, MARGIN, y, contentWidth * 0.35);
      return y + size + LEADING;
    }
  }
}
