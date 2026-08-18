import { readFileSync } from 'node:fs';

import { describe, expect, it, vi } from 'vitest';

import { TINT_NAMES, tintForCategory } from '../../src/lib/categoryTint';
import type { TintName } from '../../src/lib/categoryTint';

/*
 * T021 — the category tint derivation (FR-010, FR-010a, SC-002a).
 *
 * Written BEFORE `src/lib/categoryTint.ts` exists, per Constitution XIV. It is
 * the one new pure function this feature adds, and it is pure for a reason: the
 * tint a category shows is DERIVED at render time from the category's existing
 * primary key. Nothing is persisted, there is no column, no migration, and no
 * command signature changes (FR-002, FR-003).
 *
 * That design buys one property and stakes everything on it: **the same key
 * yields the same tint, always.** A cashier learns "grills is the green one"
 * over a week of shifts. If the derivation depended on creation order, on sort
 * position, or on the category's name, then adding a category, renaming one, or
 * deactivating one would re-colour the whole grid — and the thing the cashier
 * learned would silently become wrong. That is worse than never having had a
 * colour, because they would keep trusting it.
 *
 * So the tests below are not really about a hash function. They are about the
 * four ways that promise can be broken:
 *
 *   1. Non-determinism across runs (a platform hash, a seeded RNG, `Math.random`)
 *   2. Dependence on creation order or sort position
 *   3. Dependence on the category name rather than its key
 *   4. A family that is not actually covered, so most categories share one tint
 */

/** Keys shaped like the ones the application actually holds. */
const REAL_KEYS = [
  'cat-grills',
  'cat-sandwiches',
  'cat-hot-drinks',
  'cat-cold-drinks',
  'cat-desserts',
  'cat-salads',
  'cat-rice',
  'cat-stews',
];

/** A wider spread, for the coverage claim. UUID-shaped, as the client's will be. */
const MANY_KEYS = Array.from(
  { length: 400 },
  (_, i) => `9f8b${(i * 2654435761) % 0xffffffff}-4c1a-11ef-9c3d-${i}`,
);

describe('tintForCategory is pure', () => {
  it('returns the same tint for the same key, every time it is asked', () => {
    for (const key of REAL_KEYS) {
      const first = tintForCategory(key);
      for (let i = 0; i < 50; i++) {
        expect(tintForCategory(key)).toBe(first);
      }
    }
  });

  it('yields the same tint after a fresh import — SC-002a, "across reloads"', async () => {
    const before = REAL_KEYS.map(tintForCategory);
    // A second module instance, exactly as a reload gives. If the derivation
    // held any state — a memo seeded on first call, a counter, a lazily
    // shuffled list — the two instances would disagree here and nowhere else.
    vi.resetModules();
    const reloaded = await import('../../src/lib/categoryTint');
    expect(REAL_KEYS.map(reloaded.tintForCategory)).toEqual(before);
  });

  it('touches nothing outside itself', () => {
    // A pure function has no way to make a second call differ, so interleaving
    // every key with every other key must change nothing.
    const alone = Object.fromEntries(REAL_KEYS.map((k) => [k, tintForCategory(k)]));
    for (const a of REAL_KEYS) {
      for (const b of REAL_KEYS) {
        tintForCategory(b);
        expect(tintForCategory(a)).toBe(alone[a]);
      }
    }
  });
});

describe('the tint depends on the key and on nothing else', () => {
  it('does not depend on creation order', () => {
    const forward = REAL_KEYS.map((k) => [k, tintForCategory(k)] as const);
    const backward = [...REAL_KEYS].reverse().map((k) => [k, tintForCategory(k)] as const);
    expect(new Map(backward)).toEqual(new Map(forward));
  });

  it('does not depend on sort position', () => {
    // Sorted, shuffled deterministically, and reversed: three different
    // positions for every key, one answer each.
    const orders = [
      [...REAL_KEYS].sort(),
      [...REAL_KEYS].sort((a, b) => a.length - b.length || b.localeCompare(a)),
      [...REAL_KEYS].reverse(),
    ];
    const answers = orders.map(
      (order) => new Map(order.map((k) => [k, tintForCategory(k)] as const)),
    );
    expect(answers[1]).toEqual(answers[0]);
    expect(answers[2]).toEqual(answers[0]);
  });

  it('does not depend on the category name — renaming keeps the tint', () => {
    // The function takes a key and only a key. A signature that also accepted a
    // name would let a caller pass one, and the first rename would re-colour
    // the grid. This asserts the shape of the promise, not just its value.
    expect(tintForCategory.length).toBe(1);
  });

  it('gives different keys different tints often enough to be a signal', () => {
    // Eight real categories over eight tints will collide — the birthday
    // problem guarantees it — but they must not all land on one.
    const distinct = new Set(REAL_KEYS.map(tintForCategory));
    expect(distinct.size).toBeGreaterThanOrEqual(4);
  });
});

describe('the family is covered and semantically named', () => {
  it('never returns a name outside the family', () => {
    for (const key of MANY_KEYS) {
      expect(TINT_NAMES).toContain(tintForCategory(key));
    }
  });

  it('reaches every tint in the family over a representative key set', () => {
    const seen = new Set<TintName>(MANY_KEYS.map(tintForCategory));
    const missing = TINT_NAMES.filter((name) => !seen.has(name));
    expect(
      missing,
      `${missing.length} tint(s) unreachable over ${MANY_KEYS.length} keys: ` +
        missing.join(', '),
    ).toEqual([]);
  });

  it('spreads across the family rather than favouring one member', () => {
    const counts = new Map<TintName, number>(TINT_NAMES.map((n) => [n, 0]));
    for (const key of MANY_KEYS) {
      const tint = tintForCategory(key);
      counts.set(tint, counts.get(tint)! + 1);
    }
    const share = [...counts.values()];
    const expected = MANY_KEYS.length / TINT_NAMES.length;
    // Generous bounds: this is a hash, not a shuffle. What it rules out is a
    // derivation that is effectively constant, or one whose modulus is wrong.
    expect(Math.min(...share)).toBeGreaterThan(expected * 0.3);
    expect(Math.max(...share)).toBeLessThan(expected * 2.5);
  });

  it('names every tint semantically, never by index (FR-010)', () => {
    for (const name of TINT_NAMES) {
      expect(name, `${name} is an index, not a semantic name`).not.toMatch(/\d/);
      expect(name).toMatch(/^[a-z]+$/);
    }
  });

  it('names the same family theme.css defines, in the same order', () => {
    // The order is the modulus. A tint added to `theme.css` and not to
    // `TINT_NAMES` is unreachable; one removed from `theme.css` and left here
    // resolves to an undefined custom property and paints nothing. Neither
    // shows up as a type error, so it is asserted.
    const theme = readFileSync(
      new URL('../../src/styles/theme.css', import.meta.url),
      'utf8',
    );
    for (const name of TINT_NAMES) {
      expect(theme, `--color-tint-${name} is not declared in theme.css`).toContain(
        `--color-tint-${name}:`,
      );
      expect(
        theme,
        `--color-tint-${name}-ink is not declared in theme.css`,
      ).toContain(`--color-tint-${name}-ink:`);
    }

    const declared = [...theme.matchAll(/--color-tint-([a-z]+):/g)].map((m) => m[1]);
    expect(
      declared.sort(),
      'theme.css declares a tint the family does not name, or the reverse',
    ).toEqual([...TINT_NAMES].sort());
  });
});

describe('the hash itself is in-repo, not the platform’s', () => {
  it('produces the values recorded here', () => {
    /*
     * FR-010a: an in-repo FNV-1a hash, never a platform hash. The difference
     * only shows up on a different runtime — which is exactly where nobody
     * would look — so the answers are pinned.
     *
     * These are not hand-computed. They were produced by the implementation and
     * frozen, and their job is to fail loudly if the hash, the modulus, or the
     * family ORDER ever changes: any of the three re-colours every category on
     * every till, and none of them looks like a breaking change in a diff.
     */
    expect({
      'cat-grills': tintForCategory('cat-grills'),
      'cat-sandwiches': tintForCategory('cat-sandwiches'),
      'cat-hot-drinks': tintForCategory('cat-hot-drinks'),
      '': tintForCategory(''),
    }).toMatchInlineSnapshot(`
      {
        "": "iris",
        "cat-grills": "rose",
        "cat-hot-drinks": "rose",
        "cat-sandwiches": "rose",
      }
    `);
  });
});
