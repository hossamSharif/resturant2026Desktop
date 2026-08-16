import {
  enqueuePrintJob,
  getOrder,
  sendPrintJob,
} from '../ipc';
import type { JobKind, OrderDetail, PrintJob } from '../ipc';
import { customerReceipt } from './customerReceipt';
import { kitchenTicket } from './kitchenTicket';
import { packRaster } from './raster';
import { DEFAULT_DOT_WIDTH, renderDocument } from './render';
import type { ReceiptContext } from './customerReceipt';
import type { ReceiptDocument } from './render';
import { threshold } from './threshold';

/*
 * render → threshold → pack → enqueue → send.
 *
 * The one place the four pure modules are composed, so no screen has to know
 * the order they go in — and so that the order is stated once, here, where it
 * can be read against `contracts/commands.md`.
 *
 * ---------------------------------------------------------------------------
 * PRINTING HAPPENS AFTER `commit_order` HAS RETURNED (FR-075, Principle IX)
 * ---------------------------------------------------------------------------
 * Nothing in this module is reachable from the commit path. `TillScreen` calls
 * `commitOrder`, gets an order id back, and only then calls in here — so a
 * printer that is unreachable cannot affect a transaction that has already
 * closed. That is what makes SC-021 structural rather than careful.
 */

/** What the print path needs that the order itself does not carry. */
export interface PrintSettings {
  /** 576 for 80 mm, 384 for 58 mm (FR-068). */
  widthDots: number;
  restaurantName: string;
  logo?: ReceiptContext['logo'];
}

/**
 * Read the two settings the documents depend on.
 *
 * T200 — **the dot width drives the renderer and changes nothing else** about
 * the document (spec scenario 10). The layouts are expressed in blocks and in
 * dots derived from the width, so the same description produces a correct
 * receipt at either paper size; there is no 58 mm variant of either layout.
 */
export function printSettings(
  settings: Record<string, string | null>,
): PrintSettings {
  const configured = Number(settings.paper_dot_width ?? '');
  return {
    // A malformed setting falls back to 80 mm, the common roll. Falling back
    // to 58 on an 80 mm printer would print a narrow column down one side of
    // the paper, which reads as a broken receipt rather than a wrong setting.
    widthDots: Number.isFinite(configured) && configured > 0 ? configured : DEFAULT_DOT_WIDTH,
    restaurantName: settings.restaurant_name ?? '',
  };
}

/** A rendered document, ready both to preview and to send. */
export interface RenderedDocument {
  canvas: HTMLCanvasElement;
  raster: { bytes: Uint8Array; widthDots: number; heightDots: number };
}

/**
 * Render to a canvas and pack the raster from **that same canvas**.
 *
 * The canvas is returned alongside the bytes rather than discarded, because
 * `ReceiptPreview` displays this instance (SC-019). One render, two consumers,
 * no second drawing path.
 */
export function renderForPrint(
  document_: ReceiptDocument,
  widthDots: number,
): RenderedDocument {
  const canvas = renderDocument(document_, widthDots);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('the webview provided no 2d canvas context');

  const image = context.getImageData(0, 0, canvas.width, canvas.height);
  const bits = threshold(image.data, canvas.width, canvas.height);

  return {
    canvas,
    raster: {
      bytes: packRaster(bits, canvas.width, canvas.height),
      widthDots: canvas.width,
      heightDots: canvas.height,
    },
  };
}

/** Build the document for a kind. The only place the two layouts are chosen. */
export function documentFor(
  kind: Exclude<JobKind, 'shift_report'>,
  order: OrderDetail,
  settings: PrintSettings,
): ReceiptDocument {
  return kind === 'receipt'
    ? customerReceipt(order, {
        restaurantName: settings.restaurantName,
        logo: settings.logo,
      })
    : kitchenTicket(order);
}

/**
 * Enqueue and send one document for an order.
 *
 * Returns the job on success. **Rejects with the `PrinterUnreachable` the
 * transport produced**, unchanged — the caller branches on `kind` and shows
 * the retry banner, and rewrapping would turn an error the banner knows how to
 * offer a retry for into something it does not.
 *
 * The job row exists either way, because `enqueue` precedes `send`: a failed
 * send leaves a `failed` job, and a crash between the two leaves a `queued`
 * one. Both are recoverable; a send with no row would not be.
 */
export async function printForOrder(
  kind: Exclude<JobKind, 'shift_report'>,
  orderId: string,
  settings: PrintSettings,
  options: { kickDrawer?: boolean } = {},
): Promise<PrintJob> {
  const order = await getOrder(orderId);
  const job = await enqueuePrintJob(kind, orderId, null);
  const { raster } = renderForPrint(documentFor(kind, order, settings), settings.widthDots);
  return sendPrintJob(job.id, raster, options.kickDrawer ?? false);
}

/**
 * Both documents for a completed sale (FR-071, FR-074).
 *
 * **The drawer kick rides on the customer receipt and only for cash**
 * (FR-074). Not on the kitchen ticket — the drawer opening when the kitchen
 * copy prints would open it a second time on a bank sale, and the kick is a
 * physical act that should happen exactly once, as the cashier takes the
 * receipt.
 *
 * Neither failure stops the other being attempted: a kitchen printer that is
 * down must not cost the customer their receipt. Both results come back so the
 * caller can count what failed.
 */
export async function printSale(
  orderId: string,
  settings: PrintSettings,
  method: 'cash' | 'bank',
): Promise<PromiseSettledResult<PrintJob>[]> {
  return Promise.allSettled([
    printForOrder('receipt', orderId, settings, { kickDrawer: method === 'cash' }),
    printForOrder('kitchen', orderId, settings),
  ]);
}
