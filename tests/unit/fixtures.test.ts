import { describe, expect, it } from 'vitest';

import { SEEDED_CATEGORY_IDS } from '../../src/fixtures/types';
import { categories, items } from '../../src/fixtures/menu';

/*
 * T031 — written BEFORE src/fixtures/menu.ts exists.
 *
 * Every constraint in data-model.md is asserted here rather than left to
 * inspection. The fixture set is not decoration: it is the input that makes the
 * layout requirements testable at all. A fixture set that quietly loses its
 * twenty-item category stops testing FR-042 without anyone noticing, which is
 * why these are assertions and not a checklist.
 */

const ARABIC_INDIC_DIGIT = /[٠-٩]/;

/** Card inner width at 1366 is ~157px; --text-card-name is 24px Reem Kufi.
 *  Measured at T019: ~21 Arabic characters fill two lines, ~30 overflow three
 *  and must truncate. These are the thresholds, expressed as what they mean. */
const WRAPS_TO_TWO_LINES = 20;
const REQUIRES_TRUNCATION = 30;

/**
 * A five-digit total is >= 10,000 pounds.
 *
 * T012 — corrected for the minor-unit change (plan.md Deviation 1, FR-093a).
 * Under feature 001 the minor unit was a piastre and this read `1_000_000`;
 * one minor unit is now one whole pound, so the same requirement is `10_000`.
 * Left uncorrected, this assertion would pass against fixture prices a hundred
 * times too large and SC-010's five-digit rendering case would silently stop
 * being set up at all.
 */
const FIVE_DIGIT_MINOR = 10_000;

describe('categories', () => {
  it('has eight categories — the binding case for SC-005a (FR-038)', () => {
    // 6-8 is the stated range. Eight is used because eight is the case the tab
    // band has to survive, and an untested binding case is an untested rule.
    expect(categories).toHaveLength(8);
  });

  it('covers every CategoryId exactly once', () => {
    const ids = categories.map((c) => c.id).sort();
    expect(ids).toEqual([...SEEDED_CATEGORY_IDS].sort());
  });

  it('has a contiguous 1..8 display order', () => {
    const orders = categories.map((c) => c.order).sort((a, b) => a - b);
    expect(orders).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('carries a non-empty Arabic name on every category', () => {
    for (const c of categories) {
      expect(c.name.trim().length).toBeGreaterThan(0);
      expect(c.name).toMatch(/\p{Script=Arabic}/u);
    }
  });

  it('has no colour field — the ramp lives in the token layer (FR-007)', () => {
    // A `color` on the category object would be a second source of truth and a
    // direct FR-007 violation. The ramp is keyed by id in theme.css.
    for (const c of categories) {
      expect(Object.keys(c).sort()).toEqual(['id', 'name', 'order']);
    }
  });
});

describe('items', () => {
  const byCategory = (id: string) => items.filter((i) => i.categoryId === id);

  it('has exactly one category with three items (FR-038)', () => {
    const threes = SEEDED_CATEGORY_IDS.filter((id) => byCategory(id).length === 3);
    expect(threes).toHaveLength(1);
  });

  it('has exactly one category with more than twenty items (FR-038)', () => {
    const many = SEEDED_CATEGORY_IDS.filter((id) => byCategory(id).length > 20);
    expect(many).toHaveLength(1);
  });

  it('overflows the item grid at 1920x1080 (FR-042)', () => {
    // 6 columns, ~4.5 card rows visible at 1080. A category must exceed 27
    // items for the grid to actually scroll at the larger viewport, otherwise
    // FR-020's independent scroll container is never exercised there.
    const largest = Math.max(...SEEDED_CATEGORY_IDS.map((id) => byCategory(id).length));
    expect(largest).toBeGreaterThan(27);
  });

  it('leaves roughly a third of items without an image (FR-039)', () => {
    const without = items.filter((i) => i.image === undefined).length;
    const share = without / items.length;
    expect(share).toBeGreaterThan(0.28);
    expect(share).toBeLessThan(0.42);
  });

  it('spreads the image-less items across every category', () => {
    // If they clustered in one category, the designed no-image plate (FR-019)
    // would go untested in seven of the eight ramp colours.
    for (const id of SEEDED_CATEGORY_IDS) {
      const withoutImage = byCategory(id).filter((i) => i.image === undefined);
      expect(withoutImage.length).toBeGreaterThan(0);
    }
  });

  it('has at least one name that wraps to two lines (FR-040)', () => {
    expect(items.some((i) => i.name.length >= WRAPS_TO_TWO_LINES)).toBe(true);
  });

  it('has at least one name that requires truncation (FR-040)', () => {
    expect(items.some((i) => i.name.length >= REQUIRES_TRUNCATION)).toBe(true);
  });

  it('prices every item in positive integer minor units', () => {
    for (const i of items) {
      expect(Number.isInteger(i.priceMinor)).toBe(true);
      expect(i.priceMinor).toBeGreaterThan(0);
    }
  });

  it('can produce a five-digit total and a five-digit change (FR-041)', () => {
    // A handful of the dearest items must reach five digits, or SC-010 — the
    // five-digit rendering test — cannot be set up at all.
    const dearest = [...items].sort((a, b) => b.priceMinor - a.priceMinor);
    const topFive = dearest.slice(0, 5).reduce((sum, i) => sum + i.priceMinor, 0);
    expect(topFive).toBeGreaterThanOrEqual(FIVE_DIGIT_MINOR);
  });

  it('has a unique id on every item', () => {
    expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
  });

  it('assigns every item to a real category', () => {
    for (const i of items) {
      expect(SEEDED_CATEGORY_IDS).toContain(i.categoryId);
    }
  });

  it('carries real Arabic content, not placeholder text (FR-037)', () => {
    for (const i of items) {
      expect(i.name).toMatch(/\p{Script=Arabic}/u);
      expect(i.name).not.toMatch(/lorem|ipsum|placeholder|todo|item \d/i);
    }
  });
});

describe('Western Arabic digits only (FR-005a, SC-006)', () => {
  it('has zero Arabic-Indic digit codepoints in any fixture string field', () => {
    const offenders: string[] = [];
    for (const c of categories) {
      if (ARABIC_INDIC_DIGIT.test(c.id) || ARABIC_INDIC_DIGIT.test(c.name)) {
        offenders.push(c.name);
      }
    }
    for (const i of items) {
      for (const field of [i.id, i.name, i.image ?? '']) {
        if (ARABIC_INDIC_DIGIT.test(field)) offenders.push(field);
      }
    }
    expect(offenders).toEqual([]);
  });
});
