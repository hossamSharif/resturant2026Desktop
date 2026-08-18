import { useState } from 'react';
import type { CSSProperties } from 'react';

import { AdminAuthPrompt } from './AdminAuthPrompt';
import { Amount, Ltr } from './Amount';
import { Action, Field, TextWell } from './FormKit';
import { isPosError, voidOrder } from '../lib/ipc';
import type { OrderSummary } from '../lib/ipc';

/*
 * Voiding an order (FR-064, FR-065, FR-066, spec scenario 13).
 * design-plan-002.md §B.1.8 — Pass B, APPROVED 2026-08-15.
 *
 * ---------------------------------------------------------------------------
 * TWO SEQUENTIAL SLABS, NOT NESTED DIALOGS (§B.1.8)
 * ---------------------------------------------------------------------------
 * Reason first, then the authorization prompt **replaces** it in the same
 * region. Never one on top of the other — there is no overlay layer in this
 * application to put a second dialog on, and stacking is how a flow acquires
 * a focus trap fighting a portal.
 *
 * ---------------------------------------------------------------------------
 * A CASHIER CANNOT SELF-AUTHORIZE, AND THAT IS NOT DECIDED HERE
 * ---------------------------------------------------------------------------
 * `AdminAuthPrompt` lists only active administrators, so a cashier is shown a
 * list they cannot satisfy — correct, because FR-064 means they must fetch
 * someone. But the control is `void_order` in Rust, which verifies the
 * authorizer is an active administrator regardless of what id was sent.
 *
 * ---------------------------------------------------------------------------
 * VOIDING IS ADDITIVE
 * ---------------------------------------------------------------------------
 * The order, its lines and its payment are never modified (Principle III). A
 * second void hits `UNIQUE(order_id)` and returns `Conflict` with the original
 * standing (FR-066) — which this component shows rather than hides, because a
 * cashier who thinks a void failed will try to void it again.
 */

/*
 * T058 — the one service surface.
 *
 * Every interruption in this application shares this treatment: the raised
 * plane, the card radius, the hairline, and `--shadow-soft-lg`. Story 4's
 * requirement is that a cashier meets ONE surface whatever interrupted them,
 * rather than a different one per interruption.
 *
 * `--shadow-soft-lg` is the same shadow at a larger SIZE, not a second
 * elevation level (contract §1.4). This region does not float — it occupies the
 * grid track, as the header comment explains — so the larger shadow is doing
 * the modest job of separating a surface from the plane behind it, not
 * pretending to a height the layout does not have.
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

interface VoidPromptProps {
  order: OrderSummary;
  userId: string;
  onVoided: () => void;
  onCancel: () => void;
}

export function VoidPrompt({ order, userId, onVoided, onCancel }: VoidPromptProps) {
  const [reason, setReason] = useState('');
  const [step, setStep] = useState<'reason' | 'authorize'>('reason');
  const [refusal, setRefusal] = useState<string | undefined>();

  const submit = async (authorizedByUserId: string) => {
    try {
      await voidOrder(order.orderId, reason, authorizedByUserId, userId);
      onVoided();
    } catch (error) {
      setStep('reason');
      setRefusal(
        isPosError(error)
          ? error.message
          : 'تعذّر إلغاء الطلب. أعد المحاولة، وإذا تكرر الخطأ راجع المدير.',
      );
    }
  };

  if (step === 'authorize') {
    return (
      <AdminAuthPrompt
        // §B.1.5 — it states WHAT it is authorizing, with the figure. An
        // administrator handed a bare PIN prompt will type it, and that is the
        // whole control defeated.
        reason={`إلغاء الطلب رقم ${order.orderNumber} بمبلغ ${order.totalMinor} ج.س. اختر مديرًا ليصرّح بالإلغاء.`}
        onAuthorized={(adminUserId) => void submit(adminUserId)}
        onCancel={() => setStep('reason')}
      />
    );
  }

  return (
    <div
      className="flex h-full w-full flex-col items-center overflow-y-auto"
      style={SLAB}
      data-screen="void-order"
    >
      <div className="flex flex-col items-center" style={{ gap: 'var(--space-3)' }}>
        <h1 className="font-display text-total text-ink">ألغِ الطلب</h1>
        <p
          className="font-body text-line text-center"
          style={{
            color: 'var(--color-ink-muted)',
            maxInlineSize: 'var(--size-keypad-float-inline)',
          }}
        >
          الطلب رقم{' '}
          <Ltr>
            {order.orderNumber}
          </Ltr>{' '}
          بمبلغ <Amount minor={order.totalMinor} data-figure="void-total" />. الإلغاء
          يحتاج تصريح مدير، ويبقى الطلب في السجل مسجّلًا كملغي.
        </p>
      </div>

      <div style={{ inlineSize: 'var(--size-keypad-float-inline)' }}>
        {/* The consequence is in the label, permanently — §B.3 Change 2's
          * rule, applied here for the same reason it applies to a payout: the
          * owner reads these, and saying so before it is written is what makes
          * them useful. */}
        <Field label="سبب الإلغاء — يظهر في تقرير الوردية" refusal={refusal}>
          <TextWell name="void-reason" value={reason} onChange={setReason} />
        </Field>
      </div>

      <div className="flex items-center" style={{ gap: 'var(--space-5)' }}>
        <Action name="cancel-void" label="إلغاء" variant="quiet" onClick={onCancel} />
        {/* The confirming action names what happens, and the confirmation that
          * follows uses the same word (design-brief.md *Copy*). */}
        <Action
          name="confirm-void"
          label="ألغِ الطلب"
          disabled={reason.trim() === ''}
          onClick={() => setStep('authorize')}
        />
      </div>
    </div>
  );
}
