import { useState } from 'react';
import type { CSSProperties } from 'react';

import { activateLicence, isPosError } from '../lib/ipc';
import type { LicenceState } from '../lib/ipc';
import { AdminAuthPrompt } from './AdminAuthPrompt';
import { Ltr } from './Amount';
import { Action } from './FormKit';
import { DigitPad } from './DigitPad';

/*
 * The licence surface (004 FR-014, FR-015, FR-020, FR-021, User Stories 2-3).
 *
 * ---------------------------------------------------------------------------
 * It occupies the grid track; it does not float, and it is not a takeover
 * ---------------------------------------------------------------------------
 * FR-015. The header, the nav rail and the order panel stay exactly where they
 * are, at full contrast — so a cashier whose sale was just refused can still
 * see every line of the order they built. That is not a nicety: FR-012 says the
 * order is not discarded, and leaving it visible is how the operator knows.
 *
 * `FirstRunScreen.tsx:13-26` records that first-run and sign-in are the only
 * two full-screen takeovers in this application, and that a third "should be
 * treated as a signal rather than a request". This is not a third. It is the
 * same interruption slab as discount, void, payout and shift close.
 *
 * ---------------------------------------------------------------------------
 * The application does not connect, and the copy says so
 * ---------------------------------------------------------------------------
 * FR-019, Constitution Principle I. The instruction to get online is addressed
 * to the shop's PHONE. Nothing here opens a socket, and the wording must never
 * suggest the till is about to dial out — see research.md R1 for why the
 * exchange is shaped this way.
 */

/* The one service surface, from `AdminAuthPrompt.tsx:42-65`. */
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
 * `--size-panel-inline`, not `--size-keypad-float-inline`.
 *
 * The keypad-float track, minus `--space-8` of padding on both sides, leaves
 * less content width than the request code needs at `--text-change`. It wrapped
 * onto two lines — which, for the one number on this surface that gets read
 * aloud, is not a cosmetic problem: a code broken across a line break is a code
 * that gets dictated wrong. The panel track clears it with room to spare.
 */
const COLUMN: CSSProperties = {
  inlineSize: 'var(--size-panel-inline)',
  gap: 'var(--space-6)',
};

/*
 * The request code, at the change-due size (design-plan-004.md *Type*).
 *
 * Deliberate reuse, not borrowing. Change due and this code are the same task:
 * a number read aloud, under pressure, once, correctly. It is the only size in
 * the system chosen for a number that gets spoken, and this is the second such
 * number.
 */
const CODE: CSSProperties = {
  fontSize: 'var(--text-change)',
  lineHeight: 'var(--text-change--line-height)',
  color: 'var(--color-ink)',
  // It never wraps. See the note on COLUMN above: a wrapped code is a code
  // read aloud wrong, and the failure surfaces days later as "the vendor sent
  // me a code that does not work".
  whiteSpace: 'nowrap',
};

const ENTRY: CSSProperties = {
  minBlockSize: 'var(--size-received-block)',
  paddingInline: 'var(--space-5)',
  fontSize: 'var(--text-received)',
  lineHeight: 'var(--text-received--line-height)',
  backgroundColor: 'var(--color-surface)',
  borderRadius: 'var(--radius-control)',
  borderWidth: 'var(--size-hairline)',
  borderStyle: 'solid',
  borderColor: 'var(--color-hairline)',
  color: 'var(--color-ink)',
};

const CONTACT: CSSProperties = {
  fontSize: 'var(--text-footer-label)',
  lineHeight: 'var(--text-footer-label--line-height)',
  color: 'var(--color-ink-muted)',
  gap: 'var(--space-2)',
};

/** Digits in an activation code (FR-020). */
const CODE_DIGITS = 12;

/**
 * The vendor's contact details, in one place (FR-014).
 *
 * Grouped for reading aloud and for copying into a phone, the same reason the
 * codes are grouped. It renders inside `<Ltr>`: a telephone number is a figure
 * and runs left to right inside an Arabic interface.
 *
 * The admin register's copy in `LicenceSection` deliberately does NOT repeat
 * these — an administrator sitting in settings reaches the same details from
 * the till surface, and two copies of a phone number is one that gets updated
 * and one that does not.
 */
const VENDOR = {
  whatsapp: '+249 92 300 7930',
  email: 'hossamsharif1990@gmail.com',
};

/** `482190773164` → `4821-9077-3164`, matching how the request code arrives. */
function grouped(digits: string): string {
  return digits.replace(/(\d{4})(?=\d)/g, '$1-');
}

type Step = 'code' | 'auth' | 'entry';

interface LicenceGateProps {
  licence: LicenceState;
  /** Whoever is at the till. Separate from the administrator who authorizes. */
  userId: string;
  /** Refetches licence state in the shell, so the till unblocks in place. */
  onActivated: () => void;
  onDismiss?: () => void;
}

export function LicenceGate({ licence, userId, onActivated, onDismiss }: LicenceGateProps) {
  const [step, setStep] = useState<Step>('code');
  const [adminUserId, setAdminUserId] = useState<string>();
  const [entry, setEntry] = useState('');
  const [refusal, setRefusal] = useState<string>();
  const [busy, setBusy] = useState(false);

  const expired = licence.status === 'expired';
  const complete = entry.length === CODE_DIGITS;

  const onKey = (key: string) => {
    if (key === 'done') {
      if (complete) void submit();
      return;
    }
    if (key === 'back') {
      setEntry((current) => current.slice(0, -1));
      return;
    }
    if (key === 'clear') {
      setEntry('');
      return;
    }
    setEntry((current) => (current + key).slice(0, CODE_DIGITS));
  };

  const submit = async () => {
    if (!adminUserId || busy) return;
    setBusy(true);
    setRefusal(undefined);
    try {
      await activateLicence(entry, adminUserId, userId);
      onActivated();
    } catch (error) {
      // The message is already Arabic and already says what to do (FR-098),
      // whether it is a wrong code, a lockout with its remaining seconds, or an
      // authorizer who is not an administrator. Showing it verbatim is the
      // contract; composing our own would drift from the one that was reviewed.
      setRefusal(
        isPosError(error)
          ? error.message
          : 'تعذّر تفعيل البرنامج. أعد المحاولة، وإذا تكرر الخطأ راجع المورّد.',
      );
      setEntry('');
    } finally {
      setBusy(false);
    }
  };

  if (step === 'auth') {
    return (
      <AdminAuthPrompt
        /* FR-021, §B.1.5: a full sentence naming what is being authorized. An
           administrator handed a context-free PIN box will simply type it. */
        reason="تفعيل البرنامج بعد انتهاء المدة يحتاج إلى موافقة مدير."
        onAuthorized={(id) => {
          setAdminUserId(id);
          setStep('entry');
        }}
        onCancel={() => setStep('code')}
      />
    );
  }

  return (
    <div
      data-screen={step === 'entry' ? 'licence-activate' : 'licence-blocked'}
      className="flex h-full items-center justify-center"
    >
      <div className="flex flex-col items-center" style={{ ...SLAB, ...COLUMN }}>
        {step === 'code' ? (
          <>
            <h2 className="font-display text-center" style={{ fontSize: 'var(--text-total)' }}>
              {expired ? 'انتهت مدة الترخيص' : 'انتهت النسخة التجريبية'}
            </h2>

            <p
              className="font-body text-line text-center"
              style={{ color: 'var(--color-ink-muted)' }}
            >
              {expired
                ? 'لا يمكن تسجيل بيع جديد حتى يتم تجديد الترخيص. الطلبات السابقة والتقارير وإقفال الوردية تعمل كالمعتاد.'
                : 'اكتملت الطلبات المجانية العشرون. لا يمكن تسجيل بيع جديد حتى يتم تفعيل البرنامج. الطلبات السابقة والتقارير وإقفال الوردية تعمل كالمعتاد.'}
            </p>

            <div className="flex flex-col items-center" style={{ gap: 'var(--space-2)' }}>
              <span
                className="font-body"
                style={{
                  fontSize: 'var(--text-footer-label)',
                  color: 'var(--color-ink-muted)',
                }}
              >
                رمز الطلب
              </span>
              {/* Rendered exactly as the backend returns it. Reformatting here
                  would be a second opinion on the string the vendor tool
                  expects to be typed back, and the symptom of a drift would be
                  a shop that cannot activate. */}
              <Ltr data-figure="licence-request" style={CODE}>
                {licence.requestCode}
              </Ltr>
            </div>

            <div className="flex flex-col items-center" style={CONTACT}>
              {/* FR-019. The connection is the shop's, on their phone. The
                  application does not and will not connect. */}
              <span>افتح الإنترنت في هاتفك وأرسل الرمز إلى المورّد:</span>
              <span className="flex items-center" style={{ gap: 'var(--space-3)' }}>
                <span>واتساب</span>
                <Ltr data-figure="vendor-whatsapp">{VENDOR.whatsapp}</Ltr>
              </span>
              <span className="flex items-center" style={{ gap: 'var(--space-3)' }}>
                <span>بريد</span>
                <Ltr data-figure="vendor-email">{VENDOR.email}</Ltr>
              </span>
              <span>سيرسل لك المورّد رمز التفعيل لإدخاله هنا.</span>
            </div>

            <div className="flex" style={{ gap: 'var(--space-4)' }}>
              <Action
                name="open-licence-entry"
                label="إدخال رمز التفعيل"
                onClick={() => setStep('auth')}
              />
              {onDismiss ? (
                <Action name="dismiss-licence" label="إغلاق" variant="quiet" onClick={onDismiss} />
              ) : null}
            </div>
          </>
        ) : (
          <>
            <h2 className="font-display text-center" style={{ fontSize: 'var(--text-total)' }}>
              رمز التفعيل
            </h2>

            <p
              className="font-body text-line text-center"
              style={{ color: 'var(--color-ink-muted)' }}
            >
              أدخل الأرقام الاثني عشر التي أرسلها المورّد.
            </p>

            {/* The refusal replaces the label rather than joining it, and the
                label track is a fixed height, so a refusal never shifts the
                field beneath it (`FormKit.tsx:229-242`). */}
            <div className="flex w-full flex-col" style={{ gap: 'var(--space-2)' }}>
              <span
                className="font-body text-footer-label text-center"
                data-refusal={refusal ? 'true' : undefined}
                style={{ color: refusal ? 'var(--color-alert)' : 'var(--color-ink-muted)' }}
              >
                {refusal ?? 'اثنا عشر رقمًا'}
              </span>
              <div className="flex items-center justify-center" style={ENTRY}>
                <Ltr data-figure="licence-entry">{grouped(entry) || ' '}</Ltr>
              </div>
            </div>

            {/* The same pad, in the same geometry, as the administrator PIN
                step the operator just came through. Two different pad shapes
                back to back in one flow is the muscle-memory break Article XI's
                "identical geometry" rule exists to prevent. */}
            <DigitPad
              onKey={onKey}
              onConfirm={() => void submit()}
              confirmLabel="تفعيل"
              canConfirm={complete && !busy}
              confirmName="submit-licence-code"
            />

            <Action
              name="cancel-licence-entry"
              label="إلغاء"
              variant="quiet"
              onClick={() => {
                setEntry('');
                setRefusal(undefined);
                setStep('code');
              }}
            />
          </>
        )}
      </div>
    </div>
  );
}
