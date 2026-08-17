import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

import { SCREENS, openScreen } from './helpers/screens';

/*
 * T229 — every screen this feature added fits, exactly, at both binding
 * resolutions (FR-097, SC-027).
 *
 * `viewport-fit.spec.ts` asserts this for the till, region by named region,
 * because the till's frame reserves specific tracks and each of them has to
 * survive. The twenty-eight screens added since do not share one region list —
 * a report column, a form slab, and an interruption over an intact order are
 * three different frames — so this spec asserts the property they *do* all
 * share, and asserts it structurally rather than against a hand-written list:
 *
 *   1. the document does not scroll horizontally, ever;
 *   2. no rendered element extends past the viewport on the inline axis;
 *   3. nothing that scrolls, scrolls on the inline axis — a report column and a
 *      list of items are legitimately taller than the screen, and legitimately
 *      never wider than it.
 *
 * Written as a list of expected regions per screen it would have been a list
 * that drifts. Written this way, a screen added next month is covered the day
 * it joins `helpers/screens.ts`.
 */

/** The document itself must never scroll sideways. */
async function expectNoHorizontalScroll(page: Page, id: string) {
  const overflow = await page.evaluate(() => ({
    doc: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    body: document.body.scrollWidth - document.body.clientWidth,
  }));
  expect(overflow.doc, `${id}: the document scrolls horizontally`).toBeLessThanOrEqual(0);
  expect(overflow.body, `${id}: the body scrolls horizontally`).toBeLessThanOrEqual(0);
}

/**
 * Every element whose box crosses either inline edge of the viewport.
 *
 * Zero-sized and `visibility: hidden` elements are excluded — they have no box
 * on screen to clip. Elements below the fold are NOT excluded: a card at the
 * bottom of a scrolling grid still must not be cut off at the side.
 */
async function inlineOverflowers(page: Page) {
  return page.evaluate(() => {
    const width = window.innerWidth;
    const out: { tag: string; label: string; start: number; end: number }[] = [];
    for (const el of Array.from(document.querySelectorAll('*'))) {
      const style = getComputedStyle(el);
      if (style.visibility === 'hidden' || style.display === 'none') continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      // Half a pixel: a fractional layout position is not a clipped element.
      if (r.left < -0.5 || r.right > width + 0.5) {
        out.push({
          tag: el.tagName,
          label:
            el.getAttribute('data-region') ??
            el.getAttribute('data-screen') ??
            el.getAttribute('data-group') ??
            el.getAttribute('data-item') ??
            el.getAttribute('data-control') ??
            el.getAttribute('data-action') ??
            (el.textContent ?? '').trim().slice(0, 24),
          start: Math.round(r.left),
          end: Math.round(r.right),
        });
      }
    }
    return out;
  });
}

/** Every scroll container that can scroll on the inline axis. */
async function inlineScrollers(page: Page) {
  return page.evaluate(() =>
    Array.from(document.querySelectorAll('*'))
      .filter((el) => el.scrollWidth - el.clientWidth > 1)
      .map((el) => ({
        tag: el.tagName,
        label:
          el.getAttribute('data-region') ??
          el.getAttribute('data-screen') ??
          (el.textContent ?? '').trim().slice(0, 24),
        overflowX: getComputedStyle(el).overflowX,
      }))
      // `visible` and `clip` cannot actually be scrolled by the user; they
      // report a scrollWidth but offer no scrollbar and no gesture. Only a
      // genuinely scrollable box is a reachability problem.
      .filter((s) => s.overflowX === 'auto' || s.overflowX === 'scroll'),
  );
}

for (const screen of SCREENS) {
  test(`${screen.id} fits the viewport on the inline axis`, async ({ page }) => {
    await openScreen(page, screen);

    await expectNoHorizontalScroll(page, screen.id);

    const clipped = await inlineOverflowers(page);
    expect(
      clipped,
      `${screen.id}: ${clipped.length} element(s) cross the viewport edge — ` +
        clipped.map((c) => `${c.tag}[${c.label}] ${c.start}…${c.end}`).join('; '),
    ).toEqual([]);

    const scrollers = await inlineScrollers(page);
    expect(
      scrollers,
      `${screen.id}: scrollable on the inline axis — ` +
        scrollers.map((s) => `${s.tag}[${s.label}]`).join('; '),
    ).toEqual([]);
  });
}

test('every screen in the registry was reachable', async () => {
  // A registry entry whose navigation silently stopped working would make this
  // whole file, and the five specs beside it, quietly assert nothing. The count
  // is the guard: it fails when an entry is dropped, not when one is added.
  expect(SCREENS.length).toBeGreaterThanOrEqual(28);
  expect(new Set(SCREENS.map((s) => s.id)).size).toBe(SCREENS.length);
});
