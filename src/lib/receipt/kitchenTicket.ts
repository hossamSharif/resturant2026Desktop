import { SIZE, ltr } from './render';
import type { Block, ReceiptDocument } from './render';
import type { OrderDetail } from '../ipc';

/*
 * The kitchen ticket (FR-073).
 *
 * ---------------------------------------------------------------------------
 * NO PRICES. NOT ONE.
 * ---------------------------------------------------------------------------
 * FR-073 is explicit, and the reason is worth stating because it is the sort
 * of omission a later reader "fixes": the kitchen cooks food, and a figure on
 * this ticket is a number nobody in the kitchen acts on competing for space
 * with the item names they do act on. There is no `formatSDG` import in this
 * file, so a price cannot be added here without the change being obvious.
 *
 * ---------------------------------------------------------------------------
 * THE ORDER NUMBER IS THE DOCUMENT
 * ---------------------------------------------------------------------------
 * It is `SIZE.huge` — roughly 12 mm tall at 203 dpi — because the ticket is
 * read from across a hot kitchen, off a rail, at a glance, to match food to a
 * waiting customer. Everything else on the ticket is subordinate to it, and
 * the brief's *legible at arm's length* bar is at its most literal here.
 *
 * Same renderer, same threshold, same transport as the customer receipt
 * (FR-067). Only the description differs.
 */

export function kitchenTicket(order: OrderDetail): ReceiptDocument {
  const blocks: Block[] = [
    // The number first, before anything else can push it down the paper.
    {
      kind: 'text',
      text: ltr(String(order.orderNumber)),
      size: SIZE.huge,
      bold: true,
      align: 'center',
    },
    { kind: 'gap', dots: 12 },
    { kind: 'text', text: ltr(order.createdAt.slice(11)), size: SIZE.small, align: 'center' },
    { kind: 'gap', dots: 24 },
  ];

  /*
   * A voided order that has already reached the kitchen has to be recallable,
   * and a reprint is the only way to do it — so the ticket carries the state
   * rather than being silently identical to the live one.
   */
  if (order.isVoided) {
    blocks.push(
      { kind: 'text', text: 'ملغي — لا تُحضَّر', size: SIZE.large, bold: true, align: 'center' },
      { kind: 'gap', dots: 24 },
    );
  }

  for (const line of order.lines) {
    /*
     * Quantity and name, at `large`, and **nothing else on the line**.
     *
     * The quantity leads because it is what changes the cook's action; the
     * category is not printed because the kitchen knows what a grill is, and
     * it would take space from the name.
     */
    blocks.push({
      kind: 'text',
      text: `${ltr(String(line.qty))} × ${line.nameAtSale}`,
      size: SIZE.large,
      bold: true,
    });
  }

  // Blank paper past the last line so the tear-off does not cut an item.
  blocks.push({ kind: 'gap', dots: 48 });

  return { blocks };
}
