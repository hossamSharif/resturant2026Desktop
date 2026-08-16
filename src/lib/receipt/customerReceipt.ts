import { formatSDG } from '../money';
import { SIZE, ltr } from './render';
import type { Block, ReceiptDocument } from './render';
import type { OrderDetail } from '../ipc';

/*
 * The customer receipt (FR-072).
 *
 * Everything on it comes from `OrderDetail`, which is built entirely from the
 * snapshot columns and **never joined to `items`** (Principle IV). That is what
 * makes a reprint a year later byte-identical to the original (SC-022) — and
 * it is why `print_jobs` stores a reference rather than a bitmap.
 *
 * ---------------------------------------------------------------------------
 * MONEY GOES THROUGH formatSDG, ON PAPER AS ON SCREEN
 * ---------------------------------------------------------------------------
 * `<Amount>` is a React component and there is no DOM here, but the rule
 * underneath it is the one that matters: `formatSDG` is the only thing that
 * turns an integer into a money string (Principle II). A receipt that
 * formatted its own amounts would be the one place in the product where the
 * grouping or the marker could differ from the till — on the artifact the
 * customer takes away.
 *
 * Every amount is wrapped in `ltr()` so digits read left-to-right inside the
 * RTL document (FR-095), which is the print-side equivalent of `<Amount>`'s
 * `<bdi dir="ltr">`.
 */

export interface ReceiptContext {
  restaurantName: string;
  /** Already decoded and ready to draw. `undefined` when none is set. */
  logo?: CanvasImageSource & { width: number; height: number };
}

const money = (minor: number) => ltr(formatSDG(minor));

export function customerReceipt(
  order: OrderDetail,
  context: ReceiptContext,
): ReceiptDocument {
  const blocks: Block[] = [];

  /* --- who, and which order ------------------------------------------- */

  if (context.logo) {
    blocks.push({
      kind: 'image',
      source: context.logo,
      widthDots: context.logo.width,
      heightDots: context.logo.height,
    });
  }

  blocks.push(
    { kind: 'text', text: context.restaurantName, size: SIZE.large, bold: true, align: 'center' },
    { kind: 'gap', dots: 12 },
    // The number the customer will quote if they come back about this order.
    {
      kind: 'text',
      text: `طلب رقم ${ltr(String(order.orderNumber))}`,
      size: SIZE.large,
      bold: true,
      align: 'center',
    },
    { kind: 'text', text: ltr(order.createdAt.replace('T', '  ')), size: SIZE.small, align: 'center' },
    { kind: 'gap', dots: 20 },
  );

  /*
   * A voided order's receipt says so, at the top, in the largest type on the
   * document.
   *
   * FR-063 shows a void rather than hiding it, and a reprint of a voided
   * order that looked exactly like a live one would be a receipt that
   * misrepresents its own status — which is worse than not printing at all.
   */
  if (order.isVoided) {
    blocks.push(
      { kind: 'text', text: 'ملغي', size: SIZE.large, bold: true, align: 'center' },
      { kind: 'gap', dots: 20 },
    );
  }

  /* --- the lines -------------------------------------------------------- */

  for (const line of order.lines) {
    blocks.push({
      kind: 'row',
      // Quantity beside the name rather than in its own column: at 58 mm a
      // third column leaves the name nowhere to go.
      start: `${ltr(String(line.qty))} × ${line.nameAtSale}`,
      end: money(line.lineTotalMinor),
    });
  }

  blocks.push({ kind: 'gap', dots: 16 });

  /* --- the arithmetic, as three lines when there is a discount ---------- */

  blocks.push({ kind: 'row', start: 'المجموع', end: money(order.subtotalMinor) });

  if (order.discountAmountMinor > 0) {
    // The discount says HOW it was expressed, not only what it came to —
    // which is why `orders` keeps `discount_value` beside
    // `discount_amount_minor`. "10%" is what the customer was told.
    const how =
      order.discountType === 'percent' && order.discountValue !== null
        ? `خصم ${ltr(`${order.discountValue}%`)}`
        : 'خصم';
    blocks.push({ kind: 'row', start: how, end: money(-order.discountAmountMinor) });
  }

  blocks.push(
    { kind: 'gap', dots: 8 },
    { kind: 'row', start: 'الإجمالي', end: money(order.totalMinor), size: SIZE.large, bold: true },
    { kind: 'gap', dots: 16 },
  );

  /* --- how it was settled ----------------------------------------------- */

  if (order.method === 'cash') {
    const received = order.receivedMinor ?? order.totalMinor;
    blocks.push(
      { kind: 'row', start: 'نقدًا', end: money(received) },
      // Change due is DERIVED here as it is everywhere else — it is never a
      // stored column, because a third number can disagree with the other two.
      { kind: 'row', start: 'الباقي', end: money(received - order.totalMinor) },
    );
  } else {
    blocks.push({
      kind: 'row',
      start: 'تحويل بنكي',
      end: order.bankAccountName ?? '',
    });
    if (order.referenceNo) {
      blocks.push({ kind: 'row', start: 'رقم الحوالة', end: ltr(order.referenceNo) });
    }
  }

  blocks.push(
    { kind: 'gap', dots: 24 },
    { kind: 'text', text: 'شكرًا لزيارتكم', size: SIZE.small, align: 'center' },
    // Blank paper past the last line so the tear-off does not cut the text.
    { kind: 'gap', dots: 48 },
  );

  return { blocks };
}
