import type { CSSProperties } from 'react';

import { Action } from './FormKit';

/*
 * The backup warning (FR-011, FR-013).
 * design-plan-002.md §B.1.6 — Pass B, APPROVED 2026-08-15.
 *
 * The same shape as the print retry banner, and for the same reason: it
 * reports something that went wrong **while nothing is actually blocked.** The
 * backup destination being unreachable does not stop the restaurant trading,
 * and an interface that behaved as though it did would be lying about the
 * severity.
 *
 * So, per §B.1.6:
 *
 *   - **A docked strip, not an overlay.** It takes --size-touch-action from the
 *     block-start of the region it sits in; it does not float above anything,
 *     so nothing is hidden behind it and it needs no shadow to lift it off.
 *   - **--color-alert as an edge, never as a fill.** A filled red bar is a
 *     stop, and nothing is stopped. The edge is the same --size-cat-edge weight
 *     that marks a category on a card and a focused field on a form.
 *   - **Dismissible, and dismissing changes nothing.** The backup is still
 *     missing; the banner is a notice, not a task.
 *   - **It never takes focus and never steals a tap.**
 */

/*
 * T062 — the notice strip, on the redesigned surface.
 *
 * The alert edge is RETAINED at its full weight while the surface around it
 * softened, and that asymmetry is the point: a failed print and an overdue
 * backup are the two things on this screen that must not read as decoration.
 * The strip gains the card radius and the hairline so it belongs to the
 * redesign; it does not gain a shadow, because it sits IN the layout rather
 * than over it.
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

interface BackupBannerProps {
  /** The reason from `BackupOutcome::Unavailable`. Already says what to do. */
  reason: string;
  onDismiss: () => void;
  /** Administrators only (FR-011). Absent for a cashier. */
  onBackupNow?: () => void;
  busy?: boolean;
}

export function BackupBanner({
  reason,
  onDismiss,
  onBackupNow,
  busy = false,
}: BackupBannerProps) {
  return (
    <div
      data-region="backup-banner"
      role="status"
      className="flex shrink-0 items-center justify-between"
      style={STRIP}
    >
      {/*
        * The Rust message is shown verbatim. It already names the failure and
        * the fix — "راجع مسار النسخ الاحتياطي في الإعدادات. العمل مستمر بشكل
        * طبيعي." — and FR-098 is satisfied there rather than restated here.
        */}
      <span className="font-body text-line text-ink">{reason}</span>

      <div className="flex items-center" style={{ gap: 'var(--space-3)' }}>
        {onBackupNow ? (
          <Action
            name="backup-now"
            label="احفظ نسخة الآن"
            disabled={busy}
            onClick={onBackupNow}
          />
        ) : null}
        <Action name="dismiss-backup" label="تجاهل" variant="quiet" onClick={onDismiss} />
      </div>
    </div>
  );
}
