import { useEffect, useRef } from 'react';
import type { CSSProperties, RefObject } from 'react';
import { createPortal } from 'react-dom';

import { Keypad } from './Keypad';

/*
 * Where the keypad lives (FR-031 as amended, FR-031a, FR-031b, SC-017, SC-018).
 *
 * design-plan.md §4a sets three rules, because a pad that appears and
 * disappears risks becoming a second attention-getting object and §4 permits
 * exactly one signature element.
 *
 * 1. FIXED POSITION. It is not placed by a collision solver and it does not
 *    track the anchor. On the till it sits over the item grid, immediately
 *    inline-start of the order panel, block-end flush with the panel's
 *    block-end; on the administrative screens, which have no panel, it hugs the
 *    inline-end edge. One rectangle per register, the same every single time,
 *    at every width. Muscle memory is the
 *    primary interaction model per design-brief.md, and a pad that appears
 *    somewhere slightly different is worse than no pad. The anchor is passed in
 *    only so dismissal can tell inside from outside.
 *
 * 2. THE SAME MATERIAL AS THE PANEL. A white slab with the same square keys and
 *    the same --text-key faces. It is the panel extending sideways, not a dialog
 *    arriving: no shadow, no scrim, no backdrop blur, no radius, no border.
 *
 * 3. OUT OF FLOW. Portalled to the document body and fixed-positioned, so
 *    opening and closing it cannot move anything. That is FR-031b, and it is why
 *    the received field keeps its --size-received-block whether the pad is open
 *    or shut. The portal is not decoration: the panel and the screen frame are
 *    both `overflow: hidden`, and rendering in place would risk the pad being
 *    clipped by the very panel it belongs to.
 *
 * Motion is one 140ms opacity fade, reusing --motion-confirm inside the
 * existing prefers-reduced-motion guard. Nothing scales, slides or springs —
 * the position is fixed, and a moving pad would defeat the muscle memory it
 * exists to serve. The fade is justified in design-plan.md §5: the pad
 * appearing IS the confirmation that focus landed.
 */

const PAD: CSSProperties = {
  position: 'fixed',
  /*
   * Immediately inline-start of the order panel — over the grid, never over the
   * panel's own figures. Logical properties throughout (FR-011).
   *
   * `--register-keypad-inset` rather than `calc(--size-panel-inline + …)`
   * written here, and the difference is not cosmetic: **the administrative
   * screens have no order panel.** Positioning against the panel's width put
   * the pad in the middle of a screen that has nothing there to avoid, and once
   * the narrow frame moved the panel the pad moved with it — onto the item
   * form's own `حفظ` button at 1024, where it swallowed the click. An
   * administrator could key a price and then not save it.
   *
   * So the offset is what it always was for the till, and the inline-end edge
   * for administration, chosen by the `[data-register]` wrapper exactly as
   * contract §2 intends. This component still never branches on its register —
   * it reads one variable, and the screen's wrapper decides what it means.
   */
  insetInlineEnd: 'var(--register-keypad-inset)',
  insetBlockEnd: 'var(--space-4)',
  inlineSize: 'var(--size-keypad-float-inline)',
  blockSize: 'var(--size-keypad-float-block)',
  padding: 'var(--space-4)',
  backgroundColor: 'var(--color-surface-raised)',
  /*
   * T063 — the pad's rim, rebuilt on the premise that actually changed.
   *
   * This used to be a heavy ink edge, and the reason given was that the two
   * obvious alternatives were BANNED: a drop shadow by feature 001's §0, and a
   * hairline rule by §0 as well. Feature 003 retires both prohibitions — the
   * redesign's whole elevation vocabulary is one soft shadow paired with a
   * hairline — so the constraint that produced the ink rim no longer exists.
   *
   * This is the one surface in the application that genuinely floats over the
   * layout, which makes it the one place `--shadow-soft-lg` is doing its
   * literal job rather than a decorative one. The hairline goes with it, as it
   * always does.
   *
   * The FR-049 concern the ink rim was answering is still real — a shadow this
   * soft is not what defines the edge on a cheap panel at an angle. The
   * hairline is, and the shadow only separates the pad from what it covers.
   */
  borderRadius: 'var(--radius-card)',
  borderWidth: 'var(--size-hairline)',
  borderStyle: 'solid',
  borderColor: 'var(--color-hairline)',
  boxShadow: 'var(--shadow-soft-lg)',
};

interface FloatingKeypadProps {
  onKey: (key: string) => void;
  onDismiss: () => void;
  /** The field that summoned it — used only to tell inside from outside. */
  anchorRef: RefObject<HTMLElement | null>;
}

export function FloatingKeypad({ onKey, onDismiss, anchorRef }: FloatingKeypadProps) {
  const padRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const isInside = (target: EventTarget | null) =>
      target instanceof Node &&
      (padRef.current?.contains(target) === true ||
        anchorRef.current?.contains(target) === true);

    /*
     * Dismissal is judged against the pad AND the anchor together, because the
     * two are one focus region: pressing a key moves focus into the pad, which
     * blurs the field, and a naive blur handler would close the pad on the very
     * first tap.
     *
     * It is done here with document listeners rather than with React's onBlur
     * because the pad is portalled: React bubbles synthetic events through the
     * component tree, but `Node.contains` walks the DOM tree, and for a portal
     * those two disagree. Listening on the document sidesteps the mismatch.
     */
    const onPointerDown = (event: PointerEvent) => {
      if (!isInside(event.target)) onDismiss();
    };
    const onFocusIn = (event: FocusEvent) => {
      if (!isInside(event.target)) onDismiss();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onDismiss();
    };

    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [anchorRef, onDismiss]);

  return createPortal(
    <div
      ref={padRef}
      data-region="keypad-float"
      // Not a dialog: it traps nothing, it dims nothing, and it is a direct
      // extension of the field that owns it. Announcing it as a dialog would
      // tell a screen-reader user to expect a modal that is not there.
      role="group"
      aria-label="لوحة الأرقام"
      className="motion-appear"
      style={PAD}
    >
      <Keypad onKey={onKey} />
    </div>,
    document.body,
  );
}
