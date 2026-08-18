import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { TINT_NAMES } from '../../src/lib/categoryTint';

/*
 * T022 — the contrast contract (FR-014, SC-011, design-plan-003.md §1.2).
 *
 * design-plan-003.md quotes a WCAG ratio beside almost every colour it names.
 * This suite is what makes those numbers true: it re-derives each one from
 * `theme.css` and fails if a value drifts below the floor. **The ratios in the
 * plan are outputs of this file, never assertions in prose** — a figure written
 * by hand beside a colour is a figure that stops being true the first time the
 * colour moves, silently.
 *
 * ---------------------------------------------------------------------------
 * Why this matters MORE under feature 003 than it did under feature 001.
 *
 * Feature 001 invented a high-contrast direction — near-black on off-white,
 * saturated plates with knocked-out bone text — so contrast was never in doubt
 * and this suite mostly guarded margin. Feature 003 adopts a reference whose
 * whole character is SOFT and LOW-CONTRAST: pale tints, a near-white raised
 * plane, grey micro-labels. That is the look, it is the requirement, and it is
 * one careless step from illegible on the hardware this actually runs on — a
 * cheap panel, at arm's length, at an angle, under fluorescent light, in a
 * kitchen.
 *
 * So this is the check that decides whether the redesign can be adopted as
 * drawn. Three of the reference's own colours could not be: `--color-ink-muted`
 * cleared 3.21:1 where the text sits, and `--color-accent` cleared 2.66:1 under
 * the white text the reference puts on it. Both were darkened by the least
 * amount that clears AA, hue and chroma held, and both are recorded as declared
 * divergences in `extracted-tokens.json` with the raw sample kept beside them.
 * This suite is what found them, and it is what will find the next one.
 *
 * Reads `theme.css` as text, like tokens.test.ts, and for the same reason: the
 * stylesheet is the contract and this suite has no DOM.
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

/** CIE L*, the perceptual lightness the tint family's evenness is stated in. */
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
const PRIMARY_TINT = colour('primary-tint');
const ALERT = colour('alert');
const HAIRLINE = colour('hairline');

/** Both grounds. Every ink pairing has to hold on each of them, not on one. */
const GROUNDS: [string, string][] = [
  ['surface', SURFACE],
  ['surface-raised', RAISED],
];

/** WCAG AA at body size. A floor, not a target. */
const AA = 4.5;
/** WCAG AA for large text — the change figure, the section headings. */
const AA_LARGE = 3;

/* ===========================================================================
 * 1 — The core palette on both grounds
 * ======================================================================== */

describe('every ink clears AA on both surfaces', () => {
  it.each(GROUNDS)('--color-ink on --color-%s', (_name, ground) => {
    expect(ratio(INK, ground)).toBeGreaterThanOrEqual(AA);
  });

  it.each(GROUNDS)('--color-ink-muted on --color-%s', (_name, ground) => {
    // The one that failed as sampled. The reference's #8f949d cleared 3.21:1
    // on the raised plane; this is what the correction bought.
    expect(ratio(MUTED, ground)).toBeGreaterThanOrEqual(AA);
  });

  it.each(GROUNDS)('--color-accent as text on --color-%s', (_name, ground) => {
    expect(ratio(ACCENT, ground)).toBeGreaterThanOrEqual(AA);
  });

  it.each(GROUNDS)('--color-alert as text on --color-%s', (_name, ground) => {
    // Voids, a short drawer, a refusal. Being read wrongly here costs money.
    expect(ratio(ALERT, ground)).toBeGreaterThanOrEqual(AA);
  });
});

describe('every filled control clears AA with the text it carries', () => {
  it('knocks white text out of the accent fill', () => {
    // The reference's own pattern: the primary action is white on teal. The
    // sampled teal cleared 2.66:1, which is why --color-accent is darkened.
    expect(ratio(SURFACE, ACCENT)).toBeGreaterThanOrEqual(AA);
  });

  it('knocks white text out of the alert fill', () => {
    expect(ratio(SURFACE, ALERT)).toBeGreaterThanOrEqual(AA);
  });

  it('carries ink, not white, on the primary tint', () => {
    // --color-primary-tint is the active nav item and the active chip fill. It
    // is pale, so it takes dark text; white on it would be unreadable and the
    // figures below say so rather than the comment claiming it.
    expect(ratio(INK, PRIMARY_TINT)).toBeGreaterThanOrEqual(AA);
    expect(ratio(SURFACE, PRIMARY_TINT)).toBeLessThan(AA);
  });

  it('shows the accent-filled count badge against the primary tint', () => {
    /*
     * contract §1.1: the active category chip is FILLED with
     * --color-primary-tint and its count badge turns --color-accent teal. The
     * badge is a teal fill sitting on the mint chip, carrying white digits —
     * so what has to hold is white-on-accent (asserted above) and the badge
     * being visibly a different object from the chip under it.
     *
     * AA_LARGE rather than AA: this is a filled shape against a filled shape,
     * which is the 3:1 non-text floor, not a text pairing.
     */
    expect(ratio(ACCENT, PRIMARY_TINT)).toBeGreaterThanOrEqual(AA_LARGE);
  });

  it('does NOT sanction the muted ink on the primary tint', () => {
    /*
     * --color-ink-muted on --color-primary-tint clears 3.73:1, which is below
     * the body-size floor. The mint is pale and the muted ink is deliberately
     * quiet; the two together are quiet twice.
     *
     * This is written as an assertion rather than as a comment because a
     * limitation nobody can fail is a limitation somebody will walk into. The
     * pairing is not a defect — it is simply not one of the designed pairings,
     * and the active chip carries --color-ink or --color-accent instead. If a
     * future change makes it clear the floor, this test fails and the pairing
     * is re-opened deliberately rather than drifting into use.
     */
    expect(ratio(MUTED, PRIMARY_TINT)).toBeLessThan(AA);
  });
});

/* ===========================================================================
 * 2 — The tint family (design-plan-003.md §1.3)
 * ======================================================================== */

describe('every category tint is legible with its own ink', () => {
  it.each([...TINT_NAMES])('--color-tint-%s clears AA against its paired ink', (name) => {
    expect(
      ratio(colour(`tint-${name}`), colour(`tint-${name}-ink`)),
    ).toBeGreaterThanOrEqual(AA);
  });

  it.each([...TINT_NAMES])('--color-tint-%s takes --color-ink as well', (name) => {
    // The paired ink is the designed pairing, but an item name or a price will
    // land on a tint in --color-ink somewhere. It has to hold there too.
    expect(ratio(colour(`tint-${name}`), INK)).toBeGreaterThanOrEqual(AA);
  });

  it.each([...TINT_NAMES])('--color-tint-%s stays visible against both grounds', (name) => {
    // Not a legibility floor — a tint is a field, not text — but a tint that
    // cannot be told from the surface behind it is a tint that does no work.
    // 1.05 is a deliberately low bar: these ARE pale by design (X-1).
    const tint = colour(`tint-${name}`);
    for (const [, ground] of GROUNDS) {
      expect(ratio(tint, ground)).toBeGreaterThan(1.05);
    }
  });
});

describe('the tint family is evenly weighted, which is what makes arbitrary assignment safe', () => {
  /*
   * design-plan-003.md §1.3: `tintForCategory` assigns arbitrarily with respect
   * to what a category means, so EVERY tint eventually sits behind every kind
   * of category name. A family containing one strong tint and one pale one
   * would make one arbitrary category read as an alert and another as disabled
   * — and which category got which would be a hash result nobody chose.
   *
   * Evenness is therefore a correctness property of the family, not a matter of
   * taste, and it is asserted rather than asserted-in-prose.
   */
  const lightnesses = TINT_NAMES.map((name) => lstar(colour(`tint-${name}`)));

  it('holds every tint within a narrow lightness band', () => {
    const spread = Math.max(...lightnesses) - Math.min(...lightnesses);
    expect(
      spread,
      `tint lightness spans ${spread.toFixed(1)} L* — ` +
        TINT_NAMES.map((n, i) => `${n} ${lightnesses[i]!.toFixed(1)}`).join(', '),
    ).toBeLessThan(4);
  });

  it('keeps every tint in the pale register the reference set', () => {
    for (const [i, name] of TINT_NAMES.entries()) {
      expect(lightnesses[i]!, `${name} is outside the pale register`).toBeGreaterThan(85);
      expect(lightnesses[i]!, `${name} is outside the pale register`).toBeLessThan(95);
    }
  });

  it('gives no two tints the same colour', () => {
    const values = TINT_NAMES.map((name) => colour(`tint-${name}`));
    expect(new Set(values).size).toBe(TINT_NAMES.length);
  });

  it('holds every tint ink within a narrow lightness band too', () => {
    // The inks are derived per tint, so they could drift apart even where the
    // tints do not. A category whose label is visibly darker than its
    // neighbour's reads as emphasis nobody intended.
    const inks = TINT_NAMES.map((name) => lstar(colour(`tint-${name}-ink`)));
    expect(Math.max(...inks) - Math.min(...inks)).toBeLessThan(6);
  });
});

/* ===========================================================================
 * 3 — The two planes, and the hairline that separates them
 * ======================================================================== */

describe('the surface pair reads as two planes without shouting', () => {
  it('keeps the two surfaces a step apart', () => {
    const step = ratio(SURFACE, RAISED);
    expect(step, 'the two surfaces are indistinguishable').toBeGreaterThan(1.01);
    expect(step, 'the two surfaces read as two materials, not one lit twice').toBeLessThan(1.3);
  });

  it('pairs the hairline with the shadow rather than replacing it', () => {
    // The reference has no darker rule anywhere. A hairline that read as a
    // border would be a different design — the separation is carried by the
    // fill step, and this is only the edge on it.
    expect(ratio(HAIRLINE, SURFACE)).toBeLessThan(1.5);
  });

  it('keeps the focus ring on the accent, which clears both grounds', () => {
    // The ring is offset onto the ground rather than the element, so its
    // contrast is predictable wherever it lands (FR-022).
    expect(declaredValue('focus-ring-color')).toBe('var(--color-accent)');
    for (const [, ground] of GROUNDS) {
      expect(ratio(ACCENT, ground)).toBeGreaterThanOrEqual(AA_LARGE);
    }
  });
});

/* ===========================================================================
 * 4 — The figures the plan quotes, emitted as output
 * ======================================================================== */

describe('the derived figures design-plan-003.md §1.2 cites', () => {
  it('reports the palette table', () => {
    // Not an assertion — a printout. These are the numbers the gate 1 critique
    // quotes, and they are produced here so that the critique cites a computed
    // figure rather than a remembered one.
    const table = {
      'ink on surface': ratio(INK, SURFACE).toFixed(2),
      'ink on raised': ratio(INK, RAISED).toFixed(2),
      'ink-muted on surface': ratio(MUTED, SURFACE).toFixed(2),
      'ink-muted on raised': ratio(MUTED, RAISED).toFixed(2),
      'accent on surface': ratio(ACCENT, SURFACE).toFixed(2),
      'white on accent': ratio(SURFACE, ACCENT).toFixed(2),
      'white on alert': ratio(SURFACE, ALERT).toFixed(2),
      'ink on primary-tint': ratio(INK, PRIMARY_TINT).toFixed(2),
      'surface step': ratio(SURFACE, RAISED).toFixed(3),
    };
    expect(table).toMatchInlineSnapshot(`
      {
        "accent on surface": "4.80",
        "ink on primary-tint": "14.76",
        "ink on raised": "18.01",
        "ink on surface": "19.17",
        "ink-muted on raised": "4.55",
        "ink-muted on surface": "4.84",
        "surface step": "1.065",
        "white on accent": "4.80",
        "white on alert": "4.85",
      }
    `);
  });

  it('reports the tint table', () => {
    const table = Object.fromEntries(
      TINT_NAMES.map((name) => [
        name,
        `L* ${lstar(colour(`tint-${name}`)).toFixed(1)} · ` +
          `own ink ${ratio(colour(`tint-${name}`), colour(`tint-${name}-ink`)).toFixed(2)}:1 · ` +
          `--color-ink ${ratio(colour(`tint-${name}`), INK).toFixed(2)}:1`,
      ]),
    );
    expect(table).toMatchInlineSnapshot(`
      {
        "iris": "L* 89.5 · own ink 4.52:1 · --color-ink 14.66:1",
        "lavender": "L* 89.3 · own ink 4.52:1 · --color-ink 14.57:1",
        "mint": "L* 90.4 · own ink 4.58:1 · --color-ink 14.99:1",
        "peach": "L* 89.3 · own ink 4.52:1 · --color-ink 14.58:1",
        "rose": "L* 89.2 · own ink 4.52:1 · --color-ink 14.54:1",
        "sage": "L* 90.2 · own ink 4.56:1 · --color-ink 14.93:1",
        "sand": "L* 89.8 · own ink 4.51:1 · --color-ink 14.76:1",
        "sky": "L* 90.0 · own ink 4.57:1 · --color-ink 14.85:1",
      }
    `);
  });
});
