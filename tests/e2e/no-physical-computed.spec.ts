import { expect, test } from '@playwright/test';

import { SCREENS, openScreen } from './helpers/screens';

/*
 * T018 — zero physical directional properties on the RENDERED page (SC-003).
 *
 * SC-003 is verified by two separate assertions, on purpose, and this is the
 * second one. The first is the source check: ESLint fails the build on
 * `marginLeft` or `padding-right` in a component, and `check-tokens.mjs` fails
 * it on the same in a stylesheet. Both read text.
 *
 * Text is not what the cashier sees. Three ways a physical property reaches the
 * screen without ever appearing as a literal the source check could match:
 *
 *   1. A value assembled at runtime. `style={{ [side]: offset }}` where `side`
 *      came from a variable is a physical property to the browser and a
 *      computed member expression to the linter.
 *   2. A user-agent default. A `<ul>` arrives with `padding-left`, a `<fieldset>`
 *      with `margin-inline` that is really two physical values, a `<button>`
 *      with an alignment nobody wrote down. None of these are in `src/`.
 *   3. A third party. Any primitive library adopted under FR-028 ships its own
 *      stylesheet, and that stylesheet is not scanned by anything above.
 *
 * So this reads `getComputedStyle` on every element of every registered screen
 * and asserts the physical members are all at their initial values. A logical
 * property RESOLVES to a physical one — `margin-inline-start` under RTL becomes
 * a computed `margin-right` — so the test cannot simply ban a non-zero computed
 * physical value. What it bans is the ASYMMETRY that only an authored physical
 * property produces on a mirrored layout, plus the inset properties, which have
 * no logical resolution that lands on `left`/`right` at all when the logical
 * form was used.
 *
 * `rtl-logical.spec.ts` already asserts the inset half. This spec is the wider
 * scan: every element, every physical member, on every screen in the registry.
 */

/**
 * Properties whose computed value is authored-physical or nothing.
 *
 * `float`, `clear`, and `text-align: left|right` have no logical resolution:
 * a logical author writes `text-align: start`, which computes to `start` and
 * not to `right`. So any element computing one of these physical keywords was
 * authored physically.
 */
const PHYSICAL_KEYWORDS: Record<string, string[]> = {
  float: ['left', 'right'],
  clear: ['left', 'right'],
  textAlign: ['left', 'right'],
};

/**
 * Inset pairs. `inset-inline-start` under RTL computes onto `right`, so a
 * non-`auto` `left` on a positioned element is the authored-physical case —
 * except where BOTH are set, which is a stretched box and legitimate.
 */
const INSET_PAIRS: [string, string][] = [
  ['left', 'right'],
  ['scrollMarginLeft', 'scrollMarginRight'],
  ['scrollPaddingLeft', 'scrollPaddingRight'],
];

for (const screen of SCREENS) {
  test(`${screen.id} — no computed physical directional property`, async ({ page }) => {
    await openScreen(page, screen);

    const findings = await page.locator('*').evaluateAll(
      (els, { keywords, pairs }) => {
        const out: { tag: string; label: string; property: string; value: string }[] =
          [];

        const label = (el: Element) =>
          el.getAttribute('data-region') ??
          el.getAttribute('data-screen') ??
          el.getAttribute('data-control') ??
          el.getAttribute('data-action') ??
          el.getAttribute('data-figure') ??
          '(unlabelled)';

        for (const el of els) {
          const style = getComputedStyle(el);
          if (style.display === 'none' || style.visibility === 'hidden') continue;

          for (const [property, banned] of Object.entries(keywords)) {
            const value = style[property as keyof CSSStyleDeclaration] as string;
            if (banned.includes(value)) {
              out.push({ tag: el.tagName, label: label(el), property, value });
            }
          }

          // Only a positioned box has meaningful insets; on a static box the
          // computed value is `auto` regardless of what was authored.
          if (style.position !== 'static') {
            for (const [start, end] of pairs) {
              const a = style[start as keyof CSSStyleDeclaration] as string;
              const b = style[end as keyof CSSStyleDeclaration] as string;
              if (a === 'auto' || b !== 'auto') continue;
              // `left` set, `right` auto: under RTL, `inset-inline-start`
              // resolves onto `right`, so this one was authored physically.
              out.push({ tag: el.tagName, label: label(el), property: start, value: a });
            }
          }
        }
        return out;
      },
      { keywords: PHYSICAL_KEYWORDS, pairs: INSET_PAIRS },
    );

    expect(
      findings,
      `${screen.id}: ${findings.length} computed physical propert(ies) — ` +
        findings
          .map((f) => `${f.tag}[${f.label}] ${f.property}: ${f.value}`)
          .join('; '),
    ).toEqual([]);
  });
}
