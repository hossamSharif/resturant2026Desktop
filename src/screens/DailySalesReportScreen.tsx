import { useEffect, useState } from 'react';

import {
  Answer,
  ReportColumn,
  ReportGroup,
  ReportLine,
} from '../components/ReportKit';
import { dailySalesReport, isPosError } from '../lib/ipc';
import type { DailySalesReport } from '../lib/ipc';
import type { DateRange } from '../components/DateRangeSelect';

/*
 * The daily sales report (FR-083, FR-085, FR-087, FR-088).
 * design-plan-002.md §C.1.2 — Pass C, APPROVED 2026-08-16.
 *
 * ---------------------------------------------------------------------------
 * ONE ANSWER: `الصافي` — how much came in
 * ---------------------------------------------------------------------------
 * §C.1.0's table, and §C.3 Change 1 in particular: the first version of this
 * screen opened with gross, discounts, and net as three figures across the top,
 * which is a KPI strip however it is styled. They moved **down** into the first
 * group of the working column, where they are the three lines FR-087 requires
 * — sitting together in the order the arithmetic runs rather than side by side
 * as peers. The requirement is satisfied better by the move, not merely
 * differently.
 *
 * ---------------------------------------------------------------------------
 * `من أين جاء` HAS NO LINE THAT SUMS IT
 * ---------------------------------------------------------------------------
 * FR-088 and §C.1.2 rule 6. Cash and each bank account are separate lines under
 * one heading, and there is deliberately no total beneath them. A reader who
 * wants the combined figure adds two numbers — the correct amount of friction
 * for a figure whose misreading FR-046 exists to prevent. The net is already on
 * the screen, one group up, for anyone who wants the answer rather than the
 * split.
 */

interface DailySalesReportScreenProps {
  range: DateRange;
  userId: string;
}

export function DailySalesReportScreen({ range, userId }: DailySalesReportScreenProps) {
  const [report, setReport] = useState<DailySalesReport | null>(null);
  const [refusal, setRefusal] = useState<string | undefined>();

  useEffect(() => {
    void (async () => {
      setReport(null);
      setRefusal(undefined);
      try {
        setReport(await dailySalesReport(range.from, range.to, userId));
      } catch (error) {
        // FR-090a — a cashier reaching this by any route gets the refusal
        // itself, not an empty report that would read as a day with no trade.
        setRefusal(
          isPosError(error)
            ? error.message
            : 'تعذّر عرض تقرير المبيعات. أعد المحاولة، وإذا تكرر الخطأ راجع المدير.',
        );
      }
    })();
  }, [range.from, range.to, userId]);

  if (refusal) {
    return (
      <ReportColumn name="daily-sales-report">
        <p className="font-body text-line" style={{ color: 'var(--color-alert)' }}>
          {refusal}
        </p>
      </ReportColumn>
    );
  }

  if (!report) return <ReportColumn name="daily-sales-report">{null}</ReportColumn>;

  return (
    <ReportColumn name="daily-sales-report">
      <Answer
        name="net"
        label="الصافي"
        minor={report.netMinor}
        sentence={
          /*
           * §C.1.4's first zero state. The layout is unchanged and every figure
           * reads a real 0 — only this sentence changes, because a report that
           * collapsed when the number was zero would teach the reader that zero
           * is a malfunction. It is a Sunday.
           */
          report.orderCount === 0
            ? `لم تُسجَّل مبيعات في ${range.label}. جرّب فترة أخرى.`
            : `دخل ${range.label}، بعد الخصومات. لا تشمل الأرقام الطلبات الملغاة.`
        }
      />

      {/* FR-087 — three lines, always, in the order the arithmetic runs. */}
      <ReportGroup heading="الحساب" name="totals">
        <ReportLine label="الإجمالي قبل الخصم" minor={report.grossMinor} name="gross" />
        <ReportLine label="الخصومات" minor={-report.discountTotalMinor} name="discounts" />
        <ReportLine label="الصافي" minor={report.netMinor} name="net" />
      </ReportGroup>

      {/* FR-088 — cash and each account, separately identifiable. No summing
        * line here, by design. */}
      <ReportGroup heading="من أين جاء" name="sources">
        <ReportLine label="نقدًا" minor={report.cashMinor} name="cash" />
        {report.bankByAccount.length === 0 ? (
          <p className="font-body text-line" style={{ color: 'var(--color-ink-muted)' }}>
            لا توجد تحويلات بنكية في هذه الفترة.
          </p>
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

      <ReportGroup heading="الطلبات" name="orders">
        {/* A count, not money — so it is not an `<Amount>`, and it still runs
          * LTR in Western digits (FR-095). */}
        <ReportLine label="عدد الطلبات" count={report.orderCount} name="order-count" />
        <ReportLine
          label="متوسط الطلب"
          minor={report.averageTicketMinor}
          name="average-ticket"
        />
      </ReportGroup>
    </ReportColumn>
  );
}
