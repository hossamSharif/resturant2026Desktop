import { useState } from 'react';
import type { CSSProperties } from 'react';

import { AdminAuthPrompt } from './AdminAuthPrompt';
import { Amount } from './Amount';
import { Action } from './FormKit';
import { MoneyEntry, entryToMinor } from './MoneyEntry';
import { discountRefusal, needsAuthorization, resolveDiscountMinor } from '../lib/discount';
import type { Discount, DiscountKind } from '../lib/discount';

/*
 * Order-level discount entry (FR-049 … FR-053, Constitution Principle VIII).
 * design-plan-002.md §B.1 interruption pattern — Pass B, APPROVED 2026-08-15.
 *
 * ---------------------------------------------------------------------------
 * ORDER LEVEL, AND THERE IS NOWHERE TO PUT A LINE ONE
 * ---------------------------------------------------------------------------
 * This component takes a subtotal, not a line. `order_items` has no discount
 * column, so a line-level discount is unrepresentable in the schema rather
 * than merely unbuilt (Principle XVI) — and this is the only discount control
 * in the application.
 *
 * ---------------------------------------------------------------------------
 * T165 — THE AUTHORIZATION IS A GATE, NOT A NOTICE
 * ---------------------------------------------------------------------------
 * An over-threshold discount reaches `AdminAuthPrompt` (§3.1) and **nothing is
 * applied until it returns an administrator's id** (FR-051, FR-052). Cancelling
 * the prompt leaves the order exactly as it was, which is what §B.1.5 requires
 * the prompt to say.
 *
 * The threshold check here decides whether to SHOW the prompt. It is not the
 * control: `commit_order` re-checks in Rust and refuses regardless of what
 * this component concluded (SC-016), because a check on the side being
 * authorized is not a control.
 *
 * ---------------------------------------------------------------------------
 * No decimal key, and no percent key either
 * ---------------------------------------------------------------------------
 * The value is keyed on the shared money pad (FR-093b, SC-012a). `%` is not a
 * key — the KIND is a separate two-button text pair, the same grammar as
 * `متوفر` / `غير متوفر`, so the pad's geometry is untouched and the same in
 * every mode (§B.1.5).
 */

const SLAB: CSSProperties = {
  backgroundColor: 'var(--color-surface-raised)',
  padding: 'var(--space-8)',
  gap: 'var(--space-6)',
};

interface DiscountEntryProps {
  subtotalMinor: number;
  /** From settings. Seeded at 0, so every discount is authorized by default. */
  thresholdMinor: number;
  /** `authorizedByUserId` is `null` when the discount needed no authorization. */
  onApply: (discount: Discount, authorizedByUserId: string | null) => void;
  onClear: () => void;
  onCancel: () => void;
  /** Shown so `إزالة الخصم` is offered only when there is one to remove. */
  hasDiscount: boolean;
}

export function DiscountEntry({
  subtotalMinor,
  thresholdMinor,
  onApply,
  onClear,
  onCancel,
  hasDiscount,
}: DiscountEntryProps) {
  const [kind, setKind] = useState<DiscountKind>('amount');
  const [entry, setEntry] = useState('');
  const [pending, setPending] = useState<Discount | null>(null);

  const discount: Discount = { kind, value: entryToMinor(entry) };
  const refusal = entry === '' ? undefined : discountRefusal(subtotalMinor, discount);
  const resolved = resolveDiscountMinor(subtotalMinor, discount);
  const ready = entry !== '' && discount.value > 0 && refusal === undefined;

  const apply = () => {
    if (!ready) return;
    if (needsAuthorization(subtotalMinor, discount, thresholdMinor)) {
      setPending(discount);
      return;
    }
    onApply(discount, null);
  };

  /*
   * The prompt REPLACES this slab rather than stacking on it — sequential
   * slabs in the same region, never nested dialogs (§B.1.8's rule, which
   * applies to the discount flow for the same reason it applies to the void
   * flow). The order stays readable in the panel throughout.
   */
  if (pending) {
    return (
      <AdminAuthPrompt
        reason={`الخصم ${resolved} ج.س يتجاوز الحد المسموح (${thresholdMinor} ج.س). اختر مديرًا ليصرّح به.`}
        onAuthorized={(adminUserId) => onApply(pending, adminUserId)}
        onCancel={() => setPending(null)}
      />
    );
  }

  return (
    <div
      className="flex h-full w-full flex-col items-center overflow-y-auto"
      style={SLAB}
      data-screen="discount"
    >
      <div className="flex flex-col items-center" style={{ gap: 'var(--space-3)' }}>
        <h1 className="font-display text-total text-ink">خصم على الطلب</h1>
        <p
          className="font-body text-line text-center"
          style={{
            color: 'var(--color-ink-muted)',
            maxInlineSize: 'var(--size-keypad-float-inline)',
          }}
        >
          الخصم على الطلب كله، لا على صنف بعينه.
        </p>
      </div>

      {/* The kind, as a text pair. Not a `%` key on the pad, and not a select. */}
      <div className="flex" style={{ gap: 'var(--space-3)' }} data-region="discount-kind">
        <KindButton id="amount" label="مبلغ" current={kind} onPick={setKind} />
        <KindButton id="percent" label="نسبة" current={kind} onPick={setKind} />
      </div>

      <MoneyEntry
        label={kind === 'percent' ? 'النسبة (%)' : 'مبلغ الخصم'}
        name="discount-value"
        entry={entry}
        onEntry={setEntry}
        refusal={refusal}
      />

      {/*
        * What a percentage COMES TO, shown live.
        *
        * A cashier keying `15` on a 4,205 order is deciding about 631 pounds,
        * not about the number 15 — and the administrator they may be about to
        * fetch will ask for the pounds. The track is always rendered so
        * switching kind does not move the actions beneath it (FR-099).
        */}
      <div
        className="flex items-baseline"
        style={{ gap: 'var(--space-3)', minBlockSize: 'var(--size-touch-action)' }}
        data-region="discount-resolved"
      >
        {kind === 'percent' && ready ? (
          <>
            <span className="font-body text-footer-label text-ink-muted">قيمة الخصم</span>
            <Amount
              minor={resolved}
              className="text-line-amount"
              quietMarker
              data-figure="discount-resolved"
            />
          </>
        ) : null}
      </div>

      <div className="flex items-center" style={{ gap: 'var(--space-5)' }}>
        <Action name="cancel-discount" label="إلغاء" variant="quiet" onClick={onCancel} />
        {hasDiscount ? (
          <Action
            name="clear-discount"
            label="أزل الخصم"
            variant="quiet"
            onClick={onClear}
          />
        ) : null}
        <Action
          name="apply-discount"
          label="طبّق الخصم"
          disabled={!ready}
          onClick={apply}
        />
      </div>
    </div>
  );
}

/**
 * One half of the kind pair. Selected takes the ink plate — the same treatment
 * `حفظ` and every other confirming control uses (§A.3, Change 1), so "the one
 * that is chosen" looks the same everywhere.
 */
function KindButton({
  id,
  label,
  current,
  onPick,
}: {
  id: DiscountKind;
  label: string;
  current: DiscountKind;
  onPick: (kind: DiscountKind) => void;
}) {
  const selected = id === current;
  return (
    <button
      type="button"
      data-discount-kind={id}
      aria-pressed={selected}
      onClick={() => onPick(id)}
      className="font-display text-nav whitespace-nowrap"
      style={{
        blockSize: 'var(--size-touch-action)',
        paddingInline: 'var(--space-6)',
        backgroundColor: selected ? 'var(--color-ink)' : 'var(--color-surface)',
        color: selected ? 'var(--color-surface)' : 'var(--color-ink-muted)',
      }}
    >
      {label}
    </button>
  );
}
