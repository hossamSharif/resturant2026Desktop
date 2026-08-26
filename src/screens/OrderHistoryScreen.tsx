import { useCallback, useEffect, useState } from 'react';
import type { CSSProperties } from 'react';

import { Amount, Ltr } from '../components/Amount';
import { Action, ScreenTitle } from '../components/FormKit';
import { ReportZero } from '../components/ReportKit';
import { ReceiptPreview } from '../components/ReceiptPreview';
import { VoidPrompt } from '../components/VoidPrompt';
import { getOrder, isPosError, listShiftOrders } from '../lib/ipc';
import type { OrderSummary } from '../lib/ipc';
import { documentFor, printForOrder, renderForPrint } from '../lib/receipt/print';
import type { PrintSettings } from '../lib/receipt/print';

/*
 * The current shift's orders (FR-063).
 * design-plan-002.md §C.1.5 — Pass C, APPROVED 2026-08-16.
 *
 * ---------------------------------------------------------------------------
 * A LIST, NOT A REPORT — SO IT REUSES PASS A RATHER THAN INVENTING ANYTHING
 * ---------------------------------------------------------------------------
 * §C.1.5 is explicit: this gets no answer figure and no new pattern. It is
 * Pass A's entry stack (§A.1.1) instantiated a fifth time — `--size-line-block`
 * entries on the counter, separated by a `--space-2` gap of bare counter, no
 * border and no rule anywhere.
 *
 * ---------------------------------------------------------------------------
 * A VOIDED ORDER IS SHOWN AS VOIDED, NEVER HIDDEN (FR-063)
 * ---------------------------------------------------------------------------
 * This is the one report-ish surface that reads `orders` rather than
 * `v_active_orders`, and that is the reason. `list_shift_orders` returns
 * voided orders with `isVoided: true`, and **this screen must not filter
 * them** — doing so would undo the whole point of the exception.
 *
 * The treatment is Pass A's deactivated entry, unchanged: it drops to the
 * counter tone, and it carries the word `ملغي` in the same fixed slot `موقوف`
 * occupies elsewhere. One state, one treatment, two meanings — correct,
 * because both mean *this is still here and it no longer counts*.
 *
 * Three things it deliberately is not:
 *   - **not struck through.** A strikethrough is a rule drawn through text,
 *     and §0 bans rules including the ones drawn over content.
 *   - **not hidden behind a filter.** There is no "show voided" toggle.
 *   - **not stripped of its amount.** FR-063 wants the order shown as voided,
 *     not erased.
 *
 * ---------------------------------------------------------------------------
 * T080 — THE RESTYLE, AND THE ONE PHRASE IN IT THAT NEEDED READING TWICE
 * ---------------------------------------------------------------------------
 * The task reads: *restyle to the admin register, keeping voided rows excluded
 * by filtering and the void treatment on `--color-alert`.*
 *
 * Read naively, the first clause says to filter voided orders OUT OF THIS
 * SCREEN, and that reading is wrong. It would break FR-063 — history shows
 * voided orders MARKED, never hidden — which is the requirement this file was
 * written to satisfy, and it would fail `us5-order-history-void.spec.ts`, which
 * asserts a voided entry is present, carries `data-voided="true"`, and reads
 * `ملغي`. Feature 003 is a restyle (FR-027) and SC-018 holds feature 002's
 * criteria; a story about how reports LOOK does not get to delete a row.
 *
 * The clause is about the REPORTS, which is where US6 scenario 3 puts it: the
 * three reports exclude voided orders by reading `v_active_orders`, and that
 * exclusion stays a filter rather than becoming a subtraction. This screen is
 * the documented exception that reads `orders` directly, and it keeps reading
 * it.
 *
 * The second clause is a real change and it is made: the void mark moves from
 * `--color-ink-muted` to `--color-alert`. Under feature 001's palette the muted
 * ink was the only thing available that was not a rule; the reference's palette
 * has an alert colour, and a cancelled sale is the one thing on this screen a
 * reader is scanning FOR. The word `ملغي` still does the work — the colour
 * helps the scan, it is not what carries the meaning (FR-020), and the entry's
 * material change to the counter tone is unchanged.
 */

const ENTRY: CSSProperties = {
  blockSize: 'var(--size-line-block)',
  // The admin register's rhythm, from the wrapper rather than from a branch.
  paddingInline: 'var(--register-control-pad)',
  gap: 'var(--space-5)',
  borderRadius: 'var(--radius-control)',
  borderWidth: 'var(--size-hairline)',
  borderStyle: 'solid',
  borderColor: 'var(--color-hairline)',
  borderInlineStartWidth: 'var(--size-cat-edge)',
};

/**
 * The fixed `ملغي` slot, present in every entry so voiding one moves nothing.
 *
 * T080 — `--color-alert`. The slot is rendered in every entry whether or not it
 * has a word in it, so the colour costs an unvoided row nothing.
 */
const STATUS_SLOT: CSSProperties = {
  inlineSize: 'var(--size-keypad-inline)',
  color: 'var(--color-alert)',
};

interface OrderHistoryScreenProps {
  shiftId: string;
  userId: string;
  onClose: () => void;
  /** T199 — needed to re-render a stored order. Absent means no reprint. */
  printing?: PrintSettings | null;
}

export function OrderHistoryScreen({
  shiftId,
  userId,
  onClose,
  printing = null,
}: OrderHistoryScreenProps) {
  const [orders, setOrders] = useState<OrderSummary[] | null>(null);
  const [voiding, setVoiding] = useState<OrderSummary | null>(null);
  const [previewing, setPreviewing] = useState<OrderSummary | null>(null);

  const load = useCallback(() => {
    void (async () => setOrders(await listShiftOrders(shiftId)))();
  }, [shiftId]);

  useEffect(load, [load]);

  if (previewing && printing) {
    return (
      <ReprintSlab
        order={previewing}
        printing={printing}
        onClose={() => setPreviewing(null)}
      />
    );
  }

  if (voiding) {
    // Sequential slabs in the same region (§B.1.8), never nested.
    return (
      <VoidPrompt
        order={voiding}
        userId={userId}
        onVoided={() => {
          setVoiding(null);
          load();
        }}
        onCancel={() => setVoiding(null)}
      />
    );
  }

  return (
    <div
      className="flex h-full w-full flex-col overflow-hidden"
      style={{ backgroundColor: 'var(--color-surface)' }}
      data-screen="order-history"
    >
      <ScreenTitle title="طلبات الوردية">
        <Action name="close-history" label="إلغاء" variant="quiet" onClick={onClose} />
      </ScreenTitle>

      <div
        className="flex flex-col overflow-y-auto"
        style={{
          gap: 'var(--space-2)',
          padding: 'var(--space-5)',
          /*
           * T176 — the stack does NOT widen to the screen.
           *
           * §C.1.2 rule 7 makes this a rule for the report column, and the
           * §C.4 capture showed the same failure on this list: at 1920 the
           * grid region is 1380 wide, and a full-width entry left the order
           * number at one edge and its amount most of a screen away, with the
           * payment method adrift in between. Legible at 1366 and unreadable
           * at 1920, from one layout.
           *
           * Capped at twice the order panel's measure — derived from an
           * existing token rather than adding one (§0's surface is closed),
           * and wide enough that the cap does nothing at 1366, where the
           * region is already narrower than it.
           */
          maxInlineSize: 'calc(var(--size-panel-inline) * 2)',
        }}
        data-region="order-entries"
      >
        {/*
          * `orders === null` is "not loaded yet" and renders nothing at all —
          * the entry stack is the only thing in this scroll container, so
          * there is no track for a placeholder to reserve and nothing below it
          * to be pushed down when the data lands (FR-099).
          */}
        {orders?.length === 0 ? (
          // A designed zero state, and an invitation rather than a report of
          // absence (FR-091, T081). An empty shift is an ordinary start to a
          // day, so it does not apologise for being empty.
          <ReportZero
            name="orders"
            title="لم تُسجَّل طلبات بعد"
            hint="أول طلب في هذه الوردية سيظهر هنا."
          />
        ) : (
          orders?.map((order) => (
            <Entry
              key={order.orderId}
              order={order}
              onVoid={setVoiding}
              onPreview={printing ? setPreviewing : undefined}
            />
          ))
        )}
      </div>
    </div>
  );
}

/*
 * T199 — preview and reprint (FR-078, FR-079, SC-022).
 *
 * ---------------------------------------------------------------------------
 * RE-RENDERED FROM THE STORED ORDER, AND IT CREATES NO FINANCIAL RECORD
 * ---------------------------------------------------------------------------
 * `get_order` reads the snapshot columns, so this produces the identical
 * document a week later even if the menu has been repriced (Principle IV) —
 * which is exactly why `print_jobs` holds a reference rather than a bitmap.
 * The only row a reprint writes is a `print_jobs` row.
 *
 * ---------------------------------------------------------------------------
 * REACHABLE FROM HERE AND NOWHERE ELSE (FR-079)
 * ---------------------------------------------------------------------------
 * The preview is never a step in the payment flow. A cashier settling a sale
 * does not see it, because a confirmation between "take the money" and "print"
 * is friction SC-013's thirty seconds cannot afford — and because nothing
 * about the document is a decision.
 */
function ReprintSlab({
  order,
  printing,
  onClose,
}: {
  order: OrderSummary;
  printing: PrintSettings;
  onClose: () => void;
}) {
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);
  const [notice, setNotice] = useState<string | undefined>();
  const [sending, setSending] = useState(false);

  useEffect(() => {
    void (async () => {
      const detail = await getOrder(order.orderId);
      // The SAME canvas the print path packs from (SC-019). Rendered once.
      setCanvas(
        renderForPrint(documentFor('receipt', detail, printing), printing.widthDots)
          .canvas,
      );
    })();
  }, [order.orderId, printing]);

  const reprint = async (kind: 'receipt' | 'kitchen') => {
    setSending(true);
    setNotice(undefined);
    try {
      // No drawer kick on a reprint: the drawer belongs to the moment cash
      // changed hands, and that moment has passed (FR-074).
      await printForOrder(kind, order.orderId, printing);
      setNotice('أُرسل إلى الطابعة.');
    } catch (error) {
      setNotice(
        isPosError(error)
          ? error.message
          : 'تعذّر الوصول إلى الطابعة. البيع مسجّل ولم يتأثر.',
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="flex h-full w-full flex-col items-center overflow-y-auto"
      style={{
        backgroundColor: 'var(--color-surface)',
        padding: 'var(--space-5)',
        gap: 'var(--space-5)',
      }}
      data-screen="reprint"
    >
      <h1 className="font-display text-total text-ink">
        فاتورة الطلب{' '}
        <Ltr>
          {order.orderNumber}
        </Ltr>
      </h1>

      <ReceiptPreview canvas={canvas} name={`order-${order.orderNumber}`} />

      {/* The notice track is always rendered, so a result appearing does not
        * move the actions under the operator's thumb (FR-099). */}
      <span
        className="font-body text-footer-label"
        data-figure="reprint-notice"
        style={{ minBlockSize: 'var(--space-6)', color: 'var(--color-ink-muted)' }}
      >
        {notice ?? ''}
      </span>

      <div className="flex items-center" style={{ gap: 'var(--space-4)' }}>
        <Action name="close-reprint" label="إلغاء" variant="quiet" onClick={onClose} />
        <Action
          name="reprint-kitchen"
          label="اطبع للمطبخ"
          variant="quiet"
          disabled={sending}
          onClick={() => void reprint('kitchen')}
        />
        <Action
          name="reprint-receipt"
          label="اطبع الفاتورة"
          disabled={sending}
          onClick={() => void reprint('receipt')}
        />
      </div>
    </div>
  );
}

function Entry({
  order,
  onVoid,
  onPreview,
}: {
  order: OrderSummary;
  onVoid: (order: OrderSummary) => void;
  onPreview?: (order: OrderSummary) => void;
}) {
  return (
    <div
      data-order={order.orderNumber}
      data-voided={order.isVoided}
      className="flex shrink-0 items-center"
      style={{
        ...ENTRY,
        // Pass A's deactivated treatment: a voided entry recedes INTO the
        // counter instead of sitting on it. A material change, legible at any
        // angle — not an opacity drop, which disappears on a cheap panel.
        backgroundColor: order.isVoided
          ? 'var(--color-surface)'
          : 'var(--color-surface-raised)',
        borderInlineStartColor: order.isVoided
          ? 'var(--color-ink-muted)'
          : 'var(--color-accent)',
      }}
    >
      {/* The order number the customer was told. LTR, Western digits (FR-095). */}
      <Ltr
        data-figure={`order-number-${order.orderNumber}`}
        className="text-line-amount text-ink"
      >
        {order.orderNumber}
      </Ltr>

      {/* The status slot exists in EVERY entry, occupied or empty, so voiding
        * one does not move the figures beside it (§A.1.1). */}
      <span className="font-body text-footer-label" style={STATUS_SLOT}>
        {order.isVoided ? 'ملغي' : ''}
      </span>

      <span className="font-body text-line text-ink">
        {order.method === 'cash' ? 'نقدًا' : 'تحويل بنكي'}
      </span>

      <div className="ms-auto flex items-center" style={{ gap: 'var(--space-5)' }}>
        <Amount
          minor={order.totalMinor}
          className="text-line-amount"
          data-figure={`order-total-${order.orderNumber}`}
        />
        {/*
          * The action is REMOVED once voided rather than disabled — there is
          * nothing left to do to this order, and a disabled `ألغِ` invites a
          * cashier to keep pressing it. The `fixed` width keeps the amount
          * beside it from moving when it goes (§A.1.2's reserved-track rule
          * applied to a button).
          */}
        {/*
          * T199 — preview and reprint, on every entry INCLUDING a voided one.
          *
          * A voided order is exactly the one somebody asks about, and its
          * receipt says `ملغي` at the top, so reprinting it is informative
          * rather than misleading. It creates no financial record either way
          * (SC-022).
          */}
        {onPreview ? (
          <Action
            name={`preview-${order.orderNumber}`}
            label="الفاتورة"
            variant="quiet"
            fixed
            onClick={() => onPreview(order)}
          />
        ) : null}

        {order.isVoided ? (
          <span style={{ minInlineSize: 'var(--size-action-track)' }} />
        ) : (
          <Action
            name={`void-${order.orderNumber}`}
            label="ألغِ"
            variant="quiet"
            fixed
            onClick={() => onVoid(order)}
          />
        )}
      </div>
    </div>
  );
}
