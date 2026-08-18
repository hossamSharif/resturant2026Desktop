import type { CSSProperties } from 'react';

import { Action } from './FormKit';
import { Ltr } from './Amount';

/*
 * The print retry banner (FR-076, FR-077, SC-021).
 * design-plan-002.md §B.1.6 — Pass B, APPROVED 2026-08-15.
 *
 * ---------------------------------------------------------------------------
 * THE ONE PASS B SCREEN THAT MUST BE IGNORABLE
 * ---------------------------------------------------------------------------
 * The odd one out, and the only one that is not an interruption slab. The sale
 * is committed, the till must stay fully usable, and this must never obstruct
 * anything (SC-021).
 *
 * **It is a strip docked to the block-start of the grid region, taking that
 * height from the grid's own scroll area.** It does not overlay the grid, so
 * nothing is hidden behind it: the grid simply has `--size-touch-action` less
 * room and scrolls, which it already does.
 *
 * ---------------------------------------------------------------------------
 * ALERT AS A --size-cat-edge MARK, NEVER AS A FILL (§B.1.6)
 * ---------------------------------------------------------------------------
 * A filled red bar is a stop, and **nothing is stopped** — the sale is
 * recorded and the till works. The edge is the same `--size-cat-edge` grammar
 * that marks a category on a card and a focused field on a form.
 *
 * ---------------------------------------------------------------------------
 * DISMISSING IS NOT DISCARDING
 * ---------------------------------------------------------------------------
 * `تجاهل` hides the banner and **leaves the job queued** — `print_jobs` is a
 * table precisely so it survives a restart (FR-077). Actually discarding a job
 * is a separate, deliberate act on the settings screen. A cashier clearing a
 * banner mid-rush has not decided the customer gets no receipt.
 *
 * **It never takes focus and it never steals a tap.** Its buttons are reachable
 * by keyboard in order, but nothing moves focus into it.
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

interface PrintRetryBannerProps {
  /** How many documents did not print. Plural is not attempted — see below. */
  failedCount: number;
  onRetry: () => void;
  onDismiss: () => void;
  /** True while a retry is in flight, so a double tap sends one job twice. */
  retrying?: boolean;
}

export function PrintRetryBanner({
  failedCount,
  onRetry,
  onDismiss,
  retrying = false,
}: PrintRetryBannerProps) {
  if (failedCount === 0) return null;

  return (
    <div
      data-region="print-banner"
      className="flex shrink-0 items-center justify-between"
      style={STRIP}
    >
      {/*
        * States the fact and its consequence, and does not apologise
        * (design-brief.md *Copy*). "The sale is recorded" is the half a
        * cashier needs first — a printer error mid-service reads as lost money
        * until something says otherwise.
        *
        * The count is rendered as a figure rather than folded into Arabic
        * plural agreement, which has three forms and would need the message to
        * be assembled from fragments. One sentence, one shape, LTR digits
        * (FR-095).
        */}
      <span className="font-body text-line text-ink">
        لم تُطبع{' '}
        <Ltr data-figure="failed-print-count" >
          {failedCount}
        </Ltr>{' '}
        من المستندات. البيع مسجّل ولم يتأثر.
      </span>

      <div className="flex items-center" style={{ gap: 'var(--space-3)' }}>
        <Action
          name="retry-print"
          label="أعد المحاولة"
          disabled={retrying}
          onClick={onRetry}
        />
        <Action name="dismiss-print" label="تجاهل" variant="quiet" onClick={onDismiss} />
      </div>
    </div>
  );
}
