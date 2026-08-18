import { useState } from 'react';
import type { CSSProperties } from 'react';

import { Action, Field, TextWell } from '../components/FormKit';
import { MoneyEntry, entryToMinor } from '../components/MoneyEntry';
import { isPosError, recordPayout } from '../lib/ipc';

/*
 * Recording a payout from the drawer (FR-042, FR-037, FR-093b).
 * design-plan-002.md §B.1.7 and §B.3 Change 2 — Pass B, APPROVED 2026-08-15.
 *
 * ---------------------------------------------------------------------------
 * THE REASON STATES ITS CONSEQUENCE BEFORE YOU GET IT WRONG (§B.3, Change 2)
 * ---------------------------------------------------------------------------
 * The label carries *يظهر في تقرير الوردية* permanently, not only on refusal.
 *
 * The brief's *let each element do exactly one job* cuts against a label that
 * becomes an explanation only when you fail. Telling the cashier the owner
 * will read this — **before** they write it — is what actually makes the
 * reasons useful, and it is why the refusal can then be two words.
 *
 * Both fields are required, and both refusals come from Rust
 * (`record_payout_in`) rather than being decided here: a drawer that loses
 * money to an unexplained payout is the reconciliation problem this whole
 * feature exists to solve, so the rule lives where it cannot be bypassed.
 * This screen disables its action for the same conditions, which is the
 * courtesy — not the control.
 */

/*
 * T061 — the one service surface, shared with every other interruption.
 *
 * Same raised plane, card radius, hairline and `--shadow-soft-lg` that
 * `AdminAuthPrompt`, `VoidPrompt` and `BankPaymentEntry` carry. Story 4's
 * requirement is that a cashier meets one surface whatever interrupted them.
 * `--shadow-soft-lg` is the single shadow at a larger size, never a second
 * elevation level (contract §1.4).
 */
const SLAB: CSSProperties = {
  backgroundColor: 'var(--color-surface-raised)',
  borderRadius: 'var(--radius-card)',
  borderWidth: 'var(--size-hairline)',
  borderStyle: 'solid',
  borderColor: 'var(--color-hairline)',
  boxShadow: 'var(--shadow-soft-lg)',
  padding: 'var(--space-8)',
  gap: 'var(--space-6)',
};

interface PayoutScreenProps {
  shiftId: string;
  userId: string;
  onRecorded: () => void;
  onCancel: () => void;
}

export function PayoutScreen({
  shiftId,
  userId,
  onRecorded,
  onCancel,
}: PayoutScreenProps) {
  const [entry, setEntry] = useState('');
  const [reason, setReason] = useState('');
  const [refusal, setRefusal] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);

  const amountMinor = entryToMinor(entry);
  const ready = amountMinor > 0 && reason.trim() !== '';

  const submit = async () => {
    setBusy(true);
    setRefusal(undefined);
    try {
      await recordPayout(shiftId, amountMinor, reason, userId);
      onRecorded();
    } catch (error) {
      setRefusal(
        isPosError(error)
          ? error.message
          : 'تعذّر تسجيل الصرف. أعد المحاولة، وإذا تكرر الخطأ راجع المدير.',
      );
      setBusy(false);
    }
  };

  return (
    <div
      /* §B.2.3 — block-start, not centred. See ShiftOpenScreen. */
      className="flex h-full w-full flex-col items-center overflow-y-auto"
      style={SLAB}
      data-screen="payout"
    >
      <div className="flex flex-col items-center" style={{ gap: 'var(--space-3)' }}>
        <h1 className="font-display text-total text-ink">سجّل صرفًا من الدرج</h1>
        <p
          className="font-body text-line text-center"
          style={{
            color: 'var(--color-ink-muted)',
            maxInlineSize: 'var(--size-keypad-float-inline)',
          }}
        >
          المبلغ يُخصم من النقد المتوقع في الدرج عند الإقفال.
        </p>
      </div>

      <MoneyEntry
        label="مبلغ الصرف"
        name="payout-amount"
        entry={entry}
        onEntry={setEntry}
        refusal={refusal}
      />

      <div style={{ inlineSize: 'var(--size-keypad-float-inline)' }}>
        {/* §B.3 Change 2 — the consequence is in the label, always. */}
        <Field label="سبب الصرف — يظهر في تقرير الوردية">
          <TextWell name="payout-reason" value={reason} onChange={setReason} />
        </Field>
      </div>

      {/* §B.1.1 rule 4: dismissal is inline-start and always `إلغاء`; the
        * confirming action is inline-end and names what happens. */}
      <div className="flex items-center" style={{ gap: 'var(--space-5)' }}>
        <Action name="cancel-payout" label="إلغاء" variant="quiet" onClick={onCancel} />
        <Action
          name="record-payout"
          label="سجّل الصرف"
          disabled={!ready || busy}
          onClick={() => void submit()}
        />
      </div>
    </div>
  );
}
