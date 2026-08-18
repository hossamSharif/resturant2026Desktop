import type { CSSProperties } from 'react';

/*
 * T071 — the add-new tile (`manage.png`, FR-020, Story 5 scenario 2).
 *
 * The reference opens every management grid with a dashed-outline tile carrying
 * a teal rounded-square plus and the words "Add New Dish to Desserts". This is
 * that tile, and it is ONE component rather than one per management screen —
 * the reference uses the same tile on every grid, and four copies of it would be
 * four things to keep in step.
 *
 * ---------------------------------------------------------------------------
 * THE PLUS IS NEVER ALONE
 * ---------------------------------------------------------------------------
 * FR-020 and SC-015 forbid an icon-only control anywhere in this application,
 * and the reference's tile happens to satisfy that already — it captions its
 * plus. The caption is therefore REQUIRED here rather than optional: `label` has
 * no default, so a caller cannot render this tile without saying what it adds.
 *
 * The plus and its caption sit on ONE ROW, where the reference stacks them. The
 * reference's tile is a tall dish card and has the block space for a stack;
 * these grids are at the admin register's row height and do not. Stacking here
 * would either overflow the row or shrink the plus below the size that makes it
 * read as a control.
 *
 * The plus itself is drawn as two spans rather than as a glyph or an SVG. A `+`
 * character is a font-dependent shape that sits off-centre in most faces and
 * would be read by a screen reader as text; two rectangles are neither. It is
 * `aria-hidden` and the button's accessible name comes from the caption.
 *
 * ---------------------------------------------------------------------------
 * WHY DASHED, WHEN NOTHING ELSE IN THIS SYSTEM IS
 * ---------------------------------------------------------------------------
 * The dashed edge is the one place a broken line appears, and that is what makes
 * it legible: every other card in the grid is a THING THAT EXISTS, drawn with a
 * solid hairline. This one is a slot where a thing would go. The reference makes
 * the same distinction and it survives translation because it is structural
 * rather than idiomatic.
 */

/*
 * The tile STRETCHES to whatever cell it is placed in rather than declaring the
 * card's height. The management grids are entry grids at the admin register's
 * row height, not the till's card height, and a tile that insisted on
 * `--size-card-block` would be three times its neighbours. Filling the cell is
 * what keeps it the first item in a grid rather than an object beside one.
 */
const TILE: CSSProperties = {
  blockSize: '100%',
  minBlockSize: 'var(--size-line-block)',
  minInlineSize: 'var(--register-card-min)',
  borderRadius: 'var(--radius-card)',
  borderWidth: 'var(--size-hairline)',
  // The one dashed edge in the application. See above.
  borderStyle: 'dashed',
  borderColor: 'var(--color-hairline)',
  backgroundColor: 'var(--color-surface)',
  padding: 'var(--space-4)',
  gap: 'var(--space-4)',
};

/** The teal rounded square the reference centres in the tile. */
const PLUS_PLATE: CSSProperties = {
  inlineSize: 'var(--space-8)',
  blockSize: 'var(--space-8)',
  borderRadius: 'var(--radius-control)',
  backgroundColor: 'var(--color-accent)',
  color: 'var(--color-surface)',
};

/* The two bars of the plus. Drawn, not typed — see above. */
const BAR: CSSProperties = {
  position: 'absolute',
  backgroundColor: 'currentColor',
  borderRadius: 'var(--radius-pill)',
};

const BAR_H: CSSProperties = { ...BAR, inlineSize: 'var(--space-5)', blockSize: 'var(--space-1)' };
const BAR_V: CSSProperties = { ...BAR, inlineSize: 'var(--space-1)', blockSize: 'var(--space-5)' };

interface AddNewTileProps {
  /**
   * What this adds, in words. Required — see the note above on FR-020. The
   * reference names the destination too ("Add New Dish **to Desserts**"), and
   * callers that know it should say it.
   */
  label: string;
  /** Distinguishes this tile in the selector contract, e.g. `add-item`. */
  name: string;
  onClick: () => void;
  disabled?: boolean;
}

export function AddNewTile({ label, name, onClick, disabled = false }: AddNewTileProps) {
  return (
    <button
      type="button"
      data-control={name}
      data-region="add-new"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="flex items-center justify-center disabled:opacity-40"
      style={TILE}
    >
      <span
        aria-hidden="true"
        className="relative flex items-center justify-center"
        style={PLUS_PLATE}
      >
        <span style={BAR_H} />
        <span style={BAR_V} />
      </span>
      <span className="font-body text-footer-label text-ink">{label}</span>
    </button>
  );
}
