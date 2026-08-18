/*
 * Fixture shapes (data-model.md). Not a schema — there is no database in this
 * feature. These are the types the till screen renders from.
 */

/**
 * A category slug.
 *
 * **T026 — widened from a literal union of eight to a plain `string`**
 * (data-model.md *Frontend runtime shapes*). Feature 001 could close this set
 * because the menu was a fixture; feature 002 lets an administrator create
 * categories (FR-016), so a closed union would make the type lie about what
 * the application can hold.
 *
 * What that costs, stated plainly: the union used to make FR-002a's "addressed
 * by name, never by index" rule mechanical at compile time. Two things carry
 * that instead now, and both still hold:
 *
 *  - `TINT_NAMES` in `src/lib/categoryTint.ts` is walked by
 *    tests/unit/categoryTint.test.ts and tests/unit/tokens.test.ts, so a tint
 *    declared in theme.css and not named there — or the reverse — fails the
 *    suite (SC-013a). The names are semantic and permanent; only the
 *    SELECTION is arithmetic, over the key rather than over a position.
 *  - Feature 003 removed the need for a fallback entirely (T034):
 *    `tintForCategory` answers for every possible key, so an
 *    administrator-created category is a first-class state by construction
 *    rather than by a designed exception.
 */
export type CategoryId = string;

/**
 * The eight seeded slugs, in rail display order.
 *
 * No longer the *whole* set of possible ids — it is the set that carries a
 * dedicated ramp entry in `theme.css`, and the set the fixtures use.
 */
export const SEEDED_CATEGORY_IDS: readonly CategoryId[] = [
  'grills',
  'sandwiches',
  'rice',
  'stews',
  'salads',
  'hot-drinks',
  'cold-drinks',
  'desserts',
] as const;

export interface Category {
  id: CategoryId;
  /**
   * Arabic display name, as restaurant staff say it (FR-037, FR-050). This is
   * the tab label — there is no second shortened label field. research.md R2
   * bought the tab width precisely so one would not be needed.
   */
  name: string;
  /** Display order in the tab rail. */
  order: number;
}

/** Fields every item carries, whatever form its image reference is in. */
interface ItemBase {
  id: string;
  /** Arabic, real menu content. Placeholder text is a defect (FR-037). */
  name: string;
  categoryId: CategoryId;
  /**
   * Integer minor units, > 0. Never a float, never a string.
   *
   * **One minor unit is one whole Sudanese Pound** (FR-093a) — corrected from
   * feature 001's piastre in T013/T015.
   */
  priceMinor: number;
}

/**
 * An item as written in `catalog.ts` — plain data, no bundler features.
 *
 * The Playwright specs import the catalogue directly to derive what they
 * expect on screen, and they run outside Vite, so nothing in that module may
 * depend on `import.meta.glob`. The slug is resolved to a real bundled URL in
 * `menu.ts`.
 */
export interface CatalogItem extends ItemBase {
  /**
   * Basename of the bundled WebP under `src/fixtures/images/`, or absent for
   * ~1/3 of the set (FR-039).
   *
   * Absent is a **designed state**, not a missing value to be patched: the card
   * renders as a category-coloured plate with the name set large (FR-019).
   */
  imageSlug?: string;

  /** Optional in the catalogue; defaulted to `true` by `menu.ts`. See `Item`. */
  isAvailable?: boolean;
  /** Optional in the catalogue; defaulted to `true` by `menu.ts`. See `Item`. */
  isActive?: boolean;
}

/**
 * An item as the application renders it, with its image resolved.
 *
 * T026 — gains `isAvailable` and `isActive` (data-model.md *Frontend runtime
 * shapes*), mapping onto the two columns of the same name on `items`.
 */
export interface Item extends ItemBase {
  /** Bundled, fingerprinted asset URL. Absent for ~1/3 of the set (FR-039). */
  image?: string;

  /**
   * Sold out **today** (FR-022). The card stays on the till, visibly dimmed
   * and not tappable — a cashier who cannot see it would keep looking for it.
   */
  isAvailable: boolean;

  /**
   * On the menu at all (FR-025). Removal is deactivation and nothing is ever
   * deleted, so an inactive item leaves the till while every historical order
   * keeps its own snapshotted name and price (SC-006, SC-015).
   *
   * Two flags rather than one because they answer two different questions and
   * an administrator sets them for different reasons. Collapsing them would
   * make "we ran out of chicken tonight" indistinguishable from "we stopped
   * selling this".
   */
  isActive: boolean;
}
