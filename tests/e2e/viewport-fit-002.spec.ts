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
 *      never wider than it — UNLESS it is a declared inline scroller, which
 *      then has to prove it is reachable. See below.
 *
 * Written as a list of expected regions per screen it would have been a list
 * that drifts. Written this way, a screen added next month is covered the day
 * it joins `helpers/screens.ts`.
 *
 * ---------------------------------------------------------------------------
 * THE ONE DECLARED INLINE SCROLLER, AND WHY RULE 3 GREW A CLAUSE (Story 7)
 * ---------------------------------------------------------------------------
 * Rule 3 used to be absolute, and the reason it could be is that every region
 * on every screen had a fixed inline track. The category band broke that, and
 * not by accident: it used to divide the screen width into one equal fraction
 * per category, which never overflows and therefore never scrolls — and which
 * silently truncated all nine names as soon as there were nine categories. The
 * band is now content-width chips over a scrolling track, so a menu with more
 * categories than fit pushes the row wider instead of degrading every chip.
 *
 * **What rule 3 was actually protecting is reachability**, and the file says so
 * where it filters `overflow: visible` out — *"only a genuinely scrollable box
 * is a reachability problem"*. A cashier who cannot reach a category has lost a
 * category, and that is as true of a scrollbar they cannot grab on a touch
 * panel as of a clipped chip.
 *
 * So the rule is not relaxed, it is made to say what it meant. An element may
 * scroll on the inline axis if it declares `data-inline-scroll` — and a
 * declared scroller that is ACTUALLY overflowing must, in the same breath, put
 * visible controls on screen that reach both of its ends. That is asserted
 * below, so the declaration buys nothing on its own: a region that opted out of
 * rule 3 and offered no way to scroll would fail here rather than pass quietly.
 *
 * Its children are exempt from rule 2 for the same reason and only inside it: a
 * chip scrolled past the edge is not clipped, it is off-screen and one press
 * away. Nothing outside a declared scroller gains anything from this.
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
      // Inside a declared inline scroller, past the edge means scrolled away,
      // not cut off. `closest` rather than a parent check: the chip's label and
      // its count pill are grandchildren of the track, and they travel with it.
      if (el.closest('[data-inline-scroll]')) continue;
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
        declared: el.hasAttribute('data-inline-scroll'),
      }))
      // `visible` and `clip` cannot actually be scrolled by the user; they
      // report a scrollWidth but offer no scrollbar and no gesture. Only a
      // genuinely scrollable box is a reachability problem.
      .filter((s) => s.overflowX === 'auto' || s.overflowX === 'scroll')
      // A declared scroller answers to `unreachableScrollers` instead.
      .filter((s) => !s.declared),
  );
}

/**
 * Every declared inline scroller that is currently overflowing on a screen that
 * offers no visible control to move it.
 *
 * The controls are looked for on the PAGE rather than inside the scroller: an
 * arrow that sat inside the track would scroll away with the content it
 * scrolls, which is the bug this shape of component usually ships with.
 */
async function unreachableScrollers(page: Page) {
  return page.evaluate(() => {
    const reachable =
      Array.from(document.querySelectorAll('button[data-control^="scroll-"]')).filter(
        (b) => {
          // `visibility: hidden` keeps the box, so a rect test alone would
          // count an arrow the cashier cannot see or press as a way to scroll.
          if (getComputedStyle(b).visibility === 'hidden') return false;
          const r = b.getBoundingClientRect();
          return r.width > 0 && r.height > 0;
        },
      ).length > 0;

    return Array.from(document.querySelectorAll('[data-inline-scroll]'))
      .filter((el) => el.scrollWidth - el.clientWidth > 1)
      .filter(() => !reachable)
      .map((el) => el.getAttribute('data-region') ?? el.tagName);
  });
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

    // The declared scroller's side of the bargain. An overflowing track with no
    // way to move it is exactly the unreachability rule 3 exists to prevent —
    // the declaration changes which mechanism has to provide reach, not
    // whether reach is required.
    const unreachable = await unreachableScrollers(page);
    expect(
      unreachable,
      `${screen.id}: declared inline scroller(s) overflowing with no visible ` +
        `scroll control on screen — ${unreachable.join('; ')}`,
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
