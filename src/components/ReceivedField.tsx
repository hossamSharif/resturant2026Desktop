import { useId, useRef, useState } from 'react';
import type { CSSProperties } from 'react';

import { Amount } from './Amount';
import { FloatingKeypad } from './FloatingKeypad';

/*
 * The amount-received entry, and the thing that summons the keypad
 * (FR-027, FR-031, FR-031a, FR-031b, FR-032).
 *
 * FR-031 as amended requires three properties, and each is met structurally
 * rather than by care:
 *
 *   1. The keypad appears when this field takes focus. It is rendered by this
 *      component, so there is no state to keep in sync with anything.
 *   2. This field occupies fixed reserved space in every state. Its height is
 *      --size-received-block, a token, and the keypad is not its child in the
 *      layout sense — see FloatingKeypad. Nothing here grows or shrinks.
 *   3. It is summonable by TOUCH, not only by keyboard focus (FR-032). A tap on
 *      a focusable div fires focus, so the same handler serves both.
 *
 * Why a div with tabIndex rather than an <input>. An <input> on a touch
 * terminal invites the operating system's own keyboard, which would cover the
 * screen; `inputMode="none"` suppresses that but is honoured inconsistently.
 * More decisively, the value shown here is a formatted money figure produced by
 * <Amount> — the only component permitted to render one — and an input cannot
 * host that. So this is a focusable, labelled, read-only display with an
 * explicit role, and every digit that reaches it comes through the reducer.
 *
 * The entry cap (six digits) lives in the reducer, not here. A component that
 * enforced it would be a second place the rule could drift.
 */

const FIELD: CSSProperties = {
  blockSize: 'var(--size-change-window-block)',
  // The change window's own padding, both axes. The two boxes sit side by side
  // and hold the same two things in the same arrangement; a different inset
  // would make one of them look like a different kind of object.
  paddingBlock: 'var(--space-2)',
  paddingInline: 'var(--space-5)',
  backgroundColor: 'var(--color-surface)',
  // T058 — the reference's field treatment: the ground, the control radius and
  // the hairline. The same three the keypad keys and the method pills take, so
  // "a place a figure goes" looks the same everywhere on the payment area.
  borderRadius: 'var(--radius-control)',
  borderWidth: 'var(--size-hairline)',
  borderStyle: 'solid',
  borderColor: 'var(--color-hairline)',
};

interface ReceivedFieldProps {
  receivedMinor: number;
  onKey: (key: string) => void;
}

export function ReceivedField({ receivedMinor, onKey }: ReceivedFieldProps) {
  const [open, setOpen] = useState(false);
  const fieldRef = useRef<HTMLDivElement>(null);
  const labelId = useId();

  /*
   * Dismissal lives in FloatingKeypad, not here. Blur judged from this side
   * would close the pad on the very first tap — pressing a key moves focus into
   * the pad, which blurs this field — so the pad and the field have to be
   * treated as one focus region, and only the pad can see both.
   */
  return (
    <>
      <div
        ref={fieldRef}
        role="textbox"
        tabIndex={0}
        aria-readonly
        aria-labelledby={labelId}
        data-control="received"
        // The reserved slot the amended FR-031 names: it holds this box whether
        // the pad is open or shut, and position-stability.spec.ts measures it.
        data-region="received-slot"
        data-keypad-open={open}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            setOpen(false);
            return;
          }
          // A physical keyboard is never assumed (FR-031) but must not be
          // actively broken when one is attached: digits and Backspace go to
          // the same reducer action the pad's keys use.
          if (/^[0-9]$/.test(event.key)) {
            event.preventDefault();
            onKey(event.key);
          } else if (event.key === 'Backspace') {
            event.preventDefault();
            onKey('back');
          }
        }}
        /*
          * STACKED, exactly as the change window beside it is.
          *
          * The label and the figure used to sit on one baseline at opposite
          * ends of a full-width field. That reads fine on its own, and stopped
          * reading at all once the field became half a row beside the change
          * window: two boxes the same size, one with its figure at the end of a
          * line and one with its figure under a caption, are two boxes the eye
          * has to parse separately. They are a pair — what was handed over and
          * what goes back — and a pair is read by comparing the same thing in
          * the same place.
          *
          * `items-start` rather than the default stretch, for the reason
          * `ChangeDue` states: `<Amount>` carries `dir="ltr"`, so a stretched
          * child aligns its text to the box's left edge. Shrinking it to its
          * content puts the figure at the inline-start, directly under its own
          * label.
          */
        className="flex cursor-pointer flex-col items-start justify-center overflow-hidden"
        style={FIELD}
      >
        <span id={labelId} className="font-body text-footer-label text-ink-muted">
          المستلم
        </span>
        <Amount
          minor={receivedMinor}
          data-figure="received"
          className="text-received text-ink"
        />
      </div>

      {open ? (
        <FloatingKeypad
          onKey={onKey}
          onDismiss={() => setOpen(false)}
          anchorRef={fieldRef}
        />
      ) : null}
    </>
  );
}
