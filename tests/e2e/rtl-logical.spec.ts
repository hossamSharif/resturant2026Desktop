import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

import { SCREENS, openScreen } from './helpers/screens';

/*
 * T234 — the RTL audit, rendered (Constitution Principle X, FR-011).
 *
 * `token-system/no-physical-direction` already fails the build on `ml-4`,
 * `padding-left`, or `marginRight` in source. That rule reads text; it cannot
 * see what the browser actually laid out. Three failures get past it, and all
 * three are the ones that reach the cashier:
 *
 *   1. `dir` lost. A subtree that renders LTR because something dropped the
 *      attribute or a component set `direction: ltr` on a container rather than
 *      on the one figure that needed it. Every glyph is correct; the reading
 *      order is mirrored.
 *   2. Asymmetry the lint cannot compute. A logical property whose value came
 *      from the wrong side still produces a slab crowded against one edge — and
 *      `me-8 ms-0` is perfectly legal to the rule and wrong on the screen.
 *   3. A physical property arriving from a third party — a browser default, a
 *      user-agent stylesheet, an inline style built at runtime from a string the
 *      rule never saw as a literal.
 *
 * So this asserts the rendered facts: the document runs RTL, every screen's
 * content runs RTL with the documented exceptions, the inline-start edge is
 * where RTL puts it, and no computed box carries a physical inset the logical
 * one should have set.
 */

/*
 * T017 (feature 003, FR-018, SC-014) — the list is now THREE, and one of them
 * is a component rather than a shape.
 *
 * Feature 002's version allowed any `<bdi>` and any `[data-figure][dir="ltr"]`.
 * That was a shape, not a mechanism: every call site was free to hand-write its
 * own `<bdi dir="ltr" className="font-numeric tabular-nums">`, and fifteen of
 * them did. FR-018 asks for ONE LTR-isolating primitive, so the selector now
 * names the primitive's own marker and nothing that merely resembles it.
 *
 * 1. `[data-ltr]` — the marker stamped by `<Ltr>` in `src/components/Amount.tsx`
 *    and by nothing else. It is the single mechanism for an isolated
 *    left-to-right run: amounts, times, counts, reference numbers, paths.
 *
 *    `<bdi>` remains the element it renders, and for the right reason — its
 *    whole purpose is bidirectional ISOLATION, so a numeral inside one cannot
 *    reorder the Arabic around it and the Arabic outside cannot reorder the
 *    numeral. A `<span dir="ltr">` gets the direction without the isolation,
 *    and a `direction: ltr` on a container that also holds a label reverses the
 *    label. But the ELEMENT is no longer what this spec accepts. A raw
 *    `<bdi dir="ltr">` written at a call site now fails here, which is what
 *    makes the primitive single rather than merely recommended.
 *
 * 2. `[data-region="keypad"]` — a digit GRID, not a numeral run.
 *    `7 8 9 / 4 5 6 / 1 2 3 / 0` is read left-to-right by everybody who has ever
 *    used a phone or a calculator, including in Arabic. Mirroring it would put
 *    `9 8 7` under the reader's thumb, which is a mis-key waiting to happen on
 *    a device where the whole point is speed. `src/components/Keypad.tsx` says
 *    so at its declaration.
 *
 * 3. `[data-region="pin"]` — the PIN squares, which fill left-to-right because
 *    they stand for the digits being keyed and those are entered LTR. Also a
 *    layout rather than a run.
 *
 * Both grids are part of the layer 1 test contract, and neither is a text run
 * the primitive could own. Anything else running LTR is the mirror-image bug
 * this test exists to catch.
 */
const LTR_ALLOWED = '[data-ltr], [data-region="keypad"], [data-region="pin"]';

test('the document itself runs RTL', async ({ page }) => {
  await openScreen(page, SCREENS[0]!);
  const root = await page.evaluate(() => ({
    dir: document.documentElement.getAttribute('dir'),
    lang: document.documentElement.getAttribute('lang'),
    direction: getComputedStyle(document.documentElement).direction,
    bodyDirection: getComputedStyle(document.body).direction,
  }));
  expect(root.direction, 'the root element does not compute to rtl').toBe('rtl');
  expect(root.bodyDirection, 'the body does not compute to rtl').toBe('rtl');
  expect(root.dir, 'the root has no dir attribute').toBe('rtl');
  expect(root.lang, 'the root does not declare Arabic').toBe('ar');
});

for (const screen of SCREENS) {
  test(`${screen.id} — nothing runs LTR but the sanctioned islands`, async ({ page }) => {
    await openScreen(page, screen);

    const ltr = await page.locator('*').evaluateAll((els, allowed) => {
      const out: { tag: string; label: string; text: string }[] = [];
      for (const el of els) {
        const style = getComputedStyle(el);
        if (style.direction !== 'ltr') continue;
        if (style.visibility === 'hidden' || style.display === 'none') continue;
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;

        // One of the four sanctioned islands, or anything inside one — the
        // span holding the currency marker beside a total, or a key inside the
        // pad, inherits its island's direction and is not a separate finding.
        if (el.matches(allowed) || el.closest(allowed)) continue;
        // A canvas has no text direction to get wrong; the receipt preview draws
        // its own glyphs and `us6-long-receipt.spec.ts` asserts that rendering.
        if (el.tagName === 'CANVAS' || el.closest('canvas')) continue;

        out.push({
          tag: el.tagName,
          label:
            el.getAttribute('data-region') ??
            el.getAttribute('data-screen') ??
            el.getAttribute('data-control') ??
            el.getAttribute('data-action') ??
            '(unlabelled)',
          text: (el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 40),
        });
      }
      return out;
    }, LTR_ALLOWED);

    expect(
      ltr,
      `${screen.id}: ${ltr.length} element(s) run LTR outside a sanctioned island — ` +
        ltr.map((e) => `${e.tag}[${e.label}] "${e.text}"`).join('; '),
    ).toEqual([]);
  });
}

/*
 * T017 — no decimal separator, anywhere a figure is shown or entered
 * (FR-018, SC-014).
 *
 * One minor unit is one whole pound. The comma is a thousands separator and
 * there is no decimal separator in this application at all — not in a total,
 * not in a report figure, not in an entry well, and not on the keypad.
 *
 * It is asserted HERE, beside the LTR island rule, because the two are the same
 * decision seen from two sides: the primitive is where a figure's direction and
 * its formatting are both settled, so if a separator ever appears it appears
 * inside one of these runs. Scanning the runs is scanning the money path.
 *
 * `.` and `٫` (U+066B, the Arabic decimal separator) both count. A figure
 * carrying either is a figure that came from somewhere other than `formatSDG`.
 *
 * **Scoped to MONEY**, and the scoping is the interesting part. Scanning every
 * LTR run for a digit-dot-digit reports the settings screen's printer address,
 * `192.168.1.50:9100` — which is a network address, is entirely correct, and
 * has nothing to do with SC-014. A check that cries wolf on a correct value is
 * a check somebody deletes. So a run counts as monetary if it carries the
 * currency marker, or if it is a bare figure — digits, thousands commas, and
 * nothing else structural. An address, a path, a port, and a date all fail both
 * tests, and a total, a subtotal, and an entry well pass one or the other.
 */

/**
 * What `formatSDG` appends to every amount — on PAPER.
 *
 * `<Amount>` strips it for the screen, so this no longer identifies an on-screen
 * figure on its own and the bare-numeral regex beside it is what does the work
 * here. It is kept because the printed documents still carry it and this spec
 * walks whatever the registry can reach: a marker appearing in an `[data-ltr]`
 * run is still a monetary figure, and still must not carry a decimal separator.
 */
const CURRENCY_MARKER = 'ج.س';

for (const screen of SCREENS) {
  test(`${screen.id} — no monetary figure carries a decimal separator`, async ({
    page,
  }) => {
    await openScreen(page, screen);

    const offenders = await page
      .locator('[data-ltr], input')
      .evaluateAll((els, marker) =>
        els
          .map((el) => ({
            label:
              el.getAttribute('data-figure') ??
              el.getAttribute('data-control') ??
              el.tagName,
            text: ((el as HTMLInputElement).value ?? el.textContent ?? '').trim(),
          }))
          .filter(({ text }) => {
            const monetary =
              text.includes(marker) || /^[-−]?[\d,]+$|^[-−]?[\d,]*[.٫][\d,]*$/.test(text);
            // A separator only matters between digits. A full stop ending a
            // sentence of Arabic guidance beside a control is not a figure.
            return monetary && /\d[.٫]\d/.test(text);
          }),
        CURRENCY_MARKER,
      );

    expect(
      offenders,
      `${screen.id}: ${offenders.length} monetary figure(s) carry a decimal separator — ` +
        offenders.map((o) => `${o.label}="${o.text}"`).join('; '),
    ).toEqual([]);
  });
}

for (const screen of SCREENS) {
  test(`${screen.id} — no computed box carries a physical inset`, async ({ page }) => {
    await openScreen(page, screen);

    /*
     * The rendered counterpart to the lint rule.
     *
     * A logical property resolves, under RTL, to the physical one on the other
     * side: `margin-inline-start` becomes `margin-right`. So a physical value
     * being non-zero proves nothing by itself — both paths produce one.
     *
     * What DOES prove a physical author is the inline style attribute: an
     * element whose own `style` string names `left`, `right`, `marginLeft`, or
     * `textAlign: left` was written physically, whatever the computed box says.
     * That is what the lint rule catches in a literal and misses in a value
     * assembled at runtime, which is the gap this closes.
     */
    const physical = await page.locator('[style]').evaluateAll((els) =>
      els
        .map((el) => {
          const raw = el.getAttribute('style') ?? '';
          const found = raw.match(
            /\b(?:margin|padding|border|inset)-(?:left|right)\b|(?<![-\w])(?:left|right)\s*:|\btext-align\s*:\s*(?:left|right)\b|\bfloat\s*:\s*(?:left|right)\b/g,
          );
          return {
            tag: el.tagName,
            label:
              el.getAttribute('data-region') ??
              el.getAttribute('data-screen') ??
              el.getAttribute('data-control') ??
              el.getAttribute('data-action') ??
              '(unlabelled)',
            found: found ?? [],
          };
        })
        .filter((e) => e.found.length > 0),
    );

    expect(
      physical,
      `${screen.id}: physical direction in an inline style — ` +
        physical.map((p) => `${p.tag}[${p.label}]: ${p.found.join(', ')}`).join('; ') +
        '. Use the logical equivalent (FR-011).',
    ).toEqual([]);
  });
}

/**
 * The frame's own edge, measured. Under RTL the content's start edge is the
 * right-hand one, so `x + width` should reach the viewport's inline start.
 */
async function startEdgeReaches(page: Page, selector: string): Promise<boolean> {
  return page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return false;
    const r = el.getBoundingClientRect();
    // Within a pixel of the right edge — which, RTL, is the start.
    return Math.abs(r.right - window.innerWidth) < 1.5;
  }, selector);
}

for (const screen of SCREENS) {
  test(`${screen.id} — the frame's start edge is the RTL start edge`, async ({ page }) => {
    await openScreen(page, screen);

    /*
     * The mirror-image failure, caught geometrically.
     *
     * Every screen in this application is either the till (rail at the inline
     * start), the administrative frame (nav at the inline start), or a
     * pre-session screen with neither. Where one of the two frames is present,
     * its navigation must sit against the RIGHT edge, because that is the inline
     * start of an RTL document — and a frame that came out mirrored is the one
     * RTL bug that every other assertion in this file would pass.
     */
    const hasNav = await page.locator('[data-region="nav"], [data-region="rail"]').count();
    if (hasNav === 0) {
      // A pre-session screen — the wizard, sign-in — has neither frame, by
      // design: there is no navigation to offer somebody who has not signed in.
      // Nothing to measure here, and the LTR and inline-style checks above
      // already covered the screen. Anything else reaching this branch has lost
      // its frame, which is a finding.
      expect(
        screen.preSession,
        `${screen.id}: no nav or rail on a post-session screen`,
      ).toBe(true);
      return;
    }

    const nav = (await page
      .locator('[data-region="nav"], [data-region="rail"]')
      .first()
      .boundingBox())!;
    const viewport = page.viewportSize()!;

    // The navigation's own start edge is the viewport's start edge, or the frame
    // came out mirrored.
    expect(
      Math.round(nav.x + nav.width),
      `${screen.id}: the navigation does not sit against the inline-start (right) edge`,
    ).toBeGreaterThanOrEqual(viewport.width - 1);

    // And the till's rail, where it exists, holds its own edge too.
    if (await page.locator('[data-region="rail"]').count()) {
      expect(
        await startEdgeReaches(page, '[data-region="rail"]'),
        `${screen.id}: the category rail is not flush to the inline-start edge`,
      ).toBe(true);
    }
  });
}
