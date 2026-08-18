import type { CSSProperties } from 'react';

import type { OrderState, PaymentMethod } from '../lib/orderReducer';
import { changeDueMinor, receivedMinor } from '../lib/orderReducer';
import { ChangeDue } from './ChangeDue';
import { MethodSelector } from './MethodSelector';
import { ReceivedField } from './ReceivedField';
import { Ltr } from './Amount';

/*
 * The payment area (FR-046, design-plan.md §3 revision 2).
 *
 * This is the "different register" the brief asks for — quieter, larger,
 * unmistakable — and it earns that by three mechanisms rather than one:
 *
 *   1. it is the only region where NO category colour appears at all;
 *   2. it is the only region containing a recession (the change window), and
 *      on a light ground that recession is a 16.8:1 step rather than the 1.14
 *      step the dark build managed;
 *   3. it is the only region where --font-numeric runs above --text-total.
 *
 * A fourth mechanism was lost in revision 2 and design-plan.md §5 records it:
 * the dark build kept a permanent field of keys here, which made the region
 * visually distinct at all times. With the keypad floating, the resting area is
 * a window, a field and a two-button row. Mechanisms 1-3 carry it, but the cost
 * is real and is not pretended away.
 *
 * Budget, inside the reserved --size-payment-block track:
 *
 *   12 pad + 100 window + 8 gap + 68 received + 8 gap + 64 method + 12 pad = 272
 *
 * ---------------------------------------------------------------------------
 * T167 — WHERE THE COMMIT ACTION WENT, AND WHY IT IS NOT A NEW ROW
 * ---------------------------------------------------------------------------
 * Story 5 needed somewhere to press to settle the sale, and the budget above
 * has no room: a fourth row at the touch floor plus its gap is 72, and at
 * 1366×768 the panel has 40 of slack before the line list drops below the two
 * rows `tokens.test.ts` requires of it. Growing `--size-payment-block` would
 * have traded the list for the button.
 *
 * So the commit action takes a **third cell of the existing method row**:
 * `[ كاش ][ بنك ] [ أتمم البيع ]`, all three at `--size-method-block` — which
 * is 64, clear of the touch floor — and roughly a third of the panel's inline
 * size each. Zero token change, budget unchanged, nothing moves.
 *
 * It reads correctly as well as fitting: the row becomes *how, and go* — the
 * two questions a cashier answers last, in the order they answer them. The
 * commit takes the ink plate rather than the accent, so `--color-accent`
 * stays the mark of the SELECTED METHOD and nothing else on this screen
 * (§A.3, Change 1), and the two jobs stay visually distinct inside one row.
 *
 * Asserted arithmetically by tests/unit/tokens.test.ts, because a few pixels of
 * drift here would push the method row out of the panel and the failure would
 * look like a design choice rather than a bug. Nothing here is content-sized,
 * so nothing here can move (SC-003) — including when the keypad opens, which is
 * out of flow entirely (FR-031b).
 */

const AREA: CSSProperties = {
  blockSize: 'var(--size-payment-block)',
  padding: 'var(--space-4)',
  gap: 'var(--space-3)',
  backgroundColor: 'var(--color-surface-raised)',
};

/**
 * The bank control occupies **exactly the received field's slot** —
 * `--size-received-block`, the same 68 in the budget above.
 *
 * That is what lets FR-054's two extra values arrive without touching the
 * `--size-payment-block` track, and therefore without moving the change window
 * or the method row when a cashier switches method mid-sale (SC-003, FR-099).
 * A second row for the reference would have cost a `--size-line-block` the
 * panel does not have.
 *
 * So it is a summary, not an entry: it shows what has been chosen and what is
 * still missing, and tapping it opens the bank interruption in the grid region
 * (§B.1.0) where there is room for an account list and a reference field.
 */
const BANK_FIELD: CSSProperties = {
  blockSize: 'var(--size-received-block)',
  paddingInline: 'var(--space-4)',
  backgroundColor: 'var(--color-surface)',
  // The received field's treatment, because it occupies the received field's
  // slot — see above (T058).
  borderRadius: 'var(--radius-control)',
  borderWidth: 'var(--size-hairline)',
  borderStyle: 'solid',
  borderColor: 'var(--color-hairline)',
};

interface PaymentAreaProps {
  state: OrderState;
  onKey: (key: string) => void;
  onSelectMethod: (method: PaymentMethod) => void;
  /** T166 — opens the bank interruption. Absent in a spec that mounts the
   *  panel alone, in which case the field renders but does nothing. */
  onEditBank?: () => void;
  /** The chosen account's display name, resolved by the caller. */
  bankAccountName?: string | null;
  /** T167 — settle the sale (FR-058). Absent in a panel-only spec. */
  onCommit?: () => void;
  /** Everything the sale needs is present. The control, still, is Rust. */
  canCommit?: boolean;
  committing?: boolean;
  /** A refusal from `commit_order`. Shown; never recomposed (FR-098). */
  refusal?: string;
}

export function PaymentArea({
  state,
  onKey,
  onSelectMethod,
  onEditBank,
  bankAccountName,
  onCommit,
  canCommit = false,
  committing = false,
}: PaymentAreaProps) {
  return (
    <div data-region="payment" className="flex flex-col" style={AREA}>
      {/* The signature element, full panel width. */}
      <ChangeDue changeMinor={changeDueMinor(state)} />

      {/*
        * One slot, two occupants, one height. Cash keys an amount; bank names
        * a destination. Both are "how this is being settled", and the panel
        * has room for exactly one of them.
        */}
      {state.method === 'cash' ? (
        <ReceivedField receivedMinor={receivedMinor(state)} onKey={onKey} />
      ) : (
        <BankField
          accountName={bankAccountName ?? null}
          referenceNo={state.referenceNo}
          onEdit={onEditBank}
        />
      )}

      {/* How, and go — one row, three cells, `--size-method-block` tall. */}
      <div className="flex" style={{ gap: 'var(--space-2)' }}>
        <div className="flex-1">
          <MethodSelector method={state.method} onSelect={onSelectMethod} />
        </div>
        <button
          type="button"
          data-action="commit-order"
          disabled={!canCommit || committing}
          aria-disabled={!canCommit || committing}
          onClick={onCommit}
          className="font-display text-key flex flex-1 items-center justify-center whitespace-nowrap disabled:opacity-40"
          style={{
            blockSize: 'var(--size-method-block)',
            paddingInline: 'var(--space-4)',
            borderRadius: 'var(--radius-control)',
            /*
             * T058 — the accent, not the ink plate. That REVERSES the note this
             * comment used to carry, and the reason it does is that the premise
             * changed: "teal is the mark of the selected method and nothing
             * else" was true of a palette in which teal appeared twice. The
             * redesign spends the accent on every primary action, so the one
             * action that completes a sale cannot be the exception.
             *
             * `--color-accent` was contrast-corrected specifically so white on
             * teal clears AA, which is what makes this safe to do here.
             */
            backgroundColor: 'var(--color-accent)',
            color: 'var(--color-surface)',
          }}
        >
          أتمم البيع
        </button>
      </div>
    </div>
  );
}

function BankField({
  accountName,
  referenceNo,
  onEdit,
}: {
  accountName: string | null;
  referenceNo: string;
  onEdit?: () => void;
}) {
  const complete = accountName !== null && referenceNo.trim() !== '';

  return (
    <button
      type="button"
      data-control="bank-destination"
      data-complete={complete}
      onClick={onEdit}
      className="flex w-full items-center justify-between"
      style={BANK_FIELD}
    >
      {/*
        * The incomplete state SAYS WHAT IS MISSING rather than showing a
        * placeholder (FR-098). A cashier who has taken a transfer and cannot
        * see why the sale will not commit is the failure this prevents.
        */}
      <span className="font-body text-line" style={{ color: 'var(--color-ink)' }}>
        {complete ? accountName : 'اختر الحساب ورقم الحوالة'}
      </span>
      {/* The reference runs LTR in Western digits, like every other numeral
        * inside the RTL layout (FR-095). */}
      {complete ? (
        <Ltr
          data-figure="bank-reference"
          className="text-footer-label"
          style={{ color: 'var(--color-ink-muted)' }}
        >
          {referenceNo}
        </Ltr>
      ) : null}
    </button>
  );
}
