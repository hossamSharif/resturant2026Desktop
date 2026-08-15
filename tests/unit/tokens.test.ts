import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { SEEDED_CATEGORY_IDS } from '../../src/fixtures/types';

/*
 * T063 — the contract test named in contracts/tokens.md.
 *
 * The category ramp is a contract with every screen built after this one
 * (FR-002a, SC-013a). This suite walks the `CategoryId` union — the type, not a
 * list copied out of the stylesheet — and asserts the ramp answers for every
 * member. Adding a ninth category without adding its two ramp values fails
 * here, at `pnpm test`, rather than as an unresolved `var()` painting a
 * transparent plate in production.
 *
 * It reads theme.css as text rather than through a DOM. There is no DOM in this
 * suite (vitest.config.ts, `environment: 'node'`), and more to the point the
 * stylesheet IS the contract: what matters is that the declaration exists in
 * the single source file, not that some browser happened to cascade it.
 */

const THEME = readFileSync(
  new URL('../../src/styles/theme.css', import.meta.url),
  'utf8',
);

/** `--name: value;` → value, for a custom property declared anywhere in the file. */
function declaredValue(name: string): string | undefined {
  const match = new RegExp(`^\\s*--${name}\\s*:\\s*([^;]+);`, 'm').exec(THEME);
  return match?.[1]?.trim();
}

/** Every `--color-cat-*` key declared in the file, in source order. */
function declaredRampKeys(): string[] {
  return [...THEME.matchAll(/^\s*--color-cat-([a-z0-9-]+)\s*:/gm)].map((m) => m[1]!);
}

const HEX = /^#[0-9a-f]{6}$/i;

describe('the category ramp answers for every CategoryId (FR-002a, SC-013a)', () => {
  it.each([...SEEDED_CATEGORY_IDS])('--color-cat-%s is defined', (id) => {
    const value = declaredValue(`color-cat-${id}`);
    expect(
      value,
      `no --color-cat-${id} in src/styles/theme.css. A category without a ramp ` +
        `value paints an unresolved var(), not someone else's colour — add the ` +
        `token, do not fall back.`,
    ).toBeDefined();
    expect(value).toMatch(HEX);
  });

  it.each([...SEEDED_CATEGORY_IDS])('--color-cat-%s-ink is defined', (id) => {
    const value = declaredValue(`color-cat-${id}-ink`);
    expect(
      value,
      `no --color-cat-${id}-ink. FR-019's image-less card sets a large Arabic ` +
        `name directly on the plate, so the pairing must be a token rather than ` +
        `a per-card judgement.`,
    ).toBeDefined();
    expect(value).toMatch(HEX);
  });
});

describe('the ramp is addressed by name, and its values are distinct', () => {
  it('gives each category its own plate colour', () => {
    const plates = SEEDED_CATEGORY_IDS.map((id) => declaredValue(`color-cat-${id}`));
    // Two categories sharing a plate is the failure this ramp exists to
    // prevent: the colour stops identifying anything the moment it is reused.
    expect(new Set(plates).size).toBe(SEEDED_CATEGORY_IDS.length);
  });

  it('declares no ramp key that is not a CategoryId', () => {
    const keys = declaredRampKeys().filter((k) => !k.endsWith('-ink'));
    // Catches both an orphaned key left behind by a rename and — the rule this
    // is really guarding — an index-named key like `--color-cat-1` (FR-002a).
    expect(keys.sort()).toEqual([...SEEDED_CATEGORY_IDS].sort());
  });

  it('pairs every plate with an ink and nothing else', () => {
    const inks = declaredRampKeys()
      .filter((k) => k.endsWith('-ink'))
      .map((k) => k.slice(0, -'-ink'.length));
    expect(inks.sort()).toEqual([...SEEDED_CATEGORY_IDS].sort());
  });

  it('draws every ink from the core palette rather than inventing one per plate', () => {
    // design-plan.md §1 revision 2: ONE lightness tier, all bone ink. Revision 1
    // ran two tiers with opposite ink; that structure does not survive a light
    // ground, because a bright plate cannot hold an edge against an L* 95.9
    // counter. A second ink value here would mean a plate had been lightened out
    // of the tier — which is the specific way this design collapses into the
    // pastel-chip dashboard it was drawn from (design-plan.md §5).
    const inks = SEEDED_CATEGORY_IDS.map((id) => declaredValue(`color-cat-${id}-ink`));
    expect(new Set(inks).size).toBe(1);
  });
});

describe('the core palette holds at its FR-001 ceiling', () => {
  it('declares between four and six structural colours', () => {
    const structural = [...THEME.matchAll(/^\s*--color-([a-z-]+)\s*:/gm)]
      .map((m) => m[1]!)
      .filter((name) => !name.startsWith('cat-'));
    expect(structural.length).toBeGreaterThanOrEqual(4);
    expect(
      structural.length,
      `six is the ceiling (FR-001). A seventh structural colour is a design ` +
        `failure, not a token addition. Found: ${structural.join(', ')}`,
    ).toBeLessThanOrEqual(6);
  });

  it('names every token contracts/tokens.md promises a consumer', () => {
    const promised = [
      'color-surface',
      'color-surface-raised',
      'color-ink',
      'color-ink-muted',
      'color-accent',
      'color-alert',
      'font-display',
      'font-body',
      'font-numeric',
      'text-tab',
      'text-card-name',
      'text-card-price',
      'text-line',
      'text-line-amount',
      'text-footer-label',
      'text-footer-amount',
      'text-total',
      'text-received',
      'text-change',
      'text-key',
      // Added 2026-08-15 with FR-051, FR-052, FR-054.
      'text-tab-count',
      'text-nav',
      'text-brand',
      'space-1',
      'space-2',
      'space-3',
      'space-4',
      'space-5',
      'space-6',
      'space-7',
      'space-8',
      'size-touch-card',
      'size-touch-action',
      'size-touch-key',
      'size-rail-block',
      'size-panel-inline',
      'size-panel-footer-block',
      'size-payment-block',
      // Added 2026-08-15 with FR-031 (amended), FR-051, FR-052.
      'size-header-block',
      'size-nav-inline',
      'size-change-window-block',
      'size-received-block',
      'size-method-block',
      'size-keypad-float-inline',
      'size-keypad-float-block',
      'motion-confirm',
      'focus-ring-color',
      'focus-ring-width',
      'focus-ring-offset',
    ];
    const missing = promised.filter((name) => declaredValue(name) === undefined);
    expect(missing, `missing from theme.css: ${missing.join(', ')}`).toEqual([]);
  });

  it('keeps --text-change above every other size in the payment area (FR-028)', () => {
    const px = (name: string) => Number.parseInt(declaredValue(name) ?? '', 10);
    // The sizes that actually occur inside [data-region="payment"]. The rendered
    // assertion is tests/e2e/change-prominence.spec.ts; this is the scale's own
    // arithmetic, so a bad token value fails before a browser is started.
    const inPaymentArea = ['text-footer-label', 'text-received', 'text-key'];
    for (const name of inPaymentArea) {
      expect(px('text-change')).toBeGreaterThan(px(name));
    }
  });
});

describe('the frame budget closes exactly (design-plan.md §3 revision 2)', () => {
  const px = (name: string) => Number.parseInt(declaredValue(name) ?? '', 10);

  it('fills the payment block with no slack and no overflow', () => {
    // 24 pad + 100 window + 8 gap + 68 received + 8 gap + 64 method = 272.
    // Asserted here because the payment area is the one region where a few
    // pixels of drift would push the method row out of the panel, and the
    // failure would look like a design choice rather than an arithmetic bug.
    const pad = px('space-4') * 2;
    const gaps = px('space-3') * 2;
    const content =
      px('size-change-window-block') + px('size-received-block') + px('size-method-block');
    expect(pad + gaps + content).toBe(px('size-payment-block'));
  });

  it('fits the screen tracks inside both supported viewports', () => {
    // FR-013 / SC-005: no clipping, no horizontal scroll, at either resolution.
    // The rendered assertion is tests/e2e/viewport-fit.spec.ts; this is the same
    // arithmetic before a browser is started.
    const columns = px('size-nav-inline') + px('size-panel-inline');
    expect(columns).toBeLessThan(1366); // leaves the item grid a real column
    const chrome = px('size-header-block') + px('size-rail-block');
    const panelFixed =
      px('size-panel-title-block') + px('size-panel-footer-block') + px('size-payment-block');
    // At the smaller viewport the line list must still have room for at least
    // two full rows, or the panel stops being a list (design-plan.md §3).
    const lineList = 768 - chrome - panelFixed;
    expect(lineList).toBeGreaterThanOrEqual(px('size-line-block') * 2);
  });

  it('keeps the floating keypad inside its declared box', () => {
    // 4 columns of keys plus padding must not exceed the float width, or the
    // pad clips its own last column (FR-031a).
    expect(px('size-key-inline') * 4).toBeLessThanOrEqual(px('size-keypad-float-inline'));
    expect(px('size-touch-key') * 3).toBeLessThanOrEqual(px('size-keypad-float-block'));
  });

  it('no longer declares --size-payment-row-block', () => {
    // Removed 2026-08-15: the keypad left the flow, so the row it named does
    // not exist. A stale token is a token someone will consume by mistake.
    expect(declaredValue('size-payment-row-block')).toBeUndefined();
  });
});

describe('the touch floors are the ones Constitution Principle XI sets', () => {
  it('holds card, action, and key floors at or above their stated minimums', () => {
    const px = (name: string) => Number.parseInt(declaredValue(name) ?? '', 10);
    // The web's 44px guideline is explicitly insufficient here (FR-006,
    // FR-031a, SC-008). Measured on the rendered screen at T071; asserted
    // against the token values here.
    expect(px('size-touch-card')).toBeGreaterThanOrEqual(90);
    expect(px('size-touch-action')).toBeGreaterThanOrEqual(60);
    expect(px('size-touch-key')).toBeGreaterThanOrEqual(60);
  });
});
