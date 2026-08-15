import type { CSSProperties } from 'react';

import { SEEDED_CATEGORY_IDS, type CategoryId } from '../fixtures/types';

/*
 * The single point at which a category becomes a colour.
 *
 * Every appearance of a category — its tab, its item plates, the edge on its
 * order line — resolves through these two custom properties, which in turn
 * resolve to the `--color-cat-<id>` / `--color-cat-<id>-ink` tokens in
 * theme.css. Nothing else in the codebase names a category colour.
 *
 * That is what makes SC-013a true rather than aspirational: changing one token
 * value updates the tab, the card, and the line row with no other edit, and
 * tests/e2e/ramp-single-source.spec.ts asserts it.
 *
 * The ramp is addressed by category NAME, never by index (FR-002a) — the
 * template below interpolates the id directly, so nothing can silently pick up
 * someone else's colour by sitting at the same position.
 */

/**
 * The eight seeded slugs, as a set, for the membership test below.
 *
 * Deriving it from `SEEDED_CATEGORY_IDS` rather than restating it is the whole
 * point: `tests/unit/tokens.test.ts` walks that same array to assert every
 * member has a `--color-cat-<id>` and a `--color-cat-<id>-ink` in theme.css.
 * One array, one ramp, one test — a slug cannot be added to the union without
 * its tokens, and cannot be added here without the test noticing.
 */
const RAMPED = new Set<string>(SEEDED_CATEGORY_IDS);

/**
 * T027 — the fallback for a category the ramp does not know.
 *
 * Feature 001 could assume every category had a ramp entry, because the eight
 * were a closed literal union. FR-016 lets an administrator create categories,
 * so that assumption is gone (T026 widened `CategoryId` to `string`).
 *
 * Without this, an administrator-created category would emit
 * `var(--color-cat-مقبلات)` — an unresolved custom property. In CSS that is not
 * an error and not a fallback; it is *nothing*, so the plate would render with
 * a transparent background and inherited text, and a category the owner just
 * created would look like a rendering bug on the till.
 *
 * The fallback keeps the shape design-plan-002.md §0 fixes as an absolute — a
 * saturated field with knocked-out light text — and drops only the hue:
 * `--color-ink-muted` as the field, `--color-surface` as the ink. Both tokens
 * already exist (the token surface is closed; a seventh structural colour
 * would be a design failure, not a token addition) and their pairing is
 * already contrast-checked at 5.93:1, which clears AA at the size a category
 * name is set.
 *
 * So it is a **designed state**, in the same spirit as the image-less item
 * plate (FR-021): visibly a category, visibly not one of the eight, and
 * legible at arm's length either way. It reads as a category *without a
 * colour*, never as one that failed to render.
 *
 * Deliberately NOT: picking a ramp colour by hashing the id. That would give
 * two new categories the same colour often enough to matter, and would make
 * the colour of a category depend on how its name is spelled — which is the
 * "addressed by index" failure FR-002a bans, wearing a different hat.
 *
 * The design-plan Pass A question ("either the form lets an administrator pick
 * from the ramp, or an unmapped category gets a designed default") is settled
 * at build time by T089. This is the floor underneath whichever way that goes:
 * even with a picker, a category can lose its colour when a ramp entry is
 * renamed, and the till must still render.
 */
const FALLBACK: CSSProperties = {
  '--cat': 'var(--color-ink-muted)',
  '--cat-ink': 'var(--color-surface)',
} as CSSProperties;

/**
 * Does this category have its own ramp entry?
 *
 * Exported for the category form's live plate preview (§A.1.5): an
 * administrator creating a ninth category sees immediately that it will take
 * the neutral plate, at the moment they create it, rather than discovering it
 * at the till.
 */
export const isRamped = (id: CategoryId): boolean => RAMPED.has(id);

export function categoryVars(id: CategoryId): CSSProperties {
  if (!RAMPED.has(id)) return FALLBACK;

  return {
    '--cat': `var(--color-cat-${id})`,
    '--cat-ink': `var(--color-cat-${id}-ink)`,
  } as CSSProperties;
}

/** The lit plate: category colour as the field, its paired ink on top. */
export const PLATE: CSSProperties = {
  backgroundColor: 'var(--cat)',
  color: 'var(--cat-ink)',
};
