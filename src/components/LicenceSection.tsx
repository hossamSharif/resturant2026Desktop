import { useState } from 'react';

import { activateLicence, isPosError } from '../lib/ipc';
import type { LicenceState } from '../lib/ipc';
import { AdminAuthPrompt } from './AdminAuthPrompt';
import { Ltr } from './Amount';
import { Action, Field, Group } from './FormKit';
import { DigitPad } from './DigitPad';

/*
 * The licence, in settings (004 FR-030).
 *
 * The **admin** register, unlike `LicenceGate` which is the till's. Same
 * information, different density: this is read sitting down, by an
 * administrator who came looking for it, so it is a dense row list in the
 * settings form pattern rather than a slab with a change-due-sized figure.
 *
 * It exists because FR-030 requires the request code and activation to be
 * reachable **whether or not the machine is blocked**. Without it, the only
 * route to a licence would be to try to sell and be refused — which is fine on
 * the day the trial runs out and useless for a shop renewing three weeks early.
 */

/** Digits in an activation code (FR-020). */
const CODE_DIGITS = 12;

function grouped(digits: string): string {
  return digits.replace(/(\d{4})(?=\d)/g, '$1-');
}

/** The Arabic reading of each status. */
const STATUS_LABEL: Record<LicenceState['status'], string> = {
  trial: 'نسخة تجريبية',
  active: 'مُفعّل',
  expiring: 'مُفعّل — قارب على الانتهاء',
  expired: 'انتهت المدة',
};

interface LicenceSectionProps {
  licence: LicenceState;
  userId: string;
  onActivated: () => void;
}

export function LicenceSection({ licence, userId, onActivated }: LicenceSectionProps) {
  const [step, setStep] = useState<'idle' | 'auth' | 'entry'>('idle');
  const [adminUserId, setAdminUserId] = useState<string>();
  const [entry, setEntry] = useState('');
  const [refusal, setRefusal] = useState<string>();
  const [busy, setBusy] = useState(false);

  const complete = entry.length === CODE_DIGITS;

  const submit = async () => {
    if (!adminUserId || busy) return;
    setBusy(true);
    setRefusal(undefined);
    try {
      await activateLicence(entry, adminUserId, userId);
      setEntry('');
      setStep('idle');
      onActivated();
    } catch (error) {
      // Shown verbatim: the Rust message already names the refusal and the fix,
      // including how many seconds a lockout has left (FR-098).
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

  if (step === 'auth') {
    return (
      <Group heading="الترخيص">
        <AdminAuthPrompt
          reason="تفعيل البرنامج أو تجديد الترخيص يحتاج إلى موافقة مدير."
          onAuthorized={(id) => {
            setAdminUserId(id);
            setStep('entry');
          }}
          onCancel={() => setStep('idle')}
        />
      </Group>
    );
  }

  return (
    <Group heading="الترخيص">
      <div data-region="licence-status" className="flex flex-col" style={{ gap: 'var(--space-4)' }}>
        <Row label="الحالة">
          <span className="font-body text-footer-label" style={{ color: 'var(--color-ink)' }}>
            {STATUS_LABEL[licence.status]}
          </span>
        </Row>

        {licence.status === 'trial' ? (
          <Row label="الطلبات المجانية المتبقية">
            <Ltr data-figure="licence-remaining">{licence.ordersRemaining}</Ltr>
          </Row>
        ) : null}

        {licence.expiresOn ? (
          <Row label="ينتهي في">
            {/* A date is a figure: LTR, through the one primitive. */}
            <Ltr data-figure="licence-expires">{licence.expiresOn}</Ltr>
          </Row>
        ) : null}

        <Row label="رمز الطلب">
          {/* Selectable, because an administrator sitting here will copy it
              rather than read it aloud — the opposite of the till's case, which
              is why that one is set at the change-due size and this one is not. */}
          <Ltr data-figure="licence-request" className="select-all">
            {licence.requestCode}
          </Ltr>
        </Row>

        <p
          className="font-body text-footer-label"
          style={{ color: 'var(--color-ink-muted)' }}
        >
          أرسل رمز الطلب إلى المورّد عبر واتساب أو البريد من هاتفك، ثم أدخل رمز
          التفعيل الذي يرسله لك. البرنامج لا يتصل بالإنترنت.
        </p>
      </div>

      {step === 'entry' ? (
        <div className="flex flex-col items-start" style={{ gap: 'var(--space-4)' }}>
          <Field label="رمز التفعيل — اثنا عشر رقمًا" refusal={refusal}>
            <div
              className="flex items-center"
              style={{
                minBlockSize: 'var(--size-touch-action)',
                paddingInline: 'var(--space-5)',
                backgroundColor: 'var(--color-surface)',
                borderRadius: 'var(--radius-control)',
                borderWidth: 'var(--size-hairline)',
                borderStyle: 'solid',
                borderColor: 'var(--color-hairline)',
              }}
            >
              <Ltr data-figure="licence-entry">{grouped(entry) || ' '}</Ltr>
            </div>
          </Field>

          {/* The same pad as the PIN step above it, and as the till's. */}
          <div style={{ inlineSize: 'var(--size-keypad-float-inline)' }}>
            <DigitPad
              onKey={onKey}
              onConfirm={() => void submit()}
              confirmLabel="تفعيل"
              canConfirm={complete && !busy}
              confirmName="submit-licence-code"
            />
          </div>

          <Action
            name="cancel-licence-entry"
            label="إلغاء"
            variant="quiet"
            onClick={() => {
              setEntry('');
              setRefusal(undefined);
              setStep('idle');
            }}
          />
        </div>
      ) : (
        <Action
          name="open-licence-entry"
          label={licence.status === 'trial' ? 'إدخال رمز التفعيل' : 'تجديد الترخيص'}
          onClick={() => setStep('auth')}
        />
      )}
    </Group>
  );
}

/** A label and a value on one dense row — the admin register's density. */
function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between" style={{ gap: 'var(--space-5)' }}>
      <span className="font-body text-footer-label" style={{ color: 'var(--color-ink-muted)' }}>
        {label}
      </span>
      {children}
    </div>
  );
}
