import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

import { SCREENS, openScreen } from './helpers/screens';

/*
 * T232 — Western digits, LTR numerals, and no decimal separator anywhere money
 * is shown or entered, on every screen this feature added (FR-095, FR-093b,
 * SC-012a).
 *
 * `western-digits.spec.ts` establishes the first half for the till. This is the
 * same assertion across the twenty-nine screens since, plus the half that is
 * specific to this feature:
 *
 *   FR-093a  one minor unit is one whole pound. There is no piastre.
 *   FR-093b  so there is no decimal separator, in any monetary figure, anywhere.
 *
 * The second is the sharper test of the two. A `.` or a `٫` in a total is not a
 * cosmetic slip: it means some path is dividing by a hundred, which means it is
 * carrying feature 001's piastre assumption, which means a figure on this screen
 * is a hundred times wrong. `formatSDG` is the only formatter for money and it
 * emits no separator — so a separator on screen is proof that something bypassed
 * it, which is exactly the failure this spec exists to catch and no amount of
 * reading the formatter's source can rule out.
 */

const ARABIC_INDIC = /[٠-٩۰-۹]/;

async function bodyText(page: Page): Promise<string> {
  return page.evaluate(() => document.body.innerText);
}

function context(text: string, index: number): string {
  return `…${text.slice(Math.max(0, index - 40), index + 40).replace(/\n/g, ' ⏎ ')}…`;
}

for (const screen of SCREENS) {
  test(`${screen.id} — every digit is Western Arabic`, async ({ page }) => {
    await openScreen(page, screen);
    const text = await bodyText(page);
    const match = ARABIC_INDIC.exec(text);
    expect(
      match,
      match
        ? `${screen.id}: Arabic-Indic digit "${match[0]}" at ${context(text, match.index)}`
        : '',
    ).toBeNull();
  });
}

for (const screen of SCREENS) {
  test(`${screen.id} — no monetary figure carries a decimal separator`, async ({
    page,
  }) => {
    await openScreen(page, screen);

    /*
     * Every `[data-figure]` and `[data-amount]` on screen, because those are the
     * two attributes `<Amount>` and the report kit stamp on a rendered figure.
     * Checking `body.innerText` instead would sweep in item names, reference
     * numbers, and the dates in the day list, all of which legitimately contain
     * punctuation.
     */
    const separated = await page
      .locator('[data-figure], [data-amount]')
      .evaluateAll((els) =>
        els
          .map((el) => ({
            name:
              el.getAttribute('data-figure') ?? el.getAttribute('data-amount') ?? '?',
            text: (el.textContent ?? '').replace(/\s+/g, ' ').trim(),
          }))
          /*
           * A DECIMAL separator between two digits.
           *
           * The comma is not one. `formatSDG` groups thousands with `,` by
           * hand — deliberately, rather than through `toLocaleString`, which
           * would emit Arabic-Indic digits — so `12,500 ج.س` is a correct
           * whole-pound figure and flagging it would make this spec fail on
           * every screen that shows money.
           *
           * What is banned is the full stop and its Arabic counterpart `٫`
           * (U+066B), which are decimal points in every locale that uses them.
           * `٬` (U+066C) is the Arabic THOUSANDS separator and is not banned
           * either, for the same reason the comma is not.
           *
           * The match requires a digit on both sides, so a full stop ending a
           * sentence in a figure's caption is not a finding.
           */
          .filter((f) => /\d[.٫]\d/.test(f.text)),
      );

    expect(
      separated,
      `${screen.id}: figure(s) with a decimal separator — ` +
        separated.map((f) => `${f.name}: "${f.text}"`).join('; ') +
        '. One minor unit is one whole pound (FR-093a); a separator means ' +
        'something divided by a hundred.',
    ).toEqual([]);
  });
}

for (const screen of SCREENS) {
  test(`${screen.id} — every mixed numeric run is declared LTR`, async ({ page }) => {
    await openScreen(page, screen);

    /*
     * Which figures need a direction declaration, and which genuinely do not.
     *
     * Unicode's bidi algorithm already gets a LONE integer right inside an RTL
     * paragraph: `0` and `12` render as themselves with no help. Requiring an
     * isolate on those would assert a house style rather than a requirement —
     * and `[data-figure="line-count"]`, the bare order-line count in the panel
     * title, is correctly a plain span for exactly that reason.
     *
     * What genuinely reorders is a MIXED run: digits with a sign, a currency
     * marker, a thousands separator, or a path separator beside them. That is
     * where "SDG 3,800-" appears instead of "-3,800 SDG", and it is the case
     * FR-095 is about.
     *
     * So: a figure whose text mixes digits with anything else must carry an
     * explicit LTR declaration. Two forms satisfy it, both deliberate:
     *
     *   - `<bdi dir="ltr">` — created by `src/components/Amount.tsx` for money,
     *     and used by the report kit and payment area for counts and times. It
     *     adds ISOLATION on top of direction, so the numeral cannot reorder the
     *     Arabic around it or be reordered by it. This is the right default.
     *   - `dir="ltr"` on the figure itself, where the figure's whole content is
     *     the LTR run and there is no Arabic inside to isolate from — the data
     *     directory on the settings screen, a Windows path the operator has to
     *     select and copy.
     *
     * What fails is a mixed run with neither: a figure that reads correctly
     * today because of where it happens to sit in the paragraph.
     */
    const figures = await page.locator('[data-figure], [data-amount]').evaluateAll((els) =>
      els
        .map((el) => {
          const r = el.getBoundingClientRect();
          const bdi = el.matches('bdi') ? el : el.querySelector('bdi');
          const text = (el.textContent ?? '').trim();
          return {
            name: el.getAttribute('data-figure') ?? el.getAttribute('data-amount') ?? '?',
            text,
            // Digits alongside something that is neither a digit nor a space.
            mixed: /\d/.test(text) && /[^\d\s]/.test(text),
            /*
             * Prose, not a figure.
             *
             * A `<p>` carrying `data-figure` is a SENTENCE that mentions a
             * number — the report kit's `sentence-*` explanations, the
             * authorization prompt's reason. Those must NOT be declared LTR:
             * the paragraph is Arabic, and forcing the whole run left-to-right
             * would reverse the sentence, which is the precise opposite of what
             * FR-095 asks for.
             *
             * A number inside an Arabic paragraph is the one case Unicode's
             * bidi algorithm handles correctly on its own, because the
             * surrounding paragraph direction is unambiguous. What needs an
             * explicit declaration is a figure standing on its own, where the
             * paragraph gives the numeral no context.
             *
             * The element type is the honest discriminator here rather than a
             * word count or a name prefix: `<Amount>` renders a `<bdi>`, report
             * lines render `<span>`, and prose renders `<p>`.
             */
            prose: el.tagName === 'P',
            declaredLtr:
              (bdi !== null && getComputedStyle(bdi).direction === 'ltr') ||
              (el.getAttribute('dir') === 'ltr' &&
                getComputedStyle(el).direction === 'ltr'),
            hasOverride: /[‪-‮⁦-⁩]/.test(text),
            rendered: r.width > 0 && r.height > 0,
          };
        })
        .filter((f) => f.rendered && f.mixed && !f.prose),
    );

    const undeclared = figures.filter((f) => !f.declaredLtr);
    expect(
      undeclared,
      `${screen.id}: mixed numeric run(s) with no LTR declaration — ` +
        undeclared.map((f) => `${f.name}: "${f.text}"`).join('; ') +
        '. Wrap the numeral in <bdi dir="ltr">, or declare dir="ltr" on the ' +
        'figure where its whole content is the LTR run.',
    ).toEqual([]);

    // And no override marks doing the job the declaration should be doing. A
    // figure that needs U+202D to come out right is a figure whose direction is
    // being patched per-string instead of declared.
    const overridden = figures.filter((f) => f.hasOverride);
    expect(
      overridden,
      `${screen.id}: figure(s) containing a bidi override character — ` +
        overridden.map((f) => f.name).join('; '),
    ).toEqual([]);
  });
}

test('the money path produces isolated LTR runs — the selector still matches', async ({
  page,
}) => {
  /*
   * The coverage guard for the loop above.
   *
   * Most screens in the registry are forms, pickers, and wizards carrying no
   * monetary figure at all, so a per-screen "found at least one figure"
   * assertion would be false on them — that is what a form IS. But with no
   * coverage check anywhere, a selector that silently stopped matching would
   * make all twenty-nine of those tests pass by finding nothing, and an empty
   * offender list looks exactly like success.
   *
   * So the coverage check lives here, once, on the screen that is nothing but
   * figures — and it additionally pins the stronger property for money
   * specifically: not merely declared LTR, but isolated in a `<bdi>`.
   */
  const screen = SCREENS.find((s) => s.id === 'shift-report')!;
  await openScreen(page, screen);

  const mixed = await page.locator('[data-figure], [data-amount]').evaluateAll((els) =>
    els
      .map((el) => ({
        name: el.getAttribute('data-figure') ?? el.getAttribute('data-amount') ?? '?',
        text: (el.textContent ?? '').trim(),
        hasBdi: el.matches('bdi') || el.querySelector('bdi') !== null,
        // Same exclusion as the loop above: a `<p>` is a sentence, not a figure.
        prose: el.tagName === 'P',
      }))
      .filter((f) => !f.prose && /\d/.test(f.text) && /[^\d\s]/.test(f.text)),
  );

  expect(
    mixed.length,
    'the shift report rendered no mixed numeric runs — the selector has stopped matching',
  ).toBeGreaterThan(5);

  const bare = mixed.filter((f) => !f.hasBdi);
  expect(
    bare,
    'money figure(s) on the shift report not wrapped in <bdi> — ' +
      bare.map((f) => `${f.name}: "${f.text}"`).join('; '),
  ).toEqual([]);
});

for (const screen of SCREENS) {
  test(`${screen.id} — the keypad, where one is up, offers no separator key`, async ({
    page,
  }) => {
    await openScreen(page, screen);

    // FR-093b at the point of entry rather than the point of display. A pad with
    // a `.` key is a pad that lets a cashier enter a figure the system cannot
    // represent — and the refusal would then have to happen after the keystroke,
    // which is a worse place to say no than never offering it.
    const faces = await page
      .locator('[data-key]')
      .evaluateAll((els) =>
        els.map((el) => ({
          key: el.getAttribute('data-key') ?? '?',
          face: (el.textContent ?? '').trim(),
        })),
      );

    const separators = faces.filter(
      (f) => /^[.,٫٬]$/.test(f.face) || /^(decimal|dot|point|comma)$/.test(f.key),
    );
    expect(
      separators,
      `${screen.id}: keypad offers a separator key — ` +
        separators.map((s) => `${s.key} "${s.face}"`).join('; '),
    ).toEqual([]);
  });
}
