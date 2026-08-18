import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';

import { Action } from './FormKit';
import { PinEntry } from './PinEntry';
import { authorizeAdmin, isPosError, listActiveUsers } from '../lib/ipc';
import type { UserTile } from '../lib/ipc';

/*
 * The administrator authorization prompt (FR-030, FR-051, FR-064).
 * design-plan-002.md §3.1 and §B.1.5 — Pass B, APPROVED 2026-08-15.
 *
 * ---------------------------------------------------------------------------
 * ONE COMPONENT, BOTH CALL SITES, ONE COMMAND
 * ---------------------------------------------------------------------------
 * FR-051 (a discount above the threshold) and FR-064 (a void) both need this.
 * **This is the only frontend caller of `authorize_admin`** — two call sites
 * for one primitive is how the discount flow and the void flow drift apart,
 * and FR-030 fixes the prompt's shape for both: administrator chosen from a
 * list first, then the PIN verifies that chosen identity.
 *
 * ---------------------------------------------------------------------------
 * It says WHAT it is authorizing
 * ---------------------------------------------------------------------------
 * §B.1.5: an administrator handed a PIN prompt with no context will type it,
 * and that is the whole control defeated. So the prompt states the figure and
 * the rule — "الخصم 600 ج.س يتجاوز الحد المسموح (500 ج.س)" — and the caller
 * supplies that sentence because only the caller knows it.
 *
 * ---------------------------------------------------------------------------
 * It occupies the grid track; it does not float
 * ---------------------------------------------------------------------------
 * §B.1.0. The header, the nav rail and the order panel stay exactly where they
 * are, so the cashier can still read the order being discounted or voided — at
 * full contrast, with no backdrop and no dimming. That is not a nicety: it is
 * the thing being decided about.
 *
 * The consequence is that this component renders no overlay, no scrim and no
 * shadow, and needs no focus trap. It is a region, not a dialog.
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

const TILE: CSSProperties = {
  minBlockSize: 'var(--size-touch-action)',
  paddingInline: 'var(--space-5)',
  borderRadius: 'var(--radius-control)',
  /*
   * T060 — a chooser, not a confirmation.
   *
   * These tiles name the administrators who may authorise the action; picking
   * one is a step on the way, not the decision itself. Under the ink plate they
   * were as loud as the button that commits a sale, which is why they take the
   * quiet treatment here — surface, hairline, ink — and the accent stays with
   * the action that actually completes something.
   */
  backgroundColor: 'var(--color-surface)',
  color: 'var(--color-ink)',
  borderWidth: 'var(--size-hairline)',
  borderStyle: 'solid',
  borderColor: 'var(--color-hairline)',
};

interface AdminAuthPromptProps {
  /** What is being authorized, as a full sentence. Shown before the PIN. */
  reason: string;
  /** Handed the authorizing administrator's id, for recording under FR-052. */
  onAuthorized: (adminUserId: string) => void;
  onCancel: () => void;
}

export function AdminAuthPrompt({
  reason,
  onAuthorized,
  onCancel,
}: AdminAuthPromptProps) {
  const [admins, setAdmins] = useState<UserTile[] | null>(null);
  const [chosen, setChosen] = useState<UserTile | null>(null);
  const [pin, setPin] = useState('');
  const [notice, setNotice] = useState<string | undefined>();

  useEffect(() => {
    void (async () => {
      const users = await listActiveUsers();
      // Only active administrators. A cashier seeing a list they cannot satisfy
      // is correct — FR-064 means they must fetch someone.
      setAdmins(users.filter((user) => user.role === 'admin'));
    })();
  }, []);

  const attempt = async () => {
    if (!chosen) return;
    try {
      const authorized = await authorizeAdmin(chosen.id, pin);
      onAuthorized(authorized.userId);
    } catch (error) {
      setPin('');
      setNotice(
        isPosError(error)
          ? // The refusal keeps the order intact and says so (§B.1.5).
            `${error.message} الطلب كما هو.`
          : 'لم يتم التصريح. الطلب كما هو.',
      );
    }
  };

  return (
    <div
      className="flex h-full w-full flex-col items-center justify-center"
      style={SLAB}
      data-region="admin-auth"
      data-step={chosen ? 'pin' : 'name'}
    >
      <div className="flex flex-col items-center" style={{ gap: 'var(--space-3)' }}>
        <h2 className="font-display text-total text-ink">تصريح المدير</h2>
        <p
          className="font-body text-line text-center"
          style={{
            color: 'var(--color-ink-muted)',
            maxInlineSize: 'var(--size-keypad-float-inline)',
          }}
          data-figure="auth-reason"
        >
          {reason}
        </p>
      </div>

      {chosen === null ? (
        <div
          className="flex flex-col"
          style={{ gap: 'var(--space-3)', inlineSize: 'var(--size-keypad-float-inline)' }}
          data-region="admin-tiles"
        >
          {admins?.length === 0 ? (
            <p className="font-body text-line text-ink text-center">
              لا يوجد مدير نشط. راجع صاحب المطعم.
            </p>
          ) : (
            admins?.map((admin) => (
              <button
                key={admin.id}
                type="button"
                data-admin={admin.id}
                onClick={() => setChosen(admin)}
                className="flex items-center justify-center"
                style={TILE}
              >
                <span className="font-display text-card-name">{admin.name}</span>
              </button>
            ))
          )}
        </div>
      ) : (
        <PinEntry
          label={`الرقم السري — ${chosen.name}`}
          entry={pin}
          onEntry={setPin}
          onConfirm={() => void attempt()}
          notice={notice}
          noticeTone="alert"
        />
      )}

      {/* Dismissal is this button and nothing else (§B.1.1 rule 5). No
        * tap-outside, because a mis-tap on a touch instrument would discard the
        * order the cashier is mid-way through settling; and no ✕, because that
        * is an icon-only control (FR-098). */}
      <Action name="cancel-auth" label="إلغاء" variant="quiet" onClick={onCancel} />
    </div>
  );
}
