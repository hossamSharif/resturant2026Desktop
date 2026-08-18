import { useState } from 'react';
import type { CSSProperties } from 'react';

import { Action } from '../components/FormKit';
import { MoneyEntry, entryToMinor } from '../components/MoneyEntry';
import { isPosError, openShift } from '../lib/ipc';
import type { Shift } from '../lib/ipc';

/*
 * Opening a shift (FR-038, FR-039, FR-040, FR-093b).
 * design-plan-002.md §B.1.1 rule 6 — Pass B, APPROVED 2026-08-15.
 *
 * ---------------------------------------------------------------------------
 * THE ONE INTERRUPTION IN THE PASS THAT CANNOT BE DISMISSED
 * ---------------------------------------------------------------------------
 * §B.1.1 rule 6 is explicit: FR-040 makes the till unavailable with no open
 * shift, so **there is nothing to go back to**. This screen has no `إلغاء`,
 * and it takes the order panel's track as well as the grid's, because the
 * panel has no order to show.
 *
 * That is why it is not a modal with its dismissal removed — a dialog you
 * cannot close is a dialog that has failed. It is simply what the content
 * region contains until a shift exists. The header and the nav rail persist
 * around it, so the cashier can still sign out.
 *
 * ---------------------------------------------------------------------------
 * The `Conflict` path is not an error the cashier caused
 * ---------------------------------------------------------------------------
 * `open_shift` inserts and lets the `one_open_shift` partial unique index
 * refuse a second one (FR-039, decision 4). So this screen can be showing —
 * because `get_open_shift` returned `null` a moment ago — and still get
 * `Conflict` back. On one terminal that is vanishingly rare, but the refusal
 * is a real state and it is handled here as a plain notice with a way forward,
 * rather than as a failure.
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

interface ShiftOpenScreenProps {
  userId: string;
  onOpened: (shift: Shift) => void;
}

export function ShiftOpenScreen({ userId, onOpened }: ShiftOpenScreenProps) {
  const [entry, setEntry] = useState('');
  const [refusal, setRefusal] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    setRefusal(undefined);
    try {
      onOpened(await openShift(entryToMinor(entry), userId));
    } catch (error) {
      setRefusal(
        isPosError(error)
          ? error.message
          : 'تعذّر فتح الوردية. أعد المحاولة، وإذا تكرر الخطأ راجع المدير.',
      );
      setBusy(false);
    }
  };

  return (
    <div
      /* §B.2.3 — content is pinned to the block-start, NOT centred. The grid
       * region is 826×616 at 1366 and 1380×928 at 1920; content centred in
       * the block axis is composed at one and adrift at the other, and the
       * §B.4 handover capture confirmed that prediction at 1920. */
      className="flex h-full w-full flex-col items-center overflow-y-auto"
      style={SLAB}
      data-screen="shift-open"
    >
      <div className="flex flex-col items-center" style={{ gap: 'var(--space-3)' }}>
        <h1 className="font-display text-total text-ink">افتح الوردية</h1>
        {/*
          * One sentence saying what happened and what to do (§B.1.1 rule 3).
          * It states the till's unavailability as a fact about the product
          * rather than as an apology — the register the brief asks for.
          */}
        <p
          className="font-body text-line text-center"
          style={{
            color: 'var(--color-ink-muted)',
            maxInlineSize: 'var(--size-keypad-float-inline)',
          }}
        >
          لا يمكن البيع قبل فتح وردية. عُدّ النقد في الدرج وأدخل رصيد البداية.
        </p>
      </div>

      <MoneyEntry
        label="رصيد البداية"
        name="opening-float"
        entry={entry}
        onEntry={setEntry}
        refusal={refusal}
      />

      {/*
        * The confirming action names what happens, and the confirmation that
        * follows uses the same word (design-brief.md *Copy*, §B.1.1 rule 4).
        *
        * A zero float is legitimate — a drawer can genuinely start empty — so
        * there is no minimum and the action is never disabled for the amount.
        * Only the in-flight call disables it, to stop a double tap opening two
        * shifts and taking the second one's `Conflict` as the answer.
        */}
      <Action
        name="open-shift"
        label="افتح الوردية"
        disabled={busy}
        onClick={() => void submit()}
      />
    </div>
  );
}
