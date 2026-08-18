import type { CSSProperties } from 'react';

import type { Category, CategoryId } from '../fixtures/types';
import { illustrationForCategory } from '../lib/categoryIllustration';
import { categoryVars } from '../lib/categoryStyle';

/*
 * The category band (FR-016, FR-016a), rebuilt to the reference's chip
 * treatment (T049, Story 3 scenario 2).
 *
 * ---------------------------------------------------------------------------
 * WHAT THE REFERENCE DOES HERE
 * ---------------------------------------------------------------------------
 * A row of rounded chips, each carrying a small food icon, the category name,
 * and its item count on a second line. The selected chip is outlined in the
 * teal and filled in the mint; every chip's count sits in a pill.
 *
 * All of that is adopted. What is NOT adopted is the reference's chip SIZE —
 * these are the till's primary navigation between menu sections, touched
 * constantly, and Constitution XI-a governs the band rather than the reference.
 *
 * ---------------------------------------------------------------------------
 * THE ICON IS THE CATEGORY'S OWN DRAWING
 * ---------------------------------------------------------------------------
 * The same bundled illustration the image-less card uses, at chip size, in the
 * category's own tint. That is not decoration for its own sake: the cashier
 * learns a category as a colour and a drawing on the cards, and the chip that
 * selects it shows the same colour and the same drawing. One category, one
 * mark, in both places it appears.
 *
 * It is never the only content of the chip — the name is always present in
 * words beside it (FR-020, SC-015). An icon that accompanies a label is not an
 * icon-only control.
 *
 * Feature 001's per-chip tinted under-edge is gone with it. Two devices saying
 * the same thing on one chip is one device too many, and the drawing says it
 * more usefully than a thin rule does.
 */

const band = (count: number): CSSProperties => ({
  gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))`,
  gap: 'var(--space-3)',
  paddingInline: 'var(--space-4)',
  paddingBlock: 'var(--space-2)',
});

const CHIP: CSSProperties = {
  borderRadius: 'var(--radius-control)',
  borderWidth: 'var(--size-hairline)',
  borderStyle: 'solid',
  paddingInline: 'var(--register-control-pad)',
  gap: 'var(--space-1)',
};

const UNSELECTED: CSSProperties = {
  ...CHIP,
  backgroundColor: 'var(--color-surface-raised)',
  borderColor: 'var(--color-hairline)',
  color: 'var(--color-ink)',
};

/*
 * Selected: the mint fill and the teal edge, exactly as the reference sets it.
 * The fill is `--color-primary-tint`, which carries `--color-ink` and never
 * white — so the label needs no colour of its own here.
 */
const SELECTED: CSSProperties = {
  ...CHIP,
  backgroundColor: 'var(--color-primary-tint)',
  borderColor: 'var(--color-accent)',
  color: 'var(--color-ink)',
};

/*
 * The count, in a pill (`--radius-pill`). Quiet when the chip is not selected,
 * and turning `--color-accent` teal when it is — the reference's own emphasis,
 * and the reason `--color-accent` was contrast-corrected against white.
 */
const COUNT: CSSProperties = {
  borderRadius: 'var(--radius-pill)',
  paddingInline: 'var(--space-3)',
  backgroundColor: 'var(--color-surface)',
  color: 'var(--color-ink-muted)',
};

const COUNT_SELECTED: CSSProperties = {
  ...COUNT,
  backgroundColor: 'var(--color-accent)',
  color: 'var(--color-surface)',
};

/*
 * The chip's mark: the category's drawing on a tile filled with the category's
 * own tint — a small version of exactly what the card's image area does, which
 * is the point. The reference sets a rounded icon tile in each of its chips and
 * this is that tile.
 *
 * It is also this component's appearance of the tint for
 * `ramp-single-source.spec.ts`. That spec's real claim is that the tab, the
 * card and the order line resolve a category to ONE value through one source;
 * the chip has to carry `--cat` somewhere for the claim to still mean anything
 * here, and a tile the cashier can actually see is a better place for it than
 * the thin under-edge it replaced.
 */
const MARK_TILE: CSSProperties = {
  inlineSize: 'var(--space-7)',
  blockSize: 'var(--space-7)',
  backgroundColor: 'var(--cat)',
  color: 'var(--cat-ink)',
  borderRadius: 'var(--radius-control)',
};

const MARK: CSSProperties = {
  inlineSize: '68%',
  blockSize: '68%',
  backgroundColor: 'currentColor',
  maskRepeat: 'no-repeat',
  maskPosition: 'center',
  maskSize: 'contain',
};

interface CategoryRailProps {
  categories: Category[];
  counts: Map<string, number>;
  selected: CategoryId;
  onSelect: (id: CategoryId) => void;
}

export function CategoryRail({
  categories,
  counts,
  selected,
  onSelect,
}: CategoryRailProps) {
  const ordered = [...categories].sort((a, b) => a.order - b.order);

  return (
    <div role="tablist" className="grid h-full w-full" style={band(categories.length)}>
      {ordered.map((category) => {
        const isSelected = category.id === selected;
        const count = counts.get(category.id) ?? 0;
        const drawing = illustrationForCategory(category.name);
        return (
          <button
            key={category.id}
            type="button"
            role="tab"
            aria-selected={isSelected}
            data-tab={category.id}
            data-tab-count={count}
            onClick={() => onSelect(category.id)}
            className="flex flex-col items-center justify-center overflow-hidden"
            style={{
              ...categoryVars(category.id),
              /*
               * The mark reads the tint's paired INK rather than the tint
               * itself. A pastel drawing on a near-white chip is invisible at
               * arm's length; the paired ink is the one colour guaranteed to
               * clear AA against its own tint, which makes it dark enough to
               * read on any surface this chip can take.
               */
              '--cat-mark': 'var(--cat-ink)',
              ...(isSelected ? SELECTED : UNSELECTED),
            } as CSSProperties}
          >
            <span
              data-figure="tab-mark"
              style={MARK_TILE}
              className="flex shrink-0 items-center justify-center"
            >
              <span
                aria-hidden="true"
                style={{ ...MARK, maskImage: `url("${drawing}")` }}
              />
            </span>
            <span
              data-tab-label
              className="font-display text-tab w-full truncate text-center"
            >
              {category.name}
            </span>
            {/* No `صنف` suffix: the numeral under a category name is
              * unambiguous, and the suffix is what pushes the chip wide enough
              * to truncate the name it sits under. */}
            <span
              className="font-numeric text-tab-count tabular-nums"
              style={isSelected ? COUNT_SELECTED : COUNT}
            >
              {count}
            </span>
          </button>
        );
      })}
    </div>
  );
}
