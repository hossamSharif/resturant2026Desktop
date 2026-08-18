import type { CSSProperties } from 'react';

import { tintForCategory } from './categoryTint';

/*
 * The single point at which a category becomes a colour, on the DOM side.
 *
 * Every appearance of a category — its chip, its item cards, the edge on its
 * order line — reads the same two custom properties, `--cat` and `--cat-ink`,
 * set once here on an ancestor. Nothing else in the codebase names a category
 * colour, which is what makes SC-013a true rather than aspirational and what
 * `tests/e2e/ramp-single-source.spec.ts` asserts by overriding the token at
 * runtime and re-measuring all three appearances.
 *
 * ---------------------------------------------------------------------------
 * T034 — feature 001's ramp addressing is GONE from this file (FR-010).
 *
 * It used to hold a `RAMPED` set of eight seeded slugs and a neutral `FALLBACK`
 * for anything outside it, because feature 001 could assume every category had
 * a hand-assigned ramp entry. Feature 002 widened `CategoryId` to `string` and
 * let an administrator create categories, and from that moment the assumption
 * was false in the way that matters: every category the CLIENT actually makes
 * fell through to the fallback, so a real menu rendered as one grey plate
 * repeated. The fallback was a designed state for the rare unmapped category
 * and it had quietly become the common case.
 *
 * So the mapping is replaced by a derivation. `tintForCategory` answers for
 * every possible key, which removes the fallback's reason to exist along with
 * the eight-slug set that made it necessary.
 *
 * What stays is this module's actual job: turning that answer into the two
 * custom properties the components already read. Consumers are unchanged — they
 * read `--cat` and `--cat-ink` exactly as before — which is the whole benefit of
 * having had one bridge rather than eight call sites.
 * ---------------------------------------------------------------------------
 */

/**
 * The two custom properties every appearance of a category resolves through.
 *
 * Set on the element that owns the category — the chip, the card, the order
 * line — and read by everything inside it.
 */
export function categoryVars(id: string): CSSProperties {
  const tint = tintForCategory(id);
  return {
    '--cat': `var(--color-tint-${tint})`,
    '--cat-ink': `var(--color-tint-${tint}-ink)`,
  } as CSSProperties;
}

/** The tinted field: the category's tint as the fill, its paired ink on top. */
export const PLATE: CSSProperties = {
  backgroundColor: 'var(--cat)',
  color: 'var(--cat-ink)',
};
