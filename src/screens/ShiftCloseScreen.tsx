import { useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';

import { Amount, Ltr } from '../components/Amount';
import { Action } from '../components/FormKit';
import { MoneyEntry, entryToMinor } from '../components/MoneyEntry';
import { closeShift, isPosError } from '../lib/ipc';
import type { Shift, ShiftClosure } from '../lib/ipc';
import { varianceMinor } from '../lib/shiftMath';

/*
 * Closing a shift (FR-044, FR-045, FR-046, FR-047, SC-011, SC-012).
 * design-plan-002.md §B.1.4 and §B.3 Change 1 — Pass B, APPROVED 2026-08-15.
 *
 * ---------------------------------------------------------------------------
 * CASH AND BANK ARE TWO BLOCKS, AND NO TOTAL SPANS THEM
 * ---------------------------------------------------------------------------
 * FR-047 and SC-012 require the two to be visibly separate figures, never
 * summed into one revenue number. §B.1.4 makes that structural rather than
 * careful: two blocks, separated by bare counter, with different headings, and
 * **no element in this file renders `cash + bank`**.
 *
 * The bank heading carries its own disclaimer — *لا تدخل في حساب الدرج* — in
 * the heading itself rather than in a footnote, because a footnote is not read
 * under pressure and the single most expensive misreading available on this
 * screen is treating a transfer as cash in the drawer.
 *
 * ---------------------------------------------------------------------------
 * NO RULE ANYWHERE (§B.3, Change 1)
 * ---------------------------------------------------------------------------
 * The Pass B plan originally drew a hairline above `المتوقع` to separate the
 * inputs from the result. That was the one genericness failure the pass found
 * in itself: a hairline, on a light ground, with zero radius, is all three
 * markers of AI-default #3 arriving at once. The result figures are their own
 * raised block with counter between, which is the separation mechanism used
 * everywhere else in both passes.
 *
 * ---------------------------------------------------------------------------
 * TWO STEPS, AND WHY THE BREAKDOWN COMES AFTER THE COUNT
 * ---------------------------------------------------------------------------
 * `close_shift` is the command that computes expected cash, from
 * `v_active_orders`, inside the closing transaction (Principle VI — the figure
 * is a formula, never a stored column). Story 4's command surface has no
 * read-only equivalent, so the authoritative breakdown does not exist until
 * the close has happened.
 *
 * The screen is therefore: **count, then hand over.** The cashier keys what
 * they counted with the opening float in front of them, and the closure
 * summary — expected, counted, variance, bank per account, voids — is the
 * handover sheet. That is what a cashier actually does; counting the drawer
 * against a figure the machine has already shown you is not a count.
 *
 * `varianceMinor` from `src/lib/shiftMath.ts` is used here only to derive the
 * *sign* for the alert colour from the two figures Rust returned. The figures
 * themselves are Rust's. The presentation-side formula earns its keep in
 * Story 7, where `shift_report` supplies the components live.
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

/*
 * T142 — THE HANDOVER'S GROUND IS THE COUNTER, NOT THE RAISED SLAB.
 *
 * The first build put four raised blocks on a raised slab. §B.1.4 and §B.3
 * Change 1 say the blocks separate "by counter, not by a line" — and with the
 * slab raised too, **there is no counter between them to see**. The screenshot
 * showed four blocks that were not blocks: one white field with lines of text
 * on it, and the whole separation mechanism the pass chose over a rule doing
 * nothing at all.
 *
 * This is the THIRD instance of one root cause in this feature (§A.4 finding
 * 1, §B.4's keyless keypad, and now this): **two adjacent regions given the
 * same value, so one of them disappears.** It passes `check:tokens`, ESLint,
 * `tsc`, and every behavioural spec, because the markup is right and only the
 * material is wrong. A screenshot is the only gate that sees it.
 *
 * The counter ground here is not an exception to §B.1.1 rule 1 — it is
 * §A.1.1's mechanism, which rule 1 is a special case of: raised things read
 * because bare counter is visible around them.
 */
const HANDOVER_GROUND: CSSProperties = {
  backgroundColor: 'var(--color-surface)',
  // --space-5 rather than the slab's --space-8: at 1366 the grid region is
  // the shortest it ever gets, and the handover carries four blocks plus a
  // title and an action. The §B.4 capture showed `تم` below the fold, and
  // while the region does scroll, a confirming action the cashier has to go
  // looking for is a poor end to a handover.
  padding: 'var(--space-5)',
};

/** A block of figures on the counter. No border, no rule — the raised step. */
const BLOCK: CSSProperties = {
  backgroundColor: 'var(--color-surface-raised)',
  padding: 'var(--space-5)',
  gap: 'var(--space-3)',
  inlineSize: 'var(--size-panel-inline)',
};

const HEADING: CSSProperties = {
  color: 'var(--color-ink)',
  marginBlockEnd: 'var(--space-2)',
};

interface ShiftCloseScreenProps {
  shift: Shift;
  userId: string;
  /** Called once the handover sheet has been read and dismissed. */
  onClosed: () => void;
  onCancel: () => void;
}

export function ShiftCloseScreen({
  shift,
  userId,
  onClosed,
  onCancel,
}: ShiftCloseScreenProps) {
  const [entry, setEntry] = useState('');
  const [closure, setClosure] = useState<ShiftClosure | null>(null);
  const [refusal, setRefusal] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    setRefusal(undefined);
    try {
      setClosure(await closeShift(shift.id, entryToMinor(entry), userId));
    } catch (error) {
      /*
       * FR-045's `IntegrityFailure` lands here with its order numbers already
       * in the Arabic message, which is why the message is shown rather than
       * recomposed (FR-098). The shift stays open — a refused close changes
       * nothing — so the cashier can act on what it names.
       */
      setRefusal(
        isPosError(error)
          ? error.message
          : 'تعذّر إقفال الوردية. أعد المحاولة، وإذا تكرر الخطأ راجع المدير.',
      );
    } finally {
      setBusy(false);
    }
  };

  if (closure) {
    return (
      <Handover
        closure={closure}
        openingFloatMinor={shift.openingFloatMinor}
        onDone={onClosed}
      />
    );
  }

  return (
    <div
      /* §B.2.3 — block-start, not centred. See ShiftOpenScreen. */
      className="flex h-full w-full flex-col items-center overflow-y-auto"
      style={SLAB}
      data-screen="shift-close"
      data-step="count"
    >
      <div className="flex flex-col items-center" style={{ gap: 'var(--space-3)' }}>
        <h1 className="font-display text-total text-ink">أقفل الوردية</h1>
        <p
          className="font-body text-line text-center"
          style={{
            color: 'var(--color-ink-muted)',
            maxInlineSize: 'var(--size-keypad-float-inline)',
          }}
        >
          عُدّ النقد في الدرج وأدخل المبلغ. رصيد البداية كان{' '}
          <Amount minor={shift.openingFloatMinor} data-figure="opening-float" />.
        </p>
      </div>

      <MoneyEntry
        label="النقد المعدود"
        name="counted-cash"
        entry={entry}
        onEntry={setEntry}
        refusal={refusal}
      />

      <div className="flex items-center" style={{ gap: 'var(--space-5)' }}>
        <Action name="cancel-close" label="إلغاء" variant="quiet" onClick={onCancel} />
        <Action
          name="close-shift"
          label="أقفل الوردية"
          disabled={busy}
          onClick={() => void submit()}
        />
      </div>
    </div>
  );
}

/* ===========================================================================
 * The handover sheet
 * ======================================================================== */

function Handover({
  closure,
  openingFloatMinor,
  onDone,
}: {
  closure: ShiftClosure;
  openingFloatMinor: number;
  onDone: () => void;
}) {
  const variance = varianceMinor(closure.countedMinor, closure.expectedMinor);

  return (
    <div
      className="flex h-full w-full flex-col items-center overflow-y-auto"
      style={HANDOVER_GROUND}
      data-screen="shift-close"
      data-step="handover"
    >
      <h1 className="font-display text-total text-ink">أُقفلت الوردية</h1>

      {/* ------------------------------------------------------------------
        * Block 1 — the drawer. Bank appears in none of these figures.
        * ---------------------------------------------------------------- */}
      <section
        className="flex flex-col"
        style={{ ...BLOCK, marginBlockStart: 'var(--space-6)' }}
        data-block="cash"
      >
        <h2 className="font-display text-footer-label" style={HEADING}>
          النقد في الدرج
        </h2>
        <Line label="رصيد البداية" minor={openingFloatMinor} name="handover-float" />
        <Line label="المتوقع" minor={closure.expectedMinor} name="handover-expected" />
        <Line label="المعدود" minor={closure.countedMinor} name="handover-counted" />
      </section>

      {/* The result group, separated by counter rather than by a rule
        * (§B.3 Change 1). Variance is the one figure the owner reads, so it
        * takes --text-total — larger than the inputs, and still well below the
        * change window's --text-change, which nothing in this pass approaches
        * (§B.1.3's register table). */}
      <section
        className="flex flex-col"
        style={{ ...BLOCK, marginBlockStart: 'var(--space-4)' }}
        data-block="variance"
      >
        <div className="flex items-baseline justify-between">
          <span className="font-body text-line text-ink">الفرق</span>
          {/*
            * `--color-alert` when SHORT only. An over is not an error — it is a
            * miscount in the other direction and it is never red merely for
            * being non-zero (§B.1.4).
            */}
          <Amount
            minor={variance}
            className="text-total"
            data-figure="variance"
            key={variance < 0 ? 'short' : 'ok'}
          />
        </div>
        <span
          className="font-body text-footer-label"
          data-figure="variance-tone"
          style={{
            color: variance < 0 ? 'var(--color-alert)' : 'var(--color-ink-muted)',
          }}
        >
          {variance < 0
            ? 'النقد المعدود أقل من المتوقع.'
            : variance > 0
              ? 'النقد المعدود أكثر من المتوقع.'
              : 'النقد المعدود يطابق المتوقع.'}
        </span>
      </section>

      {/* ------------------------------------------------------------------
        * Block 2 — bank. Separated by counter, with the disclaimer IN the
        * heading (§B.1.4). No total spans this block and the one above it.
        * ---------------------------------------------------------------- */}
      <section
        className="flex flex-col"
        style={{ ...BLOCK, marginBlockStart: 'var(--space-6)' }}
        data-block="bank"
      >
        <h2 className="font-display text-footer-label" style={HEADING}>
          تحويلات بنكية — لا تدخل في حساب الدرج
        </h2>
        {closure.bankByAccount.length === 0 ? (
          // A designed zero state, not a blank (FR-091). "No transfers" is a
          // perfectly ordinary day and the block still holds its place.
          <span className="font-body text-line" style={{ color: 'var(--color-ink-muted)' }}>
            لا توجد تحويلات بنكية في هذه الوردية.
          </span>
        ) : (
          closure.bankByAccount.map((account) => (
            <Line
              key={account.accountId}
              label={account.displayName}
              minor={account.amountMinor}
              name={`handover-bank-${account.accountId}`}
            />
          ))
        )}
      </section>

      <section
        className="flex flex-col"
        style={{ ...BLOCK, marginBlockStart: 'var(--space-4)' }}
        data-block="voids"
      >
        <div className="flex items-baseline justify-between">
          <span className="font-body text-line text-ink">طلبات ملغاة</span>
          {/* A count, not money — so it is not an <Amount>. It still runs LTR
            * in Western digits (FR-095). */}
          <Ltr
            data-figure="void-count"
            className="text-line-amount text-ink"
          >
            {closure.voidCount}
          </Ltr>
        </div>
      </section>

      <div style={{ marginBlockStart: 'var(--space-7)' }}>
        <Action name="finish-close" label="تم" onClick={onDone} />
      </div>
    </div>
  );
}

function Line({
  label,
  minor,
  name,
}: {
  label: string;
  minor: number;
  name: string;
}): ReactNode {
  return (
    <div className="flex items-baseline justify-between">
      <span className="font-body text-line text-ink">{label}</span>
      <Amount minor={minor} className="text-line-amount" quietMarker data-figure={name} />
    </div>
  );
}
