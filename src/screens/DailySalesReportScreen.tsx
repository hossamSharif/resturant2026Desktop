import { useEffect, useState } from 'react';

import {
  Answer,
  ReportColumn,
  ReportGroup,
  ReportLine,
  ReportZero,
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
 *
 * ---------------------------------------------------------------------------
 * T079, T081 — WHAT FEATURE 003 CHANGED HERE, AND WHAT IT COULD NOT
 * ---------------------------------------------------------------------------
 * The surface moved to the reference's language and the structure did not. All
 * three of this screen's FR-005 guarantees are the same lines in the same
 * order: gross, discounts, and net are three distinct lines under `الحساب`,
 * and cash and each bank account are separate lines under `من أين جاء` with
 * nothing summing them.
 *
 * The zero state (T081) is an ADDITION, never a replacement. Every figure below
 * still renders its honest 0, because `baseline/report-figures.json` records
 * `gross`, `net`, `cash`, `discounts`, `average-ticket` and `order-count` for
 * the `empty` and `all-voided` periods and `baseline-equality.spec.ts` asserts
 * each one still appears (SC-009). A zero state that swapped the column out
 * would delete them. What changes is that the two places which previously held
 * a bare grey sentence now hold a designed block in the interface's voice.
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

      {/*
        * The period-level zero state (T081, US6 scenario 2 and 3).
        *
        * `orderCount === 0` covers BOTH cases the spec names: a period with no
        * sales, and a period in which every order was voided. They are the same
        * state here because `daily_sales_report` reads `v_active_orders` — a
        * voided order is already excluded by the view, which is why the count
        * is zero on an all-voided day and why no filtering happens in this
        * file. The hint differs, because the useful next action differs: on a
        * genuinely quiet period there is another period to try, and on an
        * all-voided one there is a shift report that says who voided what.
        */}
      {report.orderCount === 0 ? (
        <ReportZero
          tone="period"
          name="period"
          title="لا مبيعات في هذه الفترة"
          hint="جرّب فترة أخرى، أو راجع تقرير الوردية لتفاصيل الطلبات الملغاة."
        />
      ) : null}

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
          <ReportZero
            name="bank"
            title="لا توجد تحويلات بنكية"
            hint="كل ما دخل في هذه الفترة كان نقدًا."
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
