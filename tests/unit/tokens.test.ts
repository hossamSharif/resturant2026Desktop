import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { TINT_NAMES } from '../../src/lib/categoryTint';

/*
 * T023 — the token surface contract (contracts/tokens.md, FR-008, FR-009).
 *
 * Rewritten for feature 003. Feature 001's version asserted that the eight-key
 * category ramp answered for every member of a closed `CategoryId` union; that
 * ramp is gone (FR-010), the union was widened to `string` in feature 002, and
 * the tint is now derived rather than mapped. What replaces it is a stricter
 * claim about the surface as a whole.
 *
 * Three things are asserted here, and they are the three ways this token
 * surface can quietly stop being one:
 *
 *   1. **Provenance.** Every value in `theme.css` has an entry in
 *      `design/reference/extracted-tokens.json`. FR-008 requires values to be
 *      extracted or measured, never estimated, and an instruction cannot
 *      achieve that — "read it from the image" and "guessed it while looking at
 *      the image" produce identical commits. A committed evidence file and a
 *      test that walks it can.
 *
 *   2. **The register split.** A register-varying property must not be lifted
 *      into `@theme`, and a shared token must not be pushed down into a
 *      `[data-register]` block (contract §2). The split IS the contract: get it
 *      wrong and a component inherits a value from the wrong register, which
 *      surfaces as a spacing bug rather than as a missing declaration.
 *
 *   3. **The aliases are aliases.** Every right-hand side in the FR-029
 *      compatibility block is an existing token. A literal there is a second
 *      token system wearing the first one's names.
 *
 * It reads `theme.css` as text rather than through a DOM. There is no DOM in
 * this suite, and more to the point the stylesheet IS the contract: what
 * matters is that the declaration exists in the single source file, not that
 * some browser happened to cascade it.
 */

const THEME = readFileSync(
  new URL('../../src/styles/theme.css', import.meta.url),
  'utf8',
);

const EXTRACTED = JSON.parse(
  readFileSync(
    new URL('../../design/reference/extracted-tokens.json', import.meta.url),
    'utf8',
  ),
) as Record<string, { value: string | number; method: string }>;

/** `--name: value;` → value, for a custom property declared anywhere. */
function declaredValue(name: string): string | undefined {
  const match = new RegExp(`^\\s*--${name}\\s*:\\s*([^;]+);`, 'm').exec(THEME);
  return match?.[1]?.trim();
}

/**
 * Every custom property declared in the file, as `[name, value, block]`.
 *
 * `block` is the selector the declaration sits under, found by walking backwards
 * to the nearest opening brace's selector. That is what makes the register-split
 * assertions possible without a CSS parser: this file's structure is flat and
 * regular by design, and a nested rule would be a finding in itself.
 */
function declarations(): { name: string; value: string; block: string }[] {
  const out: { name: string; value: string; block: string }[] = [];
  let block = '(file)';
  for (const line of THEME.split(/\r?\n/)) {
    const opener = /^([^{}/*][^{}]*)\{\s*$/.exec(line);
    if (opener) block = opener[1]!.trim();
    const declaration = /^\s*(--[a-z0-9-]+)\s*:\s*([^;]+);/i.exec(line);
    if (declaration) {
      out.push({ name: declaration[1]!, value: declaration[2]!.trim(), block });
    }
  }
  return out;
}

const DECLARATIONS = declarations();

/** A declaration whose value is another token, not a value of its own. */
const isAlias = (value: string) => /^var\(--[a-z0-9-]+\)$/i.test(value);

/* ===========================================================================
 * 1 — Provenance (FR-008)
 * ======================================================================== */

describe('every value has extraction evidence behind it (FR-008)', () => {
  /*
   * Aliases are exempt and everything else is not. An alias states no value —
   * `--spacing-5: var(--space-5)` is a name pointing at a name — so there is
   * nothing for a coordinate to be behind. Assertion 3 below is what checks
   * that an alias really is one.
   */
  const valued = DECLARATIONS.filter(
    ({ name, value }) => !isAlias(value) && !name.startsWith('--register-'),
  );

  it('finds at least the whole surface to check, not an accidental handful', () => {
    // A regex that silently stopped matching would make every assertion below
    // vacuously true, which is the failure mode of a text-driven test.
    expect(valued.length).toBeGreaterThan(60);
  });

  it.each(valued.map(({ name, value }) => [name, value]))(
    '%s has an entry in extracted-tokens.json',
    (name, value) => {
      const token = name.replace(/^--/, '');
      const entry = EXTRACTED[token];
      expect(
        entry,
        `${name} is declared in theme.css with no entry in ` +
          `design/reference/extracted-tokens.json. Add its coordinate to ` +
          `scripts/extract-reference-tokens.mjs and re-run pnpm extract:tokens — ` +
          `never type a value into theme.css that the evidence file does not ` +
          `carry (FR-008).`,
      ).toBeDefined();
      expect(
        String(entry!.value).toLowerCase(),
        `${name} is ${value} in theme.css but ${entry!.value} in the evidence file`,
      ).toBe(value.toLowerCase());
    },
  );

  it('states a method for every entry it relies on', () => {
    const silent = Object.entries(EXTRACTED).filter(
      ([, entry]) => !entry.method || entry.method.length < 20,
    );
    expect(
      silent.map(([name]) => name),
      'an entry with no stated method is indistinguishable from a guess',
    ).toEqual([]);
  });
});

/* ===========================================================================
 * 2 — The register split (FR-009, contract §2)
 * ======================================================================== */

describe('the register split is the one the contract states', () => {
  const REGISTER_BLOCKS = ['[data-register="till"]', '[data-register="admin"]'];

  const inRegisterBlocks = DECLARATIONS.filter(({ block }) =>
    REGISTER_BLOCKS.includes(block),
  );
  const inTheme = DECLARATIONS.filter(({ block }) => block === '@theme');

  it('declares both register blocks', () => {
    for (const block of REGISTER_BLOCKS) {
      expect(
        inRegisterBlocks.some((d) => d.block === block),
        `${block} declares nothing`,
      ).toBe(true);
    }
  });

  it('puts no register-varying property in @theme (contract §2)', () => {
    const leaked = inTheme.filter(({ name }) => name.startsWith('--register-'));
    expect(
      leaked.map((d) => d.name),
      'a --register-* property in @theme generates a utility and stops varying',
    ).toEqual([]);
  });

  it('puts no shared token in a [data-register] block (contract §2)', () => {
    const pushedDown = inRegisterBlocks.filter(
      ({ name }) => !name.startsWith('--register-'),
    );
    expect(
      pushedDown.map((d) => d.name),
      'a shared token defined under one register is invisible under the other',
    ).toEqual([]);
  });

  it('defines every register property in BOTH blocks', () => {
    const byBlock = new Map(
      REGISTER_BLOCKS.map((block) => [
        block,
        new Set(
          inRegisterBlocks.filter((d) => d.block === block).map((d) => d.name),
        ),
      ]),
    );
    const all = new Set(inRegisterBlocks.map((d) => d.name));
    for (const property of all) {
      for (const block of REGISTER_BLOCKS) {
        expect(
          byBlock.get(block)!.has(property),
          `${property} is missing from ${block}. A property defined in one ` +
            `block only surfaces as an inherited value from the wrong register.`,
        ).toBe(true);
      }
    }
  });

  it.each(
    [...new Set(DECLARATIONS.filter((d) => d.name.startsWith('--register-')).map((d) => d.name))],
  )('%s matches its evidence entry in both registers', (property) => {
    for (const register of ['till', 'admin'] as const) {
      const declared = inRegisterBlocks.find(
        (d) => d.name === property && d.block === `[data-register="${register}"]`,
      )!;
      const token = `register-${register}-${property.replace('--register-', '')}`;
      expect(EXTRACTED[token], `${token} has no entry in the evidence file`).toBeDefined();
      expect(String(EXTRACTED[token]!.value)).toBe(declared.value);
    }
  });

  /*
   * RULING C changed what this asserts, and the change is deliberate.
   *
   * It used to hold the till register to Constitution XI-a's floors — 90px on
   * a card's shorter side, 60px on a primary action — which were set ABOVE the
   * reference's own figures on the reasoning that a till is touched standing
   * up. Ruling C (`design-plan-003.md`, 2026-08-21) overrides that: where the
   * constitution and `oreder.png` disagree, the reference is the standard.
   *
   * The assertion is updated rather than deleted (FR-032, SC-010). What it
   * holds now is the reference's own density plus the two things that survive
   * the override, because neither is a matter of resemblance:
   *
   *   1. a control is never smaller than the reference's own, so "match the
   *      reference" cannot drift into "shrink until it breaks";
   *   2. the till is never DENSER than administration — the two registers
   *      still have to be distinguishable (FR-016), and the till is the one
   *      touched with a thumb.
   */
  it('holds the till register at the reference density Ruling C sets', () => {
    const of = (register: string, name: string) =>
      Number(
        inRegisterBlocks
          .find((d) => d.name === name && d.block === `[data-register="${register}"]`)!
          .value.replace('px', ''),
      );

    // The reference's own card is 98px on its shorter side and its primary
    // button 36px. Nothing may go below either.
    expect(of('till', '--register-card-min')).toBeGreaterThanOrEqual(70);
    expect(of('till', '--register-button-block')).toBeGreaterThanOrEqual(36);

    // Still the roomier of the two registers, on every axis that has one.
    for (const property of ['--register-button-block', '--register-gutter']) {
      expect(
        of('till', property),
        `${property} makes the till denser than administration`,
      ).toBeGreaterThanOrEqual(of('admin', property));
    }
  });

  it('keeps the admin register denser than the till one (FR-016)', () => {
    const of = (register: string, name: string) =>
      Number(
        inRegisterBlocks
          .find((d) => d.name === name && d.block === `[data-register="${register}"]`)!
          .value.replace('px', ''),
      );
    for (const property of ['--register-button-block', '--register-gutter']) {
      expect(
        of('admin', property),
        `${property} is not denser in the admin register`,
      ).toBeLessThan(of('till', property));
    }
  });
});

/* ===========================================================================
 * 3 — The compatibility aliases (FR-029, contract §3)
 * ======================================================================== */

describe('the third-party aliases are aliases, never definitions', () => {
  const ALIASES = ['background', 'foreground', 'card', 'primary', 'muted', 'radius'];

  it.each(ALIASES)('--%s is declared', (name) => {
    expect(declaredValue(name), `--${name} is not declared`).toBeDefined();
  });

  it.each(ALIASES)('--%s points at a token rather than holding a literal', (name) => {
    const value = declaredValue(name)!;
    expect(
      isAlias(value),
      `--${name}: ${value} — a literal here is a second token system (FR-029)`,
    ).toBe(true);
  });

  it.each(ALIASES)('--%s points at a token that exists', (name) => {
    const target = /^var\((--[a-z0-9-]+)\)$/i.exec(declaredValue(name)!)![1]!;
    expect(
      declaredValue(target.replace(/^--/, '')),
      `--${name} points at ${target}, which is not declared`,
    ).toBeDefined();
  });
});

/* ===========================================================================
 * 4 — The surface the contract promises a consumer
 * ======================================================================== */

describe('the token surface names everything contracts/tokens.md promises', () => {
  const REQUIRED = [
    // §1.1 core palette
    'color-surface',
    'color-surface-raised',
    'color-ink',
    'color-ink-muted',
    'color-accent',
    'color-primary-tint',
    'color-alert',
    'color-hairline',
    // §1.3 radius
    'radius-card',
    'radius-control',
    'radius-pill',
    // §1.4 elevation
    'shadow-soft',
    'shadow-soft-lg',
    // §1.5 type
    'font-display',
    'font-body',
    'font-numeric',
    // §1.7 focus
    'focus-ring-color',
    'focus-ring-width',
    'focus-ring-offset',
    // §1.8 print — unchanged by this feature
    'print-paper',
    'print-ink',
  ];

  it.each(REQUIRED)('--%s is declared', (name) => {
    expect(declaredValue(name), `--${name} is missing`).toBeDefined();
  });

  it('pairs every tint with its own ink (contract §1.2)', () => {
    for (const tint of TINT_NAMES) {
      expect(declaredValue(`color-tint-${tint}`)).toBeDefined();
      expect(declaredValue(`color-tint-${tint}-ink`)).toBeDefined();
    }
  });

  it('declares no category tint outside the family', () => {
    const declared = [...THEME.matchAll(/^\s*--color-tint-([a-z]+)\s*:/gm)].map(
      (m) => m[1]!,
    );
    expect(declared.sort()).toEqual([...TINT_NAMES].sort());
  });

  it('leaves feature 001’s saturated ramp behind entirely (FR-010)', () => {
    // The ramp is replaced, not supplemented. Two colour systems for one job is
    // how the tint a category shows becomes a question of which file you read.
    expect(
      [...THEME.matchAll(/--color-cat-[a-z0-9-]+/g)].map((m) => m[0]),
      'feature 001 ramp tokens are still declared',
    ).toEqual([]);
  });

  it('keeps elevation to exactly two tokens, one of them a size of the other', () => {
    const shadows = DECLARATIONS.filter(({ name }) => name.startsWith('--shadow'));
    expect(shadows.map((s) => s.name).sort()).toEqual([
      '--shadow-soft',
      '--shadow-soft-lg',
    ]);
    // The larger one is a SIZE of the same shadow, not a second elevation
    // level, so its alphas stay in the same register rather than stepping up.
    const alphaOf = (value: string) =>
      [...value.matchAll(/\/\s*([\d.]+)\)/g)].map((m) => Number(m[1]));
    const small = Math.max(...alphaOf(declaredValue('shadow-soft')!));
    const large = Math.max(...alphaOf(declaredValue('shadow-soft-lg')!));
    expect(large / small).toBeLessThanOrEqual(2);
  });

  it('retires the global "no radius, no shadow" rules feature 001 set', () => {
    // Either rule surviving would make --radius-card and --shadow-soft tokens
    // that silently do nothing, which is worse than not having them.
    expect(THEME).not.toMatch(/border-radius:\s*0\s*;/);
    expect(THEME).not.toMatch(/box-shadow:\s*none\s*;/);
  });
});

/* ===========================================================================
 * 5 — Arithmetic the frame depends on
 * ======================================================================== */

const px = (name: string) => Number(declaredValue(name)!.replace('px', ''));

describe('the frame budget still closes exactly', () => {
  it('fills the payment block with no slack and no overflow', () => {
    /*
     * THREE rows: [received | change], the methods, and the settle action.
     *
     * The received field and the change window SHARE the first row rather than
     * taking one each — they answer one question between them and reading them
     * meant travelling down the panel to compare two figures. So the received
     * block no longer appears in this sum at all: it is beside the window, not
     * under it, and the row is the window's height.
     *
     * 24 pad + 64 + 8 gap + 40 + 8 gap + 44 = 188
     */
    const parts =
      px('size-change-window-block') + px('size-method-block') + px('size-commit-block');
    expect(parts + 24 + 8 + 8).toBe(px('size-payment-block'));

    // The two halves of the first row are the same height, or the row is two
    // boxes rather than one band.
    expect(px('size-received-block')).toBeLessThanOrEqual(
      px('size-change-window-block'),
    );
  });

  it('fits the screen tracks inside both supported viewports', () => {
    const block = px('size-header-block') + px('size-rail-block');
    expect(block).toBeLessThan(768);
    const inline = px('size-nav-inline') + px('size-panel-inline');
    expect(inline).toBeLessThan(1366);
  });

  it('keeps the floating keypad inside its declared box', () => {
    expect(px('size-keypad-inline')).toBeLessThan(px('size-keypad-float-inline'));
  });
});

describe('the touch floors are the ones Ruling C sets', () => {
  /*
   * Constitution XI's figures were 90 / 60 / 60. Ruling C replaces the first
   * two with the reference's own density; the third is deliberately NOT
   * replaced, and the reason is worth stating because it is the only place the
   * override stops.
   *
   * The money keypad is not a matter of resemblance. Every other control here
   * nudges something already on screen and a mis-tap is visible and instantly
   * undone; a mis-keyed digit is a wrong amount of money taken from a customer,
   * and it looks exactly like a right one. So the pad keeps a real touch
   * target while everything around it comes down to the reference.
   */
  it('holds the card and action floors at the reference density', () => {
    expect(px('size-touch-card')).toBeGreaterThanOrEqual(70);
    expect(px('size-touch-action')).toBeGreaterThanOrEqual(36);
  });

  it('keeps the money keypad at a genuine touch target', () => {
    expect(px('size-touch-key')).toBeGreaterThanOrEqual(56);
    // And larger than everything the override brought down, so the one control
    // that must not be mis-tapped is also the largest.
    expect(px('size-touch-key')).toBeGreaterThan(px('size-touch-action'));
    expect(px('size-touch-key')).toBeGreaterThan(px('size-touch-step'));
  });

  it('keeps the small glyph controls below the action floor, on purpose', () => {
    // If these ever met the action floor the card would be back at 264px tall
    // and the whole rescale would have quietly undone itself.
    expect(px('size-touch-step')).toBeLessThan(px('size-touch-action'));
  });
});

describe('the type scale keeps its one structural claim', () => {
  it('keeps --text-change above every other size in the payment area (FR-028)', () => {
    const change = px('text-change');
    for (const other of ['text-received', 'text-key', 'text-footer-label', 'text-total']) {
      expect(change, `--text-change is not above --${other}`).toBeGreaterThan(px(other));
    }
  });
});
