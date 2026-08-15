import type { CSSProperties } from 'react';

import { Amount } from './Amount';

/*
 * THE SIGNATURE ELEMENT (design-plan.md §4, FR-028, FR-030, SC-004, SC-014).
 *
 * The change window: an aperture cut through the payment slab, where
 * `--color-surface-raised` stops and `--color-ink` shows through — as if a
 * window had been cut in the enamel to reveal the mechanism behind it. Hard
 * square edges, no radius, no shadow, no border. The recession is done with
 * colour alone, which is the only way it survives a low-contrast panel.
 *
 * Revision 2 inverted the ground and this element is what gained most by it.
 * On the dark screen the recession was a 1.14 luminance step and the plan
 * conceded it was subtle; here it is near-black inside white, a 16.8:1 step,
 * and white tabular figures in a black aperture are precisely what a mechanical
 * totalizer, a fuel pump and a weighing scale actually show. The element the
 * plan described is the element it now draws.
 *
 * On underpayment it does NOT turn the text red. The entire window fills with
 * `--color-alert` and the figure knocks out of it in `--color-surface`. The
 * aperture lights up: a cashier not looking directly at the panel still catches
 * a field of red changing state in peripheral vision, which a red numeral at
 * any size does not achieve. That is what FR-030's "visually distinct
 * treatment, not a formatting variant" is asking for.
 *
 * Recession appears exactly ONCE on this screen. Nothing else is cut, inset, or
 * windowed — not a card, not a tab, not a line row, and not the order total,
 * despite it being the second-loudest figure here.
 */

const WINDOW: CSSProperties = {
  blockSize: 'var(--size-change-window-block)',
  paddingBlock: 'var(--space-2)',
  paddingInline: 'var(--space-5)',
};

const POSITIVE: CSSProperties = {
  ...WINDOW,
  backgroundColor: 'var(--color-ink)',
  color: 'var(--color-surface)',
};

const UNDERPAID: CSSProperties = {
  ...WINDOW,
  backgroundColor: 'var(--color-alert)',
  color: 'var(--color-surface)',
};

interface ChangeDueProps {
  /** May be negative. The sign is the state, not a formatting detail. */
  changeMinor: number;
}

export function ChangeDue({ changeMinor }: ChangeDueProps) {
  const underpaid = changeMinor < 0;

  // items-start, not the default stretch: <Amount> carries dir="ltr", so a
  // stretched child would align its text to the left edge of a full-width box.
  // Shrinking it to its content puts the figure at the inline-start, directly
  // under its label, which is where the eye goes for it.
  return (
    <div
      data-region="change-window"
      data-underpaid={underpaid}
      className="flex flex-col items-start justify-center overflow-hidden"
      style={underpaid ? UNDERPAID : POSITIVE}
    >
      <span className="font-body text-footer-label">
        {underpaid ? 'الناقص' : 'الباقي'}
      </span>
      <Amount
        minor={changeMinor}
        data-figure="change"
        // No quiet marker here: against either window fill, --color-ink-muted
        // would not clear its contrast floor. The figure and its marker share
        // one colour, and the figure carries the emphasis through size alone.
        //
        // `text-change` alone, with no leading utility beside it: Tailwind's
        // `leading-none` is part of the default type scale FR-008 excludes from
        // this contract, and it would win over --text-change--line-height —
        // putting the one figure that matters most on a value theme.css does
        // not name. Found by the T067 audit.
        className="text-change"
      />
    </div>
  );
}
