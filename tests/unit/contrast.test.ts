import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { SEEDED_CATEGORY_IDS } from '../../src/fixtures/types';

/*
 * The contrast contract (FR-049, SC-011, contracts/tokens.md).
 *
 * design-plan.md quotes a WCAG ratio beside almost every colour it names. This
 * suite is what makes those numbers true: it re-derives each one from
 * theme.css and fails if a value drifts below the floor the plan claimed for
 * it. The ratios in the plan are outputs of this file, not assertions in prose.
 *
 * Why it matters more here than on a web page: FR-049 asks for legibility at
 * arm's length, at an angle, under fluorescent light, on a cheap low-contrast
 * panel. None of that is measurable in CI. What IS measurable is the headroom
 * above AA, so the floors below are deliberately set above AA where the design
 * claims margin — the margin is the requirement.
 *
 * Reads theme.css as text, like tokens.test.ts, and for the same reason: the
 * stylesheet is the contract, and this suite has no DOM.
 */

const THEME = readFileSync(
  new URL('../../src/styles/theme.css', import.meta.url),
  'utf8',
);

function declaredValue(name: string): string {
  const match = new RegExp(`^\\s*--${name}\\s*:\\s*([^;]+);`, 'm').exec(THEME);
  const value = match?.[1]?.trim();
  if (value === undefined) {
    throw new Error(`--${name} is not declared in src/styles/theme.css`);
  }
  return value;
}

/** sRGB channels 0..1 from a `#rrggbb` literal. */
function channels(hex: string): [number, number, number] {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) {
    throw new Error(`not a six-digit hex colour: ${hex}`);
  }
  return [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255) as [
    number,
    number,
    number,
  ];
}

/** WCAG 2.1 relative luminance. */
function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((c) =>
    c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
  ) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2.1 contrast ratio, order-independent. */
function ratio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** CIE L*, the perceptual lightness the plan's ramp ladder is expressed in. */
function lstar(hex: string): number {
  const y = luminance(hex);
  return y <= 216 / 24389 ? y * (24389 / 27) : Math.cbrt(y) * 116 - 16;
}

const colour = (name: string) => declaredValue(`color-${name}`);

const SURFACE = colour('surface');
const RAISED = colour('surface-raised');
const INK = colour('ink');
const MUTED = colour('ink-muted');
const ACCENT = colour('accent');
const ALERT = colour('alert');

/** WCAG AA floors. */
const AA_TEXT = 4.5;
const AA_NON_TEXT = 3;

describe('the core palette clears its floors on both surfaces', () => {
  it.each([
    ['surface', SURFACE],
    ['surface-raised', RAISED],
  ])('primary ink is legible with margin on %s', (_name, ground) => {
    // The plan claims ~3x the AA floor rather than AA itself, because FR-049's
    // cheap-panel bar is a headroom requirement, not a ratio requirement.
    expect(ratio(INK, ground)).toBeGreaterThanOrEqual(12);
  });

  it.each([
    ['surface', SURFACE],
    ['surface-raised', RAISED],
  ])('muted ink clears AA body text on %s', (_name, ground) => {
    expect(ratio(MUTED, ground)).toBeGreaterThanOrEqual(AA_TEXT);
  });

  it.each([
    ['surface', SURFACE],
    ['surface-raised', RAISED],
  ])('the focus ring is visible on %s', (_name, ground) => {
    // FR-033: the ring lands on a surface, never on a plate, because
    // outline-offset puts it outside the element it rings.
    expect(ratio(ACCENT, ground)).toBeGreaterThanOrEqual(AA_NON_TEXT);
  });

  it('knocks the change figure out of the underpayment fill', () => {
    // FR-030: on underpayment the whole window fills with --color-alert and the
    // figure is knocked out in --color-surface. That pairing is the one place
    // two non-ink colours meet as text and ground.
    expect(ratio(SURFACE, ALERT)).toBeGreaterThanOrEqual(AA_TEXT);
  });

  it('shows the change window as a recession rather than a tint', () => {
    // design-plan.md §4: the window is an aperture cut through the slab. On a
    // light ground that is a large step, and the size of the step is the whole
    // reason the signature element reads from across the room.
    expect(ratio(INK, RAISED)).toBeGreaterThanOrEqual(12);
  });

  it('keeps the two surfaces a step apart without a luminance jump', () => {
    // Small on purpose (design-plan.md §1): a large jump would make the panel
    // compete with the category plates for attention.
    const step = ratio(RAISED, SURFACE);
    expect(step).toBeGreaterThan(1);
    expect(step).toBeLessThan(1.35);
  });

  it('keeps the counter cool rather than cream (FR-044 default #1)', () => {
    // The separation from cream-and-terracotta is narrow and load-bearing, so
    // it is asserted rather than trusted: the ground's blue channel must not
    // fall below its red channel, which is what warming toward cream does.
    const [r, , b] = channels(SURFACE);
    expect(b).toBeGreaterThanOrEqual(r);
  });
});

describe('every category plate is legible against its ink and its ground', () => {
  it.each([...SEEDED_CATEGORY_IDS])('%s clears AA against its own ink', (id) => {
    const plate = colour(`cat-${id}`);
    const ink = colour(`cat-${id}-ink`);
    // The image-less card (FR-019) sets a large Arabic name directly on the
    // plate, so this pairing carries real text, not decoration.
    expect(ratio(plate, ink)).toBeGreaterThanOrEqual(AA_TEXT);
  });

  it.each([...SEEDED_CATEGORY_IDS])('%s holds an edge against the counter', (id) => {
    // Revision 2's replacement for the lost two-tier cue: on a light ground
    // every plate separates hard from the ground, so the boundary between two
    // adjacent plates is legible even when their hues are close. A plate that
    // drifts light enough to fail this has become a pastel chip, which is the
    // named failure mode in design-plan.md §5.
    expect(ratio(colour(`cat-${id}`), SURFACE)).toBeGreaterThanOrEqual(AA_TEXT);
  });
});

describe('the ramp stays a laddered set of distinct saturated fields', () => {
  const plates = SEEDED_CATEGORY_IDS.map((id) => ({ id, hex: colour(`cat-${id}`) }));

  it('gives no two plates the same lightness', () => {
    // Hue alone fails first under a bad viewing angle and under red-green
    // colour vision deficiency, so lightness must carry a share. This is the
    // weakest claim in revision 2 and it is asserted at its actual value
    // rather than at an aspirational one — see design-plan.md §5.1.
    const sorted = [...plates].sort((a, b) => lstar(a.hex) - lstar(b.hex));
    for (let i = 1; i < sorted.length; i += 1) {
      const gap = lstar(sorted[i]!.hex) - lstar(sorted[i - 1]!.hex);
      expect(gap, `${sorted[i - 1]!.id} and ${sorted[i]!.id} share a lightness`).toBeGreaterThan(0);
    }
  });

  it('keeps every plate inside the single dark tier', () => {
    // Bounded below by chroma collapse and above by the bone-ink floor. A plate
    // outside this band is either mud or a tint.
    for (const { id, hex } of plates) {
      const l = lstar(hex);
      expect(l, `${id} is too dark to read as a lit plate`).toBeGreaterThan(25);
      expect(l, `${id} has lightened into a tint`).toBeLessThan(55);
    }
  });

  it('keeps the accent hue out of the ramp (the reserved band)', () => {
    // design-plan.md §1: 170-190 deg belongs to --color-accent, so the accent
    // can never be mistaken for a category.
    const hue = (hex: string) => {
      const [r, g, b] = channels(hex);
      const max = Math.max(r, g, b);
      const delta = max - Math.min(r, g, b);
      if (delta === 0) return 0;
      const sector =
        max === r ? ((g - b) / delta) % 6 : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
      return ((sector * 60) % 360 + 360) % 360;
    };
    expect(hue(ACCENT)).toBeGreaterThanOrEqual(170);
    expect(hue(ACCENT)).toBeLessThanOrEqual(190);
    for (const { id, hex } of plates) {
      const h = hue(hex);
      expect(h < 170 || h > 190, `${id} sits in the reserved accent hue band`).toBe(true);
    }
  });
});
