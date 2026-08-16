import { useEffect, useRef } from 'react';
import type { CSSProperties } from 'react';

/*
 * The receipt preview (FR-067, FR-078, FR-079, SC-019).
 *
 * ---------------------------------------------------------------------------
 * THE SAME CANVAS INSTANCE, SCALED, BEFORE THRESHOLDING
 * ---------------------------------------------------------------------------
 * This does not re-render the document. It takes the canvas `renderDocument`
 * produced and puts **that element** on screen, scaled by CSS.
 *
 * SC-019 — *the preview matches what prints* — is therefore structural rather
 * than something the two paths have to be kept agreeing on. There is no
 * second drawing path to drift, because there is no second drawing path.
 *
 * It shows the canvas **before** the one-bit threshold is applied for
 * transmission, which is deliberate: thresholding is a property of the
 * printer, and previewing the thresholded bitmap would show anti-aliasing
 * artifacts the operator can do nothing about while hiding nothing they can.
 *
 * ---------------------------------------------------------------------------
 * PREVIEW IS NEVER A STEP IN THE PAYMENT FLOW (FR-079)
 * ---------------------------------------------------------------------------
 * It is reachable from order history and from nowhere else. A cashier settling
 * a sale never sees it, because a confirmation step between "take the money"
 * and "print" is exactly the friction SC-013's thirty seconds cannot afford —
 * and because nothing about the document is a decision.
 */

const FRAME: CSSProperties = {
  backgroundColor: 'var(--color-surface-raised)',
  padding: 'var(--space-4)',
};

interface ReceiptPreviewProps {
  /** The canvas from `renderDocument`. `null` while it is being produced. */
  canvas: HTMLCanvasElement | null;
  /** Test hook, and what a screenshot critique names. */
  name: string;
}

export function ReceiptPreview({ canvas, name }: ReceiptPreviewProps) {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = host.current;
    if (!container) return;

    container.replaceChildren();
    if (!canvas) return;

    /*
     * Scale by CSS, never by redrawing at a different size.
     *
     * `inlineSize: 100%` with `blockSize: auto` keeps the aspect ratio and
     * leaves the canvas's own `width`/`height` attributes — the dot
     * dimensions — untouched. Redrawing smaller would produce a second
     * rendering, at a different size, and SC-019 would become a claim about
     * two things being similar rather than about one thing being itself.
     */
    canvas.style.inlineSize = '100%';
    canvas.style.blockSize = 'auto';
    canvas.style.display = 'block';
    container.append(canvas);

    // Detach on unmount so the same canvas can be handed to the print path.
    return () => {
      container.replaceChildren();
    };
  }, [canvas]);

  return (
    <div
      ref={host}
      data-region="receipt-preview"
      data-preview={name}
      // A fixed measure: the document is 576 or 384 dots wide and the preview
      // must not restate that as a layout question. The order panel's measure
      // is the nearest thing to "a receipt's width" the token surface has.
      style={{ ...FRAME, inlineSize: 'var(--size-panel-inline)' }}
    />
  );
}
