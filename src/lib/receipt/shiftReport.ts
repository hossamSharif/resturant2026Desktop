import { enqueuePrintJob, sendPrintJob } from '../ipc';
import { formatSDG } from '../money';
import { SIZE, ltr } from './render';
import { renderForPrint } from './print';
import type { Block, ReceiptDocument } from './render';
import type { PrintSettings } from './print';
import type { PrintJob, ShiftReport } from '../ipc';

/*
 * The printed shift report (FR-082).
 *
 * ---------------------------------------------------------------------------
 * THE SAME RENDERER AND THE SAME TRANSPORT AS A RECEIPT
 * ---------------------------------------------------------------------------
 * FR-082 says *through the same renderer*, and this file takes that literally:
 * it produces a `ReceiptDocument` of the same five block kinds, hands it to
 * `renderForPrint`, and sends it with `send_print_job`. There is no second
 * rendering path, no second transport, and no shift-report-shaped exception
 * anywhere below the document description.
 *
 * That is also why `print_jobs.kind` has a `shift_report` value and a
 * `shift_id` column with a CHECK tying the two together: a shift report is a
 * queued document like any other, and it survives a restart the same way.
 *
 * ---------------------------------------------------------------------------
 * THE ON-SCREEN AND PRINTED FORMS ARE ONE DOCUMENT AT TWO RESOLUTIONS
 * ---------------------------------------------------------------------------
 * §C.1.1 chose the on-screen layout from this constraint rather than
 * discovering it afterwards: a single labelled column at the panel measure *is*
 * a receipt, and it survives the reduction to 576 dots and one bit with nothing
 * lost — because nothing in it was carrying meaning in a colour or a fill.
 *
 * The one thing the screen has that the paper does not is the variance's
 * `--color-alert`. On paper it becomes the word `ناقص` beside the figure, and
 * the screen carries that sentence too, so the colour is secondary in both.
 *
 * ---------------------------------------------------------------------------
 * MONEY GOES THROUGH formatSDG, ON PAPER AS ON SCREEN
 * ---------------------------------------------------------------------------
 * `<Amount>` is a React component and there is no DOM here, but the rule under
 * it is the one that binds: `formatSDG` is the only thing that turns an integer
 * into a money string (Principle II). Every amount is wrapped in `ltr()` so
 * digits read left-to-right inside the RTL document (FR-095).
 */

const money = (minor: number) => ltr(formatSDG(minor));

/**
 * The document. Pure — it takes a report and returns blocks, so the layout can
 * be read against §C.1.2 without a canvas or a printer anywhere near it.
 *
 * The groups are in the same order as the screen, for the reason §C.1.1 gives:
 * they are one document, and a reader holding the paper beside the screen
 * should be able to follow the same column down both.
 */
export function shiftReportDocument(
  report: ShiftReport,
  restaurantName: string,
): ReceiptDocument {
  const blocks: Block[] = [
    { kind: 'text', text: restaurantName, size: SIZE.large, bold: true, align: 'center' },
    { kind: 'gap', dots: 12 },
    { kind: 'text', text: 'تقرير الوردية', size: SIZE.large, bold: true, align: 'center' },
    {
      kind: 'text',
      text: ltr(report.openedAt.replace('T', '  ')),
      size: SIZE.small,
      align: 'center',
    },
    { kind: 'gap', dots: 20 },
  ];

  /* --- the drawer. No bank figure appears in any of these (FR-046). ------- */

  blocks.push(
    { kind: 'text', text: 'النقد في الدرج', bold: true },
    { kind: 'row', start: 'رصيد البداية', end: money(report.openingFloatMinor) },
    { kind: 'row', start: 'مبيعات نقدية', end: money(report.cashSalesMinor) },
    { kind: 'row', start: 'صرف من الدرج', end: money(-report.payoutsMinor) },
    { kind: 'row', start: 'المتوقع', end: money(report.expectedCashMinor) },
  );

  if (report.countedCashMinor !== null) {
    blocks.push({ kind: 'row', start: 'المعدود', end: money(report.countedCashMinor) });
  }

  blocks.push({ kind: 'gap', dots: 12 });

  if (report.varianceMinor === null) {
    // An uncounted drawer has no variance, and printing a zero would put *the
    // till balances* on a sheet somebody is about to sign.
    blocks.push({ kind: 'text', text: 'الوردية ما زالت مفتوحة — لم يُعدّ النقد بعد.' });
  } else {
    blocks.push({
      kind: 'row',
      start: 'الفرق',
      end: money(report.varianceMinor),
      size: SIZE.large,
      bold: true,
    });
    // The word the colour carries on screen. `ناقص` for a short drawer only —
    // an over is a miscount in the other direction, not an error.
    blocks.push({
      kind: 'text',
      text:
        report.varianceMinor < 0
          ? 'ناقص — النقد المعدود أقل من المتوقع.'
          : report.varianceMinor > 0
            ? 'زائد — النقد المعدود أكثر من المتوقع.'
            : 'النقد المعدود يطابق المتوقع.',
      size: SIZE.small,
    });
  }

  /* --- bank, per account, never summed into the drawer (FR-047) ---------- */

  blocks.push(
    { kind: 'gap', dots: 20 },
    { kind: 'text', text: 'تحويلات بنكية — لا تدخل في حساب الدرج', bold: true },
  );

  if (report.bankByAccount.length === 0) {
    blocks.push({ kind: 'text', text: 'لا توجد تحويلات بنكية.', size: SIZE.small });
  } else {
    for (const account of report.bankByAccount) {
      blocks.push({
        kind: 'row',
        start: account.displayName,
        end: money(account.amountMinor),
      });
    }
  }

  /* --- FR-087: three lines, always --------------------------------------- */

  blocks.push(
    { kind: 'gap', dots: 20 },
    { kind: 'text', text: 'الحساب', bold: true },
    { kind: 'row', start: 'الإجمالي قبل الخصم', end: money(report.grossMinor) },
    { kind: 'row', start: 'الخصومات', end: money(-report.discountTotalMinor) },
    { kind: 'row', start: 'الصافي', end: money(report.netMinor) },
  );

  if (report.discounts.length > 0) {
    blocks.push({ kind: 'gap', dots: 16 }, { kind: 'text', text: 'الخصومات', bold: true });
    for (const discount of report.discounts) {
      blocks.push({
        kind: 'row',
        // FR-052 — the authorizer where one was needed, and nothing where none
        // was: naming somebody beside a below-threshold discount would
        // attribute an approval that never happened.
        start: `طلب ${ltr(String(discount.orderNumber))}${
          discount.authorizedBy ? ` — بموافقة ${discount.authorizedBy}` : ''
        }`,
        end: money(discount.amountMinor),
        size: SIZE.small,
      });
    }
  }

  /* --- FR-086: the voids, counted even though they contribute nothing ---- */

  blocks.push(
    { kind: 'gap', dots: 20 },
    { kind: 'text', text: 'الطلبات الملغاة', bold: true },
    {
      kind: 'row',
      start: 'عدد الطلبات الملغاة',
      end: ltr(String(report.voidCount)),
    },
  );

  for (const voided of report.voids) {
    blocks.push({
      kind: 'row',
      start: `طلب ${ltr(String(voided.orderNumber))}`,
      end: `${voided.reason} — ${voided.voidedBy}`,
      size: SIZE.small,
    });
  }

  /* --- who --------------------------------------------------------------- */

  blocks.push(
    { kind: 'gap', dots: 20 },
    { kind: 'row', start: 'فُتحت', end: report.openedBy, size: SIZE.small },
  );
  if (report.closedBy) {
    blocks.push({ kind: 'row', start: 'أُقفلت', end: report.closedBy, size: SIZE.small });
  }

  // Blank paper past the last line so the tear-off does not cut the text.
  blocks.push({ kind: 'gap', dots: 48 });

  return { blocks };
}

/**
 * Enqueue and send the shift report.
 *
 * `enqueue` precedes `send`, as it does for a receipt: the job row exists
 * either way, so a failed send leaves a `failed` job and a crash between the
 * two leaves a `queued` one. Both are recoverable; a send with no row is not.
 *
 * **No drawer kick.** FR-074 puts the kick on a cash sale, at the moment cash
 * changes hands. A report is read, not paid for.
 *
 * Rejects with the transport's `PrinterUnreachable` unchanged — the caller
 * shows it, and the shift is untouched either way (FR-076).
 */
export async function printShiftReport(
  shiftId: string,
  report: ShiftReport,
  settings: PrintSettings,
): Promise<PrintJob> {
  const job = await enqueuePrintJob('shift_report', null, shiftId);
  const { raster } = renderForPrint(
    shiftReportDocument(report, settings.restaurantName),
    settings.widthDots,
  );
  return sendPrintJob(job.id, raster, false);
}
