import { expect, test } from '@playwright/test';

import { SCREENS, openScreen } from './helpers/screens';

/*
 * T231 — zero icon-only controls, on every screen this feature added (FR-098,
 * SC-029).
 *
 * The design brief's position is not that icons are ugly. It is that an icon is
 * a word the reader has to guess, and the people using this are not the people
 * who chose the icon. A trash can, a gear, a floppy disk, and a magnifying glass
 * are four conventions from four decades of other software, and a cashier who
 * pauses to work out which one voids an order is a cashier holding up a queue.
 *
 * So every control says what it does, in words, in Arabic.
 *
 * "Icon-only" is defined here as: a control whose accessible name comes from
 * nothing the reader can see as text. That covers all three ways the failure
 * arrives —
 *
 *   1. a button whose only child is an `<svg>`, an `<img>`, or a glyph;
 *   2. a button labelled solely by `aria-label` or `title` — which is a screen
 *      reader's label, not a sighted cashier's, and FR-098 is about the panel;
 *   3. a button whose visible text is a single symbol character (`×`, `✓`, `→`).
 *
 * A control may carry an icon BESIDE its word. That is not what this forbids.
 */

/** Characters that are decoration rather than a word, even when they are text. */
const SYMBOL_ONLY = /^[\p{P}\p{S}\p{Cf}\s]*$/u;

test.describe('every control says what it does, in words', () => {
  for (const screen of SCREENS) {
    test(`${screen.id} has no icon-only control`, async ({ page }) => {
      await openScreen(page, screen);

      const offenders = await page
        .locator('button, [role="button"], a[href]')
        .evaluateAll((els) => {
          const out: {
            reason: string;
            selector: string;
            visible: string;
            aria: string;
          }[] = [];

          for (const el of els) {
            const style = getComputedStyle(el);
            if (style.visibility === 'hidden' || style.display === 'none') continue;
            const r = el.getBoundingClientRect();
            if (r.width === 0 || r.height === 0) continue;

            const selector =
              el.getAttribute('data-action') ??
              el.getAttribute('data-control') ??
              el.getAttribute('data-nav') ??
              el.getAttribute('data-key') ??
              el.getAttribute('data-tab') ??
              el.getAttribute('data-tab-admin') ??
              el.getAttribute('data-method') ??
              el.getAttribute('data-item') ??
              el.getAttribute('data-user') ??
              el.getAttribute('data-shift') ??
              el.getAttribute('data-day') ??
              el.getAttribute('data-discount-kind') ??
              `${el.tagName.toLowerCase()}(unnamed)`;

            const visible = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
            const aria = el.getAttribute('aria-label') ?? el.getAttribute('title') ?? '';

            // The symbol test has to run in the page, so the class escapes are
            // written out here rather than shared with the module scope.
            const symbolOnly = /^[\p{P}\p{S}\p{Cf}\s]*$/u.test(visible);
            const hasGraphic = el.querySelector('svg, img, use, [class*="icon"]') !== null;

            if (visible === '') {
              out.push({
                reason: hasGraphic
                  ? 'a graphic and no word'
                  : 'no visible text at all',
                selector,
                visible,
                aria,
              });
              continue;
            }
            if (symbolOnly) {
              out.push({ reason: 'visible text is symbols only', selector, visible, aria });
            }
          }

          return out;
        });

      expect(
        offenders,
        `${screen.id}: ${offenders.length} icon-only control(s) — ` +
          offenders
            .map(
              (o) =>
                `[${o.selector}] ${o.reason}` +
                (o.aria ? ` (aria-label "${o.aria}" is not visible text)` : ''),
            )
            .join('; '),
      ).toEqual([]);
    });
  }
});

test.describe('the definition itself', () => {
  test('the symbol test rejects decoration and accepts Arabic words', () => {
    // Guarding the guard. A regex that matched everything, or nothing, would
    // make every assertion above pass for the wrong reason — and the failure
    // would be silent, because an empty offender list looks like success.
    for (const decoration of ['×', '✓', '→', '···', '—', '+', '', '  ']) {
      expect(SYMBOL_ONLY.test(decoration), `"${decoration}" should read as decoration`).toBe(
        true,
      );
    }
    for (const word of ['حفظ', 'إلغاء', 'أكثر', 'اليوم', '7', 'نقدًا']) {
      expect(SYMBOL_ONLY.test(word), `"${word}" should read as a word`).toBe(false);
    }
  });
});
