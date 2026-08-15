import type { Item } from './types';
import { catalogItems } from './catalog';

export { categories } from './catalog';

/*
 * The fixture menu as the application consumes it: `./catalog.ts` with every
 * `imageSlug` resolved to a bundled asset URL.
 *
 * The split exists because the Playwright specs import the catalogue to derive
 * what they expect on screen, and they run outside Vite — so the catalogue
 * must stay free of bundler features and the resolution lives here instead.
 */

/**
 * Bundled image assets. Vite resolves and fingerprints each one; nothing is
 * fetched over a network (Constitution Principle I). Every file is WebP at
 * 400x400 or smaller (Constitution Principle XII).
 */
const IMAGE_URLS = import.meta.glob('./images/*.webp', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;

/**
 * Resolve a bundled image, loudly.
 *
 * A missing asset throws at module load rather than rendering a broken card,
 * because a silently image-less item would quietly change the FR-039 ratio
 * that tests/unit/fixtures.test.ts asserts.
 */
function resolve(slug: string): string {
  const url = IMAGE_URLS[`./images/${slug}.webp`];
  if (url === undefined) {
    throw new Error(
      `Fixture image missing: src/fixtures/images/${slug}.webp. ` +
        `Items without an image must omit imageSlug entirely (FR-039).`,
    );
  }
  return url;
}

/*
 * T026 — `isAvailable` and `isActive` default to true here rather than being
 * written on all 71 catalogue rows.
 *
 * The catalogue is the *menu*, and every item on a menu is by default on sale.
 * Spelling `isAvailable: true` seventy-one times would bury the handful of
 * rows where a fixture deliberately says otherwise, which is exactly what the
 * FR-022 spec needs to be able to find.
 */
export const items: Item[] = catalogItems.map(
  ({ imageSlug, isAvailable, isActive, ...item }) => ({
    ...item,
    isAvailable: isAvailable ?? true,
    isActive: isActive ?? true,
    ...(imageSlug === undefined ? {} : { image: resolve(imageSlug) }),
  }),
);
