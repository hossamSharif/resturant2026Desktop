import { useState } from 'react';
import type { CSSProperties } from 'react';

import { Action, Field, TextWell } from '../components/FormKit';
import { PinEntry, isCompletePin } from '../components/PinEntry';
import { completeFirstRun, isPosError } from '../lib/ipc';
import type { UserRecord } from '../lib/ipc';

/*
 * The first-run wizard (FR-004, FR-005, FR-006, SC-001).
 * design-plan-002.md §B.1.2 — Pass B, APPROVED 2026-08-15.
 *
 * ---------------------------------------------------------------------------
 * One of only two full-screen takeovers in the application
 * ---------------------------------------------------------------------------
 * Every other interruption in Pass B occupies the item-grid track and leaves
 * the header, nav rail and order panel standing. This one does not, and the
 * exception is principled rather than convenient: **the frame is only
 * meaningful once somebody is signed in.** Before first run the nav rail's
 * destinations are all unreachable, the header's user block has no user, and
 * the order panel has no order. Rendering them would be furniture pretending
 * to be a frame.
 *
 * Sign-in is the only other one. A third would mean the pattern is not
 * holding, and should be treated as a signal rather than a request.
 *
 * ---------------------------------------------------------------------------
 * Two steps, and why neither can be dropped
 * ---------------------------------------------------------------------------
 * FR-004 requires the restaurant name; FR-005 forbids a seeded account, so the
 * first administrator and their PIN must be created here. Two is the floor.
 *
 * It is also close to the ceiling: SC-001 wants a working till in under two
 * minutes, which two fields and a six-digit PIN clear comfortably and five
 * fields would not. **The logo, the printer, and the backup path are
 * deliberately absent** — none of them blocks trading, and all three belong to
 * settings (FR-008).
 *
 * ---------------------------------------------------------------------------
 * Resume is driven by the database, never by local state (FR-006)
 * ---------------------------------------------------------------------------
 * `complete_first_run` writes the name, the administrator and the completion
 * flag in ONE transaction, so there is no half-state to design for: either the
 * wizard has never completed and starts at step 1, or it has and is never
 * shown again. `App.tsx` asks `get_first_run_state` and mounts this screen or
 * does not — this component holds no "have I already run?" flag of its own,
 * because a component that remembered would disagree with the disk after a
 * kill, which is exactly the case FR-006 exists to cover.
 */

const SCREEN: CSSProperties = {
  backgroundColor: 'var(--color-surface)',
};

/*
 * The content sits on a RAISED slab, and that is what makes the controls
 * visible rather than a decorative lift.
 *
 * The wells and the keypad keys are both --color-surface — the same value as
 * the counter. On the counter they vanish: the §B.4 screenshot showed the
 * name field as a bare accent edge and the keypad as ten digits floating with
 * no keys under them. On the till the pad reads because FloatingKeypad gives
 * it a raised slab of its own; this screen has to do the same.
 *
 * Same material as the order panel, and no shadow and no radius, per §0.
 */
const SHEET: CSSProperties = {
  backgroundColor: 'var(--color-surface-raised)',
  padding: 'var(--space-8)',
};

/** A fixed measure. Content is pinned to a column rather than centred in the
 *  viewport, so the two steps occupy the same place at both resolutions. */
const COLUMN: CSSProperties = {
  inlineSize: 'var(--size-keypad-float-inline)',
  gap: 'var(--space-6)',
};

interface FirstRunScreenProps {
  /** Handed the created administrator, so the caller can move straight on. */
  onComplete: (admin: UserRecord) => void;
}

export function FirstRunScreen({ onComplete }: FirstRunScreenProps) {
  const [step, setStep] = useState<1 | 2>(1);
  const [restaurantName, setRestaurantName] = useState('');
  const [adminName, setAdminName] = useState('');
  const [pin, setPin] = useState('');
  const [refusal, setRefusal] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);

  const nextFromName = () => {
    if (restaurantName.trim() === '') {
      setRefusal('اكتب اسم المطعم.');
      return;
    }
    setRefusal(undefined);
    setStep(2);
  };

  const finish = async () => {
    if (adminName.trim() === '') {
      setRefusal('اكتب اسم المدير.');
      return;
    }
    if (!isCompletePin(pin)) {
      setRefusal('الرقم السري من 4 إلى 6 أرقام.');
      return;
    }

    setBusy(true);
    try {
      const admin = await completeFirstRun(restaurantName.trim(), adminName.trim(), pin);
      onComplete(admin);
    } catch (error) {
      /*
       * The Rust message already says what went wrong and what to do (FR-098),
       * so it is shown rather than replaced. Composing a second message here
       * would give the same failure two wordings, only one of which was
       * reviewed.
       */
      setRefusal(
        isPosError(error) ? error.message : 'تعذّر إكمال الإعداد. حاول مرة أخرى.',
      );
      setBusy(false);
    }
  };

  return (
    <div
      className="flex h-screen w-screen items-center justify-center overflow-hidden"
      style={SCREEN}
      data-screen="first-run"
      data-step={step}
    >
      <div style={SHEET}>
      <div className="flex flex-col" style={COLUMN}>
        <div className="flex flex-col" style={{ gap: 'var(--space-2)' }}>
          <h1 className="font-display text-total text-ink">
            {step === 1 ? 'إعداد المطعم' : 'المدير الأول'}
          </h1>
          <p
            className="font-body text-footer-label"
            style={{ color: 'var(--color-ink-muted)' }}
          >
            {step === 1
              ? 'اكتب اسم المطعم كما يظهر على الفاتورة.'
              : 'هذا الحساب يدير النظام. لا يوجد حساب جاهز ولا رقم سري افتراضي.'}
          </p>
        </div>

        {step === 1 ? (
          <>
            <Field label="اسم المطعم" refusal={refusal}>
              <TextWell
                name="restaurant-name"
                value={restaurantName}
                onChange={setRestaurantName}
                placeholder="مطعم النيل"
                focused
              />
            </Field>
            <Action name="next" label="التالي" onClick={nextFromName} />
          </>
        ) : (
          <>
            <Field label="اسم المدير" refusal={refusal}>
              <TextWell
                name="admin-name"
                value={adminName}
                onChange={setAdminName}
                placeholder="حسن"
                focused
              />
            </Field>

            <PinEntry
              label="الرقم السري — من 4 إلى 6 أرقام"
              entry={pin}
              onEntry={setPin}
              onConfirm={() => void finish()}
            />

            <Action
              name="finish"
              label="ابدأ"
              disabled={busy}
              onClick={() => void finish()}
            />
          </>
        )}
      </div>
      </div>
    </div>
  );
}
