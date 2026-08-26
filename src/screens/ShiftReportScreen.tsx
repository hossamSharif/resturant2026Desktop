import { useEffect, useState } from 'react';

import { Action, ScreenTitle } from '../components/FormKit';
import {
  Answer,
  ReportColumn,
  ReportGroup,
  ReportLine,
  ReportZero,
} from '../components/ReportKit';
import { isPosError, listShifts, shiftReport } from '../lib/ipc';
import type { PrintSettings } from '../lib/receipt/print';
import { printShiftReport } from '../lib/receipt/shiftReport';
import type { ShiftReport, ShiftSummary } from '../lib/ipc';
import { Amount, Ltr } from '../components/Amount';
import type { DateRange } from '../components/DateRangeSelect';

/*
 * The shift report (FR-081, FR-082, FR-047, FR-086, FR-087).
 * design-plan-002.md §C.1.2 — Pass C, APPROVED 2026-08-16.
 *
 * ---------------------------------------------------------------------------
 * THE ANSWER IS `الفرق`, BECAUSE THAT IS THE QUESTION THIS SHEET ANSWERS
 * ---------------------------------------------------------------------------
 * §C.1.0's table: the owner reads this once a day to learn *does the cash in
 * the drawer match*. So the variance is the one figure at `--text-total`, and
 * expected, counted, float, and payouts are the working underneath it in the
 * order the arithmetic runs.
 *
 * `--color-alert` is applied when the drawer is **short only**. An over is not
 * an error — it is a miscount in the other direction — and it is never red
 * merely for being non-zero (§B.1.4, and the close screen already does this).
 *
 * ---------------------------------------------------------------------------
 * AN OPEN SHIFT HAS NO VARIANCE, AND SAYS SO
 * ---------------------------------------------------------------------------
 * `varianceMinor` is `null` until the drawer has been counted. Rendering a zero
 * there would read as *the till balances*, which is the one wrong thing this
 * screen could say. The answer becomes the expected figure and the sentence
 * says the shift is still open.
 *
 * ---------------------------------------------------------------------------
 * CASH AND BANK NEVER MERGE, AND NOTHING HERE COULD MERGE THEM
 * ---------------------------------------------------------------------------
 * FR-047, FR-088, SC-012. Bank is its own group, broken out per account, with
 * the disclaimer in the heading rather than in a footnote — a footnote is not
 * read under pressure, and the single most expensive misreading available in
 * this feature is treating a transfer as cash in the drawer. **No line in this
 * file renders `cash + bank`.**
 *
 * ---------------------------------------------------------------------------
 * T079, T081 — THE RESTYLE
 * ---------------------------------------------------------------------------
 * The report is now a card on the page ground and the working is a dense table
 * at the admin register, and none of that moved a figure: FR-005's three
 * distinct totals lines and the cash/bank separation are the same lines in the
 * same order, and `baseline-equality.spec.ts` holds all seventeen of this
 * screen's recorded figures to their pre-redesign values across all three
 * periods.
 *
 * The zero states are additions and never replacements. This screen is the one
 * where that matters most: on an all-voided shift `الطلبات الملغاة` is the only
 * group with content in it, and a zero state that collapsed the column would
 * hide the single thing the reader opened it to see.
 */

interface ShiftReportScreenProps {
  shiftId: string;
  userId: string;
  /** Absent means no `اطبع` action — the printer settings have not loaded. */
  printing?: PrintSettings | null;
  restaurantName?: string;
  /** Absent on the administrator's route, where the frame carries the exit. */
  onClose?: () => void;
}

export function ShiftReportScreen({
  shiftId,
  userId,
  printing = null,
  restaurantName = '',
  onClose,
}: ShiftReportScreenProps) {
  const [report, setReport] = useState<ShiftReport | null>(null);
  const [refusal, setRefusal] = useState<string | undefined>();
  const [notice, setNotice] = useState<string | undefined>();
  const [sending, setSending] = useState(false);

  useEffect(() => {
    void (async () => {
      setReport(null);
      setRefusal(undefined);
      try {
        setReport(await shiftReport(shiftId, userId));
      } catch (error) {
        /*
         * FR-090a's `Unauthorized` lands here. It is shown rather than
         * recomposed (FR-098) — and a cashier reaching this by any route at
         * all is a refusal, not an empty screen, because an empty screen reads
         * as a shift with no trading in it.
         */
        setRefusal(
          isPosError(error)
            ? error.message
            : 'تعذّر عرض تقرير الوردية. أعد المحاولة، وإذا تكرر الخطأ راجع المدير.',
        );
      }
    })();
  }, [shiftId, userId]);

  const print = async () => {
    if (!printing || !report) return;
    setSending(true);
    setNotice(undefined);
    try {
      await printShiftReport(shiftId, report, { ...printing, restaurantName });
      setNotice('أُرسل إلى الطابعة.');
    } catch (error) {
      // FR-076 — a printer failure changes nothing about the shift.
      setNotice(
        isPosError(error)
          ? error.message
          : 'تعذّر الوصول إلى الطابعة. الوردية مسجّلة ولم تتأثر.',
      );
    } finally {
      setSending(false);
    }
  };

  if (refusal) {
    return (
      <ReportColumn name="shift-report">
        <p className="font-body text-line" style={{ color: 'var(--color-alert)' }}>
          {refusal}
        </p>
        {onClose ? (
          <div style={{ marginBlockStart: 'var(--space-6)' }}>
            <Action name="close-shift-report" label="إلغاء" variant="quiet" onClick={onClose} />
          </div>
        ) : null}
      </ReportColumn>
    );
  }

  // Not loaded yet renders nothing rather than a placeholder: the column is the
  // only thing in the scroll area, so there is no track for one to reserve and
  // nothing below it to be pushed down when the figures land (FR-099).
  if (!report) return <ReportColumn name="shift-report">{null}</ReportColumn>;

  const counted = report.countedCashMinor;
  const variance = report.varianceMinor;
  const isOpen = variance === null;
  const short = variance !== null && variance < 0;

  return (
    <ReportColumn name="shift-report">
      <ScreenTitle title="تقرير الوردية">
        {printing ? (
          <Action
            name="print-shift-report"
            label="اطبع"
            variant="quiet"
            disabled={sending}
            onClick={() => void print()}
          />
        ) : null}
        {onClose ? (
          <Action name="close-shift-report" label="إلغاء" variant="quiet" onClick={onClose} />
        ) : null}
      </ScreenTitle>

      {/* The notice track is always rendered, so a print result appearing does
        * not move the report under the reader's eye (FR-099). */}
      <span
        className="font-body text-footer-label"
        data-figure="print-notice"
        style={{ minBlockSize: 'var(--space-6)', color: 'var(--color-ink-muted)' }}
      >
        {notice ?? ''}
      </span>

      <Answer
        name="variance"
        label={isOpen ? 'المتوقع في الدرج' : 'الفرق'}
        minor={isOpen ? report.expectedCashMinor : variance}
        alert={short}
        sentence={sentenceFor(report)}
      />

      {/*
        * The period-level zero state (T081, US6 scenario 2 and 3).
        *
        * Keyed on `netMinor === 0` rather than on a count, because that is the
        * condition `sentenceFor` below already distinguishes and two different
        * tests for "this shift is empty" is how the sentence and the block
        * drift apart. The hint splits on the void count for the same reason
        * daily sales does: on an all-voided shift the useful next action is to
        * read the void group, and on a genuinely quiet one there is nothing to
        * read.
        *
        * Every group below still renders. On an all-voided shift the void group
        * is the only one with content in it, and that is the honest shape of
        * that shift rather than a state to hide.
        */}
      {report.netMinor === 0 ? (
        <ReportZero
          tone="period"
          name="period"
          title="لا مبيعات في هذه الوردية"
          hint={
            report.voidCount > 0
              ? 'كل الطلبات أُلغيت — تفاصيلها في مجموعة الطلبات الملغاة أسفل الشاشة.'
              : 'النقد في الدرج هو رصيد البداية وما صُرف منه، لا أكثر.'
          }
        />
      ) : null}

      {/* --------------------------------------------------------------------
        * The drawer. Bank appears in none of these figures (FR-046).
        * ----------------------------------------------------------------- */}
      <ReportGroup heading="النقد في الدرج" name="cash">
        <ReportLine label="رصيد البداية" minor={report.openingFloatMinor} name="opening-float" />
        <ReportLine label="مبيعات نقدية" minor={report.cashSalesMinor} name="cash-sales" />
        <ReportLine label="صرف من الدرج" minor={-report.payoutsMinor} name="payouts" />
        <ReportLine label="المتوقع" minor={report.expectedCashMinor} name="expected" />
        {counted !== null ? (
          <ReportLine label="المعدود" minor={counted} name="counted" />
        ) : null}
      </ReportGroup>

      {/* --------------------------------------------------------------------
        * Bank, per account, with the disclaimer IN the heading (§B.1.4).
        * ----------------------------------------------------------------- */}
      <ReportGroup heading="تحويلات بنكية — لا تدخل في حساب الدرج" name="bank">
        {report.bankByAccount.length === 0 ? (
          <ReportZero
            name="bank"
            title="لا توجد تحويلات بنكية"
            hint="كل ما دخل في هذه الوردية كان نقدًا، وهو في الدرج أعلاه."
          />
        ) : (
          report.bankByAccount.map((account) => (
            <ReportLine
              key={account.accountId}
              label={account.displayName}
              minor={account.amountMinor}
              name={`bank-${account.accountId}`}
            />
          ))
        )}
      </ReportGroup>

      {/* --------------------------------------------------------------------
        * FR-087 — three lines, always. Never two of three.
        * ----------------------------------------------------------------- */}
      <ReportGroup heading="الحساب" name="totals">
        <ReportLine label="الإجمالي قبل الخصم" minor={report.grossMinor} name="gross" />
        <ReportLine label="الخصومات" minor={-report.discountTotalMinor} name="discounts" />
        <ReportLine label="الصافي" minor={report.netMinor} name="net" />
      </ReportGroup>

      <ReportGroup heading="الخصومات" name="discount-lines">
        {report.discounts.length === 0 ? (
          <ReportZero
            name="discounts"
            title="لم يُمنح أي خصم"
            hint="سعر كل طلب في هذه الوردية هو سعره في القائمة."
          />
        ) : (
          report.discounts.map((discount) => (
            <ReportLine
              key={discount.orderNumber}
              label={`طلب ${discount.orderNumber}`}
              // FR-052 — the authorizer, where one was needed. A discount at or
              // below the threshold needed nobody, and naming somebody beside
              // it would attribute an approval that never happened.
              note={discount.authorizedBy ? `بموافقة ${discount.authorizedBy}` : undefined}
              minor={discount.amountMinor}
              name={`discount-${discount.orderNumber}`}
            />
          ))
        )}
      </ReportGroup>

      {/* --------------------------------------------------------------------
        * FR-086 — the voids. On an all-voided shift this is the only group
        * with content in it, which is the honest shape of that shift.
        * ----------------------------------------------------------------- */}
      <ReportGroup heading="الطلبات الملغاة" name="voids">
        <ReportLine label="عدد الطلبات الملغاة" count={report.voidCount} name="void-count" />
        {report.voids.map((voided) => (
          <ReportLine
            key={voided.orderNumber}
            label={`طلب ${voided.orderNumber}`}
            note={`${voided.reason} — ${voided.voidedBy}`}
            name={`void-${voided.orderNumber}`}
          />
        ))}
      </ReportGroup>

      <ReportGroup heading="الوردية" name="who">
        <p className="font-body text-footer-label" style={{ color: 'var(--color-ink-muted)' }}>
          فُتحت {report.openedBy} —{' '}
          <Ltr>
            {report.openedAt.replace('T', ' ')}
          </Ltr>
          {report.closedAt ? (
            <>
              {' · '}أُقفلت {report.closedBy} —{' '}
              <Ltr>
                {report.closedAt.replace('T', ' ')}
              </Ltr>
            </>
          ) : null}
        </p>
      </ReportGroup>
    </ReportColumn>
  );
}

/*
 * The sentence under the answer — §C.1.2 rule 2, and where BOTH designed zero
 * states do their work (§C.1.4).
 *
 * The layout never collapses and the groups keep their headings and their
 * zeros; only this sentence changes. A report that shrank when the number was
 * zero would teach the reader that zero is a malfunction, and on the harder
 * case — a shift where everything was voided — a screen showing only zeros
 * would be actively wrong, because the void count is not one of them.
 */
function sentenceFor(report: ShiftReport): string {
  const variance = report.varianceMinor;

  if (report.netMinor === 0 && report.voidCount > 0) {
    return `لم تُسجَّل مبيعات في هذه الوردية. أُلغيت ${report.voidCount} طلبات — تفاصيلها في الأسفل.`;
  }
  if (report.netMinor === 0) {
    return 'لم تُسجَّل مبيعات في هذه الوردية.';
  }
  if (variance === null) {
    return 'الوردية ما زالت مفتوحة. لم يُعدّ النقد بعد.';
  }
  if (variance < 0) return 'النقد المعدود أقل من المتوقع. لا تشمل الأرقام الطلبات الملغاة.';
  if (variance > 0) return 'النقد المعدود أكثر من المتوقع. لا تشمل الأرقام الطلبات الملغاة.';
  return 'النقد المعدود يطابق المتوقع. لا تشمل الأرقام الطلبات الملغاة.';
}

/* ===========================================================================
 * The shift picker — administrator only (FR-085, FR-090a)
 * ======================================================================== */

/*
 * T079 — the picker row, brought to the reference's list row.
 *
 * The same shape `EntryList`'s `ENTRY` took at T074: a rounded card on the
 * raised plane with a hairline, at `var(--register-control-pad)` rather than a
 * fixed step, keeping the teal inline-start edge as the "this is live" mark.
 * Two components rather than one because a picker row is a button and an entry
 * is a row with buttons in it — but they are deliberately the same object to
 * look at, because they are the same object to a reader.
 */
const PICKER_ENTRY = {
  blockSize: 'var(--size-line-block)',
  paddingInline: 'var(--register-control-pad)',
  gap: 'var(--space-5)',
  backgroundColor: 'var(--color-surface-raised)',
  borderRadius: 'var(--radius-control)',
  borderWidth: 'var(--size-hairline)',
  borderStyle: 'solid',
  borderColor: 'var(--color-hairline)',
  borderInlineStartWidth: 'var(--size-cat-edge)',
  borderInlineStartColor: 'var(--color-accent)',
} as const;

/**
 * Which shift's report to read, as Pass A's entry stack (§A.1.1) — the same
 * `--size-line-block` entry the categories list uses, separated by a gap of
 * bare counter rather than by a rule.
 *
 * **A cashier never sees this**, and `list_shifts` refuses them regardless
 * (FR-090a): the picker's absence is the courtesy and the command is the
 * control. They reach their own shift's report from the shift interruption,
 * where there is nothing to pick.
 */
export function ShiftPicker({
  range,
  userId,
  onPickShift,
}: {
  range: DateRange;
  userId: string;
  onPickShift: (shiftId: string) => void;
}) {
  const [shifts, setShifts] = useState<ShiftSummary[] | null>(null);
  const [refusal, setRefusal] = useState<string | undefined>();

  useEffect(() => {
    void (async () => {
      setShifts(null);
      setRefusal(undefined);
      try {
        setShifts(await listShifts(range.from, range.to, userId));
      } catch (error) {
        setRefusal(
          isPosError(error)
            ? error.message
            : 'تعذّر عرض الورديات. أعد المحاولة، وإذا تكرر الخطأ راجع المدير.',
        );
      }
    })();
  }, [range.from, range.to, userId]);

  return (
    <div
      className="flex h-full w-full flex-col overflow-hidden"
      style={{ backgroundColor: 'var(--color-surface)' }}
      data-screen="shift-picker"
    >
      <ScreenTitle title="الورديات" />
      <div
        className="flex flex-col overflow-y-auto"
        style={{
          gap: 'var(--space-2)',
          padding: 'var(--space-5)',
          maxInlineSize: 'calc(var(--size-panel-inline) * 2)',
        }}
        data-region="shift-entries"
      >
        {refusal ? (
          <p className="font-body text-line" style={{ color: 'var(--color-alert)' }}>
            {refusal}
          </p>
        ) : shifts?.length === 0 ? (
          // A designed zero state (FR-091, T081). A period with no shifts is an
          // ordinary answer — the restaurant was shut.
          <ReportZero
            name="shifts"
            title={`لم تُفتح ورديات في ${range.label}`}
            hint="اختر فترة أخرى من أعلى الشاشة."
          />
        ) : (
          shifts?.map((shift) => (
            <button
              key={shift.id}
              type="button"
              data-shift={shift.id}
              onClick={() => onPickShift(shift.id)}
              className="flex shrink-0 items-center"
              style={PICKER_ENTRY}
            >
              <Ltr
                className="text-line-amount text-ink"
              >
                {shift.openedAt.replace('T', ' ')}
              </Ltr>
              <span className="font-body text-line text-ink">{shift.openedBy}</span>
              <span
                className="font-body text-footer-label ms-auto"
                style={{ color: 'var(--color-ink-muted)' }}
              >
                {shift.closedAt === null ? 'مفتوحة' : 'مقفلة'}
              </span>
              {/* The variance, where the shift has been counted. `null` is an
                * open shift and renders nothing rather than a zero, which would
                * read as a till that balances. */}
              {shift.varianceMinor === null ? (
                <span style={{ minInlineSize: 'var(--size-keypad-inline)' }} />
              ) : (
                <Amount
                  minor={shift.varianceMinor}
                  className="text-line-amount"
                  data-figure={`shift-variance-${shift.id}`}
                />
              )}
            </button>
          ))
        )}
      </div>
    </div>
  );
}
