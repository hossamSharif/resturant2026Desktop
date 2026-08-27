import type { CSSProperties } from 'react';

import type { LicenceState } from '../lib/ipc';
import { Ltr } from './Amount';
import { Action } from './FormKit';

/*
 * The renewal notice (004 FR-032, FR-033).
 *
 * The docked strip, from `BackupBanner.tsx:5-58`. The rules it inherits, and
 * why each one matters here:
 *
 *   - **It is docked, not floating.** There is no overlay layer in this
 *     application to put it on.
 *   - **`--color-alert` is an inline-start edge, never a fill.** A licence
 *     expiring in three weeks is not an emergency, and a filled bar would make
 *     it look like one every time the till is opened.
 *   - **`role="status"`, and it never takes focus or steals a tap.** It appears
 *     during service, and a cashier mid-order must not have a key swallowed.
 *   - **Dismissing changes nothing but its own visibility** (FR-033). It is not
 *     an acknowledgement and it does not silence anything; it returns on the
 *     next launch, and the licence expires on the same day either way.
 *
 * It renders for thirty days. Long enough that a shop can reach the vendor,
 * short enough that it is not permanent furniture.
 */

const STRIP: CSSProperties = {
  blockSize: 'var(--size-touch-action)',
  paddingInline: 'var(--space-5)',
  gap: 'var(--space-4)',
  backgroundColor: 'var(--color-surface-raised)',
  borderRadius: 'var(--radius-control)',
  borderWidth: 'var(--size-hairline)',
  borderStyle: 'solid',
  borderColor: 'var(--color-hairline)',
  borderInlineStartWidth: 'var(--size-cat-edge)',
  borderInlineStartColor: 'var(--color-alert)',
};

interface LicenceBannerProps {
  licence: LicenceState;
  onDismiss: () => void;
  /** Opens the licence surface. Absent where there is nowhere to open it. */
  onRenew?: () => void;
}

export function LicenceBanner({ licence, onDismiss, onRenew }: LicenceBannerProps) {
  // FR-032. Only inside the window, and never once the term has actually
  // expired — at that point the gate itself is what the operator meets, and a
  // strip above it would be saying the same thing twice.
  if (licence.status !== 'expiring' || licence.daysRemaining === null) return null;

  return (
    <div
      data-region="licence-banner"
      role="status"
      className="flex shrink-0 items-center justify-between"
      style={STRIP}
    >
      <span className="font-body text-line text-ink flex items-center" style={{ gap: 'var(--space-2)' }}>
        <span>ينتهي ترخيص البرنامج خلال</span>
        <Ltr data-figure="licence-days">{licence.daysRemaining}</Ltr>
        <span>يومًا. راجع المورّد للتجديد قبل انتهاء المدة.</span>
      </span>

      <div className="flex items-center" style={{ gap: 'var(--space-3)' }}>
        {onRenew ? <Action name="renew-licence" label="تجديد الترخيص" onClick={onRenew} /> : null}
        <Action name="dismiss-licence-banner" label="تجاهل" variant="quiet" onClick={onDismiss} />
      </div>
    </div>
  );
}
