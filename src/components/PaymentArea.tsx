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
 *   12 pad + 64 [received | change] + 8 + 40 method + 8 + 44 go + 12 pad = 188
 *
 * The received field and the change window share ONE row rather than taking one
 * each, which is where the 56 the track lost went — straight to the line list.
 *
 * ---------------------------------------------------------------------------
 * THE COMMIT ACTION IS ITS OWN ROW AGAIN (Ruling C)
 * ---------------------------------------------------------------------------
 * Story 5 put it in a third cell of the method row, and the reasoning was
 * arithmetic rather than design: a fourth row at Constitution XI-a's action floor
 * plus its gap outran the slack the panel had before the line list dropped
 * below two rows. Growing the payment block would have traded the list
 * for the button.
 *
 * Both halves of that constraint are gone. The panel now spans the category
 * band's row as well as the content row, and Ruling C brought the row heights
 * down to the reference's, so the list has nearly twice the height it had. A
 * full-width action costs it one row's worth of that and leaves five.
 *
 * So the reference's own arrangement is affordable and is what is built: a
 * full-width band of method segments, and `أتمم البيع` alone on the last row
 * where `Place Order` sits.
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
  blockSize: 'var(--size-change-window-block)',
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
      {/*
        * WHAT WAS HANDED OVER, AND WHAT GOES BACK — one row, side by side.
        *
        * They were stacked, which put a full-width black aperture directly
        * above a full-width field showing the number that produces it, and made
        * the cashier's eye travel down to compare two figures that answer one
        * question. Beside each other they read as the pair they are: received
        * on the inline-start where the cashier's hand is, change on the
        * inline-end where the money goes back.
        *
        * The bank field takes the received field's half unchanged. Cash keys an
        * amount; bank names a destination. Both are "how this is being
        * settled", and the half is sized for either.
        */}
      <div className="flex" style={{ gap: 'var(--space-2)' }}>
        <div className="flex-1">
          {state.method === 'cash' ? (
            <ReceivedField receivedMinor={receivedMinor(state)} onKey={onKey} />
          ) : (
            <BankField
              accountName={bankAccountName ?? null}
              referenceNo={state.referenceNo}
              onEdit={onEditBank}
            />
          )}
        </div>
        {/* The signature element. Still the only recession on this screen, and
          * still carrying `--text-change`, the largest type in the area. */}
        <div className="flex-1">
          <ChangeDue changeMinor={changeDueMinor(state)} />
        </div>
      </div>

      {/*
        * HOW — the two methods, across the full width of the panel.
        *
        * They shared this row with the settle action while the panel had no
        * height for a fourth track, which left each of the three about a third
        * of the panel and the methods reading as two of three equal buttons.
        * The reference sets its method row as its own full-width band of
        * segments with the action below it, and the panel now has the room.
        */}
      <MethodSelector method={state.method} onSelect={onSelectMethod} />

      {/* GO — full width at the block-end, as the reference sets `Place Order`. */}
      <div className="flex">
        <button
          type="button"
          data-action="commit-order"
          disabled={!canCommit || committing}
          aria-disabled={!canCommit || committing}
          onClick={onCommit}
          className="font-display text-key flex flex-1 items-center justify-center whitespace-nowrap disabled:opacity-40"
          style={{
            blockSize: 'var(--size-commit-block)',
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
