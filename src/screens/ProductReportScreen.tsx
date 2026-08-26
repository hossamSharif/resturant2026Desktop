import { useEffect, useState } from 'react';

import {
  Answer,
  ReportColumn,
  ReportGroup,
  ReportLine,
  ReportZero,
  TallyRow,
} from '../components/ReportKit';
import { isPosError, productReport } from '../lib/ipc';
import type { ProductReport } from '../lib/ipc';
import type { DateRange } from '../components/DateRangeSelect';
import { Ltr } from '../components/Amount';

/*
 * The product report (FR-084, FR-085).
 * design-plan-002.md §C.1.2, §C.1.3, §C.3 Change 2 — Pass C, APPROVED
 * 2026-08-16.
 *
 * ---------------------------------------------------------------------------
 * THE ANSWER IS A NAME AND A COUNT, NOT MONEY
 * ---------------------------------------------------------------------------
 * §C.1.0's table: this report answers *what sold*. So `الأكثر مبيعًا` is the
 * one figure at `--text-total`, and it is the item's name with its quantity —
 * **not** its revenue. `order_items.item_id` survives for exactly this grouping
 * and data-model.md is explicit that the quantities it produces are not money;
 * dressing them as an amount is how a product report starts reading as
 * revenue that has already been counted on the sales report.
 *
 * ---------------------------------------------------------------------------
 * THE HOURLY BREAKDOWN IS A TALLY, NOT A CHART (§C.1.3)
 * ---------------------------------------------------------------------------
 * This is the only thing in the feature that resembles a chart, and the brief's
 * dashboard ban is hardest here. The decision, stated in `TallyRow`: each hour
 * carries its own figures in numerals, and the ink bar beside them is a
 * comparison aid that never replaces the number. No axis, no gridlines, no
 * scale, no legend — all four are furniture made of hairlines, and §0 bans
 * hairlines outright.
 *
 * **An empty hour renders at zero length rather than being dropped**, which is
 * why the rows below are built from a filled 24-hour span rather than from the
 * command's result: `product_report` returns only hours that traded, and a
 * quiet hour is information the owner wants — *nobody came at four*.
 *
 * ---------------------------------------------------------------------------
 * T079, T081 — THE RESTYLE, AND THE ONE THING IT MUST NOT TOUCH
 * ---------------------------------------------------------------------------
 * The tally rows now take the report card's dense row rhythm and its hairline,
 * along with every other line in the feature. The BAR does not become a chart
 * on the way: no axis, no gridline, no scale, no legend, and the figure beside
 * it is still the data rather than the annotation.
 *
 * `product_report` reads `v_active_orders`, so voided orders are excluded by
 * the view before this screen ever sees them (US6 scenario 3). Nothing in this
 * file filters, and nothing in this file should start.
 */

interface ProductReportScreenProps {
  range: DateRange;
  userId: string;
}

export function ProductReportScreen({ range, userId }: ProductReportScreenProps) {
  const [report, setReport] = useState<ProductReport | null>(null);
  const [refusal, setRefusal] = useState<string | undefined>();

  useEffect(() => {
    void (async () => {
      setReport(null);
      setRefusal(undefined);
      try {
        setReport(await productReport(range.from, range.to, userId));
      } catch (error) {
        setRefusal(
          isPosError(error)
            ? error.message
            : 'تعذّر عرض تقرير الأصناف. أعد المحاولة، وإذا تكرر الخطأ راجع المدير.',
        );
      }
    })();
  }, [range.from, range.to, userId]);

  if (refusal) {
    return (
      <ReportColumn name="product-report">
        <p className="font-body text-line" style={{ color: 'var(--color-alert)' }}>
          {refusal}
        </p>
      </ReportColumn>
    );
  }

  if (!report) return <ReportColumn name="product-report">{null}</ReportColumn>;

  const best = report.products[0];
  const traded = report.hourly.filter((hour) => hour.orderCount > 0);
  const span = tradingSpan(report);
  // The busiest hour is the scale, and it is the ONLY thing the bars are
  // relative to. There is no axis to read it off, by design — the row's own
  // figure is the scale (§C.1.3).
  const busiest = Math.max(1, ...report.hourly.map((hour) => hour.revenueMinor));

  return (
    <ReportColumn name="product-report">
      <Answer
        name="best-seller"
        label="الأكثر مبيعًا"
        sentence={
          best
            ? `${range.label}. الكميات عدد، لا مبالغ. لا تشمل الأرقام الطلبات الملغاة.`
            : `لم تُسجَّل مبيعات في ${range.label}. جرّب فترة أخرى.`
        }
      >
        {best ? (
          <>
            {best.nameAtSale}{' '}
            {/* The count, LTR in Western digits (FR-095) and not an `<Amount>`
              * — it is a quantity, and the label above already says so. */}
            <Ltr>
              {best.qty}
            </Ltr>
          </>
        ) : (
          <Ltr>
            0
          </Ltr>
        )}
      </Answer>

      <ReportGroup heading="الأصناف" name="products">
        {report.products.length === 0 ? (
          <ReportZero
            name="products"
            title="لم يُبع أي صنف"
            hint="جرّب فترة أخرى، أو راجع تقرير الوردية لتفاصيل الطلبات الملغاة."
          />
        ) : (
          report.products.map((product) => (
            <ReportLine
              key={`${product.itemId} ${product.categoryNameAtSale}`}
              label={product.nameAtSale}
              note={product.categoryNameAtSale}
              // The quantity is the figure on this report. Its revenue is the
              // sales report's business, and repeating it here as the primary
              // number would invite adding two reports together.
              count={product.qty}
              name={`product-${product.itemId}`}
            />
          ))
        )}
      </ReportGroup>

      <ReportGroup heading="الساعات" name="hourly">
        {traded.length === 0 ? (
          <ReportZero
            name="hourly"
            title="لا طلبات في أي ساعة"
            hint="لم يُفتح البيع في هذه الفترة."
          />
        ) : (
          span.map((hour) => (
            <TallyRow
              key={hour.hour}
              hour={hour.hour}
              minor={hour.revenueMinor}
              orders={hour.orderCount}
              fraction={hour.revenueMinor / busiest}
            />
          ))
        )}
      </ReportGroup>
    </ReportColumn>
  );
}

/**
 * Every hour from the first that traded to the last, quiet ones included.
 *
 * `product_report` returns only hours with orders in them, and rendering that
 * directly would make the day look continuous when it was not (§C.1.3). The
 * span is bounded by the first and last trading hour rather than running 00–23,
 * because twenty-four rows on a restaurant that opens at noon is mostly a list
 * of hours it was shut.
 */
function tradingSpan(report: ProductReport) {
  const traded = report.hourly.filter((hour) => hour.orderCount > 0);
  if (traded.length === 0) return [];

  const first = Math.min(...traded.map((hour) => hour.hour));
  const last = Math.max(...traded.map((hour) => hour.hour));

  return Array.from({ length: last - first + 1 }, (_, index) => {
    const hour = first + index;
    return (
      report.hourly.find((entry) => entry.hour === hour) ?? {
        hour,
        orderCount: 0,
        revenueMinor: 0,
      }
    );
  });
}
