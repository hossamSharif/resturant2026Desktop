/*
 * T033 — the category tint derivation (FR-010, FR-010a, design decision D2).
 *
 * A category becomes a colour here, and nowhere else.
 *
 * Feature 001 mapped eight seeded slugs onto eight saturated ramp entries and
 * gave everything else a neutral fallback. That worked while the eight were a
 * closed union and stopped working the moment FR-016 let an administrator
 * create categories: every category the client actually makes lands on the
 * fallback, so a real menu renders as one grey plate repeated.
 *
 * Feature 003 replaces the mapping with a derivation. Every category — seeded,
 * created, renamed, reordered — resolves to a member of the pastel tint family,
 * by hashing its own primary key.
 *
 * ---------------------------------------------------------------------------
 * Why derived and not stored
 *
 * Storing the tint would mean a column, a migration, and a changed command
 * signature — all three of which this frontend-only feature forbids (FR-002,
 * FR-003, SC-011). It would also mean a category could be *given the wrong
 * colour* and stay that way.
 *
 * Deriving it costs one property: the derivation must be stable. A cashier
 * learns "grills is the green one" over a week of shifts, and the promise is
 * that adding a category, renaming one, or deactivating one does not re-colour
 * the grid. So the input is the primary key and nothing else — not the name,
 * not the display order, not the position in a sorted list. All three of those
 * change; the key does not.
 *
 * ---------------------------------------------------------------------------
 * Why an in-repo hash
 *
 * FNV-1a, written out below, rather than anything the platform offers. A
 * platform hash is not a specification: `String.prototype.hashCode` does not
 * exist, `crypto.subtle` is async and unusable in a render path, and any
 * engine-provided string hash is free to change between versions. Every one of
 * those would re-colour every till on an update, silently, and the failure
 * would only appear on the machine that updated.
 *
 * FNV-1a is eight lines, has no dependencies, and produces the same answer on
 * every runtime forever. `tests/unit/categoryTint.test.ts` pins the answers so
 * that changing the hash, the modulus, or the family order fails loudly rather
 * than quietly.
 *
 * ---------------------------------------------------------------------------
 * Why this is not "addressed by index"
 *
 * FR-010 bans naming tints `tint-1 … tint-n` and assigning them by a category's
 * position. Both halves matter and this violates neither: the names below are
 * semantic and permanent, and the selection is arithmetic over the KEY rather
 * than over the position. Two categories swapping places in the menu keep their
 * tints; that is precisely the property indexing would destroy.
 */

/**
 * The ordered tint family (contract §1.2).
 *
 * Ordered by hue, and the order is part of the contract: it is the modulus this
 * module hashes into, so re-ordering it re-colours every category on every
 * till. `design/reference/extracted-tokens.json` records the same order under
 * `reference-tint-family`, and `theme.css` defines a `--color-tint-<name>` and
 * a `--color-tint-<name>-ink` for each.
 *
 * Every name is a colour and none of them carries a state meaning. That is the
 * design-plan §1.3 constraint doing its work: assignment is arbitrary with
 * respect to what a category means, so a `red` or a `grey` in this list would
 * make one arbitrary category read as an error and another as disabled.
 */
export const TINT_NAMES = [
  'peach',
  'sand',
  'sage',
  'mint',
  'sky',
  'iris',
  'lavender',
  'rose',
] as const;

export type TintName = (typeof TINT_NAMES)[number];

/** FNV-1a, 32-bit. The offset basis and the prime are the published constants. */
const FNV_OFFSET_BASIS = 0x811c9dc5;
const FNV_PRIME = 0x01000193;

function fnv1a(input: string): number {
  let hash = FNV_OFFSET_BASIS;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    // Multiply in 32-bit space. `Math.imul` rather than `*`, because a plain
    // multiply overflows into a float above 2^53 and silently stops being
    // FNV-1a — which would still look like a hash and would not be one.
    hash = Math.imul(hash, FNV_PRIME);
  }
  // >>> 0 makes it unsigned; the sign bit would otherwise make the modulus
  // negative for roughly half of all keys.
  return hash >>> 0;
}

/**
 * The tint a category shows. Pure, deterministic, and stable across sessions,
 * restarts, and machines (SC-002a).
 *
 * Takes the category's primary key and takes nothing else. The single-parameter
 * signature is deliberate and is asserted by the unit tests: a signature that
 * also accepted a name would let a caller pass one, and the first rename would
 * re-colour the grid.
 */
export function tintForCategory(categoryId: string): TintName {
  return TINT_NAMES[fnv1a(categoryId) % TINT_NAMES.length]!;
}
