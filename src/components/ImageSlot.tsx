import { useRef } from 'react';
import type { CSSProperties } from 'react';

import { categoryVars } from '../lib/categoryStyle';
import { CategoryMedia } from './CategoryMedia';
import { Action } from './FormKit';

/*
 * The image slot (FR-020, FR-021, SC-005).
 * design-plan-002.md §A.1.4 — Pass A, APPROVED 2026-08-15.
 *
 * ---------------------------------------------------------------------------
 * A FIXED TRACK, IDENTICAL IN BOTH STATES
 * ---------------------------------------------------------------------------
 * The slot is the same size whether an image is present or not, so choosing one
 * shifts nothing on the form (FR-099).
 *
 * ---------------------------------------------------------------------------
 * THE NO-IMAGE STATE SHOWS THE REAL TILE, NOT A PLACEHOLDER
 * ---------------------------------------------------------------------------
 * Roughly a third of the menu has no photograph, and that is a **first-class
 * designed state** (FR-021), not a missing value. So the empty slot renders
 * exactly what the till will render — the category's plate with the item name
 * knocked out in its paired ink.
 *
 * Not a grey placeholder, and not a camera glyph: the administrator sees the
 * real outcome of leaving it empty, which is a designed tile rather than a
 * defect. A camera glyph would also be an icon-only affordance (FR-098).
 */

const SLOT: CSSProperties = {
  inlineSize: 'var(--size-card-block)',
  blockSize: 'var(--size-card-block)',
};

/*
 * T040 — the no-image state shows the REAL till treatment, and that treatment
 * is now the tinted disc carrying the category's drawing (FR-030, X-3a).
 *
 * The point of this slot is unchanged and is the reason it does not render a
 * grey placeholder or a camera glyph: the administrator sees the actual outcome
 * of leaving the image empty, which is a designed card rather than a defect. So
 * when the till card's image-less treatment changed, this had to change with
 * it — a preview that previews the previous design is worse than no preview.
 *
 * `CategoryMedia` is the shared component, so the two cannot drift apart again.
 */
const PLATE_BODY: CSSProperties = {
  backgroundColor: 'var(--color-surface-raised)',
  borderRadius: 'var(--radius-card)',
  borderWidth: 'var(--size-hairline)',
  borderStyle: 'solid',
  borderColor: 'var(--color-hairline)',
  padding: 'var(--space-5)',
  gap: 'var(--space-3)',
};

interface ImageSlotProps {
  /** A resolved URL, or undefined for the designed no-image state. */
  src?: string;
  /** Shown on the plate when there is no image — the real till treatment. */
  itemName: string;
  categoryId: string;
  /**
   * The category's NAME. The tint comes from the id; the drawing comes from the
   * name, deliberately (design decision D3) — so the preview needs both.
   */
  categoryName: string;
  onPick: (bytes: Uint8Array) => void;
  onClear: () => void;
  busy?: boolean;
}

export function ImageSlot({
  src,
  itemName,
  categoryId,
  categoryName,
  onPick,
  onClear,
  busy = false,
}: ImageSlotProps) {
  const input = useRef<HTMLInputElement>(null);

  const choose = async (file: File) => {
    // Read to bytes here. `store_image` takes bytes and NEVER a path — the
    // native layer sniffs the format from content, so a filename would be a
    // second, weaker source of truth about what the file is.
    onPick(new Uint8Array(await file.arrayBuffer()));
  };

  return (
    <div className="flex flex-col" style={{ gap: 'var(--space-3)' }}>
      <div style={SLOT} data-region="image-slot" data-has-image={src !== undefined}>
        {/* Both states render through the same card body, so the slot is one
          * size either way and choosing an image shifts nothing (FR-099). The
          * media band above, the name below — the till card's composition, at
          * the size the form has room for. */}
        <div
          className="flex h-full w-full flex-col"
          style={{ ...categoryVars(categoryId), ...PLATE_BODY }}
          data-figure="image-plate"
        >
          <span className="flex min-h-0 flex-1 items-center justify-center">
            <CategoryMedia src={src} categoryName={categoryName} />
          </span>
          <span className="font-display text-card-name text-ink line-clamp-2 w-full">
            {itemName || 'اسم الصنف'}
          </span>
        </div>
      </div>

      <div className="flex" style={{ gap: 'var(--space-3)' }}>
        <Action
          name="pick-image"
          label={src === undefined ? 'اختر صورة' : 'غيّر الصورة'}
          variant="quiet"
          disabled={busy}
          onClick={() => input.current?.click()}
        />
        {src === undefined ? null : (
          <Action name="clear-image" label="أزل الصورة" variant="quiet" onClick={onClear} />
        )}
      </div>

      {/* The file input itself is never the control — it is hidden and driven
        * by the labelled button above, because a bare <input type="file">
        * renders an OS-drawn button this design system cannot style and whose
        * label it does not control. */}
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        data-control="image-file"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void choose(file);
          event.target.value = '';
        }}
      />
    </div>
  );
}
