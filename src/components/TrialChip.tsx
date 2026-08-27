import type { CSSProperties } from 'react';

import type { LicenceState } from '../lib/ipc';
import { Ltr } from './Amount';

/*
 * The remaining free orders, in the till header (004 FR-006, FR-007, FR-009).
 *
 * design-plan-004.md, Pass B item 4: the chip does ONE job. It says how many
 * free orders are left and nothing else. What happens when they run out belongs
 * to the one-time notice at three remaining (FR-008), which is a sentence with
 * room to explain — not to a chip a cashier's eye passes over four hundred
 * times a week.
 *
 * ---------------------------------------------------------------------------
 * The warning state is an EDGE, not a fill
 * ---------------------------------------------------------------------------
 * Pass B item 3. An amber fill was the obvious move and it would have been
 * wrong: `BackupBanner.tsx:5-26` establishes that `--color-alert` is an
 * inline-start edge and never a fill, so that an alert can never be mistaken
 * for one of the category tints. The chip follows the two banners the cashier
 * already knows rather than inventing a third treatment.
 *
 * It renders nothing at all once the machine is activated (FR-009). Not a
 * "licensed" chip — a shop that has paid should not be reminded of it on every
 * order.
 */

const CHIP: CSSProperties = {
  /*
   * `--size-touch-step`, not `--size-chip-min`.
   *
   * `--size-chip-min` is the category chip's minimum INLINE size, and using it
   * as a block size made this chip several times taller than
   * `--size-header-block`, where it was clipped at both edges. The stepper
   * track is the right token: it is the one held apart in theme.css precisely
   * because it is "a different kind of touch target" — a small control that is
   * read rather than aimed at.
   */
  minBlockSize: 'var(--size-touch-step)',
  paddingInline: 'var(--space-4)',
  gap: 'var(--space-2)',
  backgroundColor: 'var(--color-surface-raised)',
  /*
   * `--radius-control`, not `--radius-pill`.
   *
   * The pill was the first choice and it was wrong: `--size-cat-edge` on a
   * fully rounded end renders as a crescent rather than an edge, which reads
   * as an artifact and not as a signal. `--radius-control` is what
   * `BackupBanner` and `PrintRetryBanner` use with the same edge, so the three
   * alert surfaces on this screen now agree.
   */
  borderRadius: 'var(--radius-control)',
  borderWidth: 'var(--size-hairline)',
  borderStyle: 'solid',
  borderColor: 'var(--color-hairline)',
};

/*
 * The warning state: the whole hairline turns, and the text with it.
 *
 * NOT the inline-start `--size-cat-edge` the banners use, and the capture is
 * why. At `--size-touch-step` tall, `--radius-control` consumes most of the
 * block axis, so the edge wraps both corners and renders as a crescent — it
 * reads as a rendering artifact rather than as a signal. The edge device needs
 * a surface tall enough to have a straight run down its inline-start side, and
 * a chip does not.
 *
 * The rule it is actually obeying is the one that matters: **`--color-alert` is
 * never a fill.** A filled amber chip in the header would compete with the
 * category tints on the band directly below it, which is the confusion the
 * no-fill rule exists to prevent. Turning the border and the ink keeps the
 * signal quiet and keeps the surface `--color-surface-raised`.
 */
const WARNING: CSSProperties = {
  borderColor: 'var(--color-alert)',
  color: 'var(--color-alert)',
};

interface TrialChipProps {
  licence: LicenceState;
  /** FR-007. Remaining at or below this turns the chip to its warning tone. */
  warnAt?: number;
}

export function TrialChip({ licence, warnAt = 5 }: TrialChipProps) {
  // FR-009. An activated machine carries no trial indicator of any kind.
  if (licence.status !== 'trial') return null;

  const warning = licence.ordersRemaining <= warnAt;

  return (
    <div
      data-region="trial-chip"
      data-tone={warning ? 'alert' : 'muted'}
      className="font-body inline-flex items-center"
      style={{
        ...CHIP,
        ...(warning ? WARNING : { color: 'var(--color-ink-muted)' }),
        fontSize: 'var(--text-footer-label)',
        lineHeight: 'var(--text-footer-label--line-height)',
      }}
    >
      <span>نسخة تجريبية</span>
      <span aria-hidden="true">·</span>
      <span>متبقٍ</span>
      {/* Every numeral in this application runs LTR inside this one primitive,
          and `rtl-logical.spec.ts` asserts nothing else does. */}
      <Ltr data-figure="trial-remaining">{licence.ordersRemaining}</Ltr>
    </div>
  );
}
