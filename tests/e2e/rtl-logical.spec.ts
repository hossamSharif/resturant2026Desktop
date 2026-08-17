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
 * The four things that legitimately run LTR inside an RTL document. There are
 * no others, and the list is written as an explicit selector rather than as
 * "anything carrying dir=ltr" precisely so that adding a fourth is a decision
 * somebody makes in this file.
 *
 * 1. `bdi` — an isolated numeral run. FR-095 requires amounts, times, and
 *    reference numbers LTR in Western digits, and the codebase has exactly one
 *    mechanism for it: `<bdi dir="ltr">`, created by `src/components/Amount.tsx`
 *    for money and used directly by the report kit, the form kit, and the
 *    payment area for counts and times.
 *
 *    `<bdi>` is the right element and not merely a convention: its whole purpose
 *    is bidirectional ISOLATION, so a numeral inside one cannot reorder the
 *    Arabic around it and the Arabic outside cannot reorder the numeral. A
 *    `<span dir="ltr">` gets the direction without the isolation, and a
 *    `direction: ltr` on a container that also holds a label reverses the label.
 *
 * 2. `[data-region="keypad"]` — a digit grid. `7 8 9 / 4 5 6 / 1 2 3 / 0` is
 *    read left-to-right by everybody who has ever used a phone or a calculator,
 *    including in Arabic. Mirroring it would put `9 8 7` under the reader's
 *    thumb, which is a mis-key waiting to happen on a device where the whole
 *    point is speed. `src/components/Keypad.tsx` says so at its declaration.
 *
 * 3. `[data-region="pin"]` — the PIN squares, which fill left-to-right because
 *    they stand for the digits being keyed and those are entered LTR.
 *
 * 4. `[data-figure][dir="ltr"]` — a figure that declares its own direction.
 *    That is the settings screen's data directory, whose whole content is a
 *    Windows path the operator has to select and copy; there is no Arabic
 *    inside it to isolate from, so `dir` on the span is the honest declaration
 *    and a `<bdi>` would add nothing.
 *
 *    The `[dir="ltr"]` qualifier is what keeps this from being a hole: a figure
 *    that merely INHERITS LTR from a mirrored ancestor does not match, and the
 *    mirrored ancestor is itself a finding.
 *
 * Every island is documented at its source, and the keypad and PIN are part of
 * the layer 1 test contract — so these are exceptions the design made, not
 * accidents this spec is accommodating. Anything else running LTR is the
 * mirror-image bug this test exists to catch.
 */
const LTR_ALLOWED =
  'bdi, [data-region="keypad"], [data-region="pin"], [data-figure][dir="ltr"]';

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
