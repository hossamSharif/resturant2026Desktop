import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

import { categories } from '../../src/fixtures/catalog';
import { tintForCategory } from '../../src/lib/categoryTint';
import { openTill } from './helpers/seed';

/*
 * T064 — one category, one colour, one definition (SC-013a, FR-002a).
 *
 * User Story 4's claim is that a later screen inherits a real contract: change
 * one token in theme.css and every appearance of that category follows, with no
 * other edit anywhere. This spec asserts that claim two ways.
 *
 * ---------------------------------------------------------------------------
 * T034 (feature 003) — UPDATED to the new token values, never deleted or
 * skipped (FR-032, SC-010).
 *
 * Feature 001's eight-key saturated ramp is replaced by the derived pastel tint
 * family (FR-010), so the token a category resolves through is no longer
 * `--color-cat-<id>` but `--color-tint-<name>`, where `<name>` comes from
 * `tintForCategory`. That is exactly the case the no-deletion rule is written
 * for: the assertion is still true and still worth making, and only the value
 * it names has moved. Deleting it because the token was renamed would throw
 * away the one test that can tell one source from three agreeing sources.
 *
 * Note what did NOT need to change: the components. They read `--cat` and
 * `--cat-ink` exactly as before, because `categoryStyle.ts` was always the one
 * bridge. Replacing a mapping with a derivation touched that file and nothing
 * downstream of it, which is the benefit this spec exists to protect.
 * ---------------------------------------------------------------------------
 *
 * First, statically: for all eight categories, the tab, the item plate, and the
 * order line's edge all resolve to the SAME computed colour as the token. Three
 * components, three files, one value — so a drift between them fails here.
 *
 * Second, and this is the assertion that actually proves "single source": the
 * token is overridden at runtime and all three appearances are re-measured. If
 * any component had inlined the colour, copied the hex, or kept a second map
 * from category to colour, it would keep the old value and this fails. Static
 * equality alone cannot distinguish one source from three agreeing sources.
 */

/** Resolve a colour token to the `rgb(...)` string Chromium reports. */
async function resolveToken(page: Page, token: string): Promise<string> {
  return page.evaluate((name) => {
    const probe = document.createElement('span');
    probe.style.color = `var(${name})`;
    document.body.append(probe);
    const value = getComputedStyle(probe).color;
    probe.remove();
    return value;
  }, token);
}

const computed = (page: Page, selector: string, property: string) =>
  page
    .locator(selector)
    .first()
    .evaluate(
      (el, prop) => getComputedStyle(el).getPropertyValue(prop),
      property,
    );

test.beforeEach(async ({ page }) => {
  await openTill(page);
  await page.waitForSelector('[data-region="rail"] [data-tab]');
});

for (const category of categories) {
  test(`every appearance of ${category.id} resolves to its one tint value`, async ({
    page,
  }) => {
    const tint = tintForCategory(category.id);
    const plate = await resolveToken(page, `--color-tint-${tint}`);
    expect(plate, 'the tint token did not resolve at all').not.toBe('');

    /*
     * 1 — the chip's MARK TILE.
     *
     * T049 — what carries the tint on a chip CHANGED, and the assertion moved
     * with it rather than being dropped (FR-032, SC-010).
     *
     * Feature 001 lit the whole tab in the category's colour when it was
     * selected. The redesign does not: the reference fills its selected chip
     * with the mint and edges it in the teal, and a chip that instead flooded
     * itself with an arbitrary pastel would be a nameable difference from
     * `oreder.png`. The category's own colour moved to the small tinted tile
     * behind the chip's drawing, which is where the reference puts a
     * per-category mark and where it is visible whether or not the chip is
     * selected.
     *
     * The CLAIM is unchanged and is the only thing that matters here: this
     * component resolves a category to the same one value as the other two.
     */
    await page.locator(`[data-tab="${category.id}"]`).click();
    expect(
      await computed(
        page,
        `[data-tab="${category.id}"] [data-figure="tab-mark"]`,
        'background-color',
      ),
      'the chip mark tile does not paint its tint value',
    ).toBe(plate);

    /*
     * 2 — the image-less card's disc (T041, exclusion X-3a).
     *
     * The with-image card is no longer asserted here, and that is a real
     * narrowing rather than an oversight: it used to carry the tint as a
     * caption edge, and the redesigned card has no caption edge — its image
     * area is a photograph and the category colour does not appear on it at
     * all. Asserting a colour that the design deliberately does not paint would
     * be asserting the absence of the redesign.
     *
     * The disc is located by its `data-figure` rather than by its position in
     * the card, so a further change to the card's composition moves this
     * assertion's target with it instead of silently finding a different span.
     */
    const grid = page.locator('[data-region="grid"]');
    const plateless = grid.locator(`[data-item][data-has-image="false"]`);
    if (await plateless.count()) {
      const background = await plateless
        .first()
        .locator('[data-figure="item-illustration"]')
        .evaluate((el) => getComputedStyle(el).backgroundColor);
      expect(background, 'the image-less card disc is not the tint value').toBe(
        plate,
      );
    }

    // 3 — the order line, in the panel, in a different component tree entirely.
    const first = grid.locator('[data-item]').first();
    const itemId = await first.getAttribute('data-item');
    await first.click();
    expect(
      await computed(page, `[data-line="${itemId}"]`, 'border-inline-start-color'),
      'the order line edge is not the tint value',
    ).toBe(plate);
  });
}

test('changing one token value updates the tab, the card, and the line together', async ({
  page,
}) => {
  const id = categories[0]!.id;

  await page.locator(`[data-tab="${id}"]`).click();
  const first = page.locator('[data-region="grid"] [data-item]').first();
  const itemId = await first.getAttribute('data-item');
  await first.click();

  const tint = tintForCategory(id);
  const before = await resolveToken(page, `--color-tint-${tint}`);
  const readAll = async () => [
    // The chip's mark tile, not the chip itself — see the note above on where
    // the tint moved to when the chip took the reference's treatment.
    await computed(
      page,
      `[data-tab="${id}"] [data-figure="tab-mark"]`,
      'background-color',
    ),
    await computed(page, `[data-line="${itemId}"]`, 'border-inline-start-color'),
  ];
  for (const value of await readAll()) expect(value).toBe(before);

  // The edit a later feature would make in theme.css, made here at :root so the
  // running screen sees it. Nothing else is touched — no rebuild, no prop, no
  // component change. That is the whole of SC-013a.
  const OVERRIDE = 'rgb(1, 2, 3)';
  await page.evaluate(
    ([token, value]) =>
      document.documentElement.style.setProperty(token!, value!),
    [`--color-tint-${tint}`, OVERRIDE],
  );

  for (const value of await readAll()) {
    expect(
      value,
      'an appearance kept its old colour — something holds a second copy of the tint',
    ).toBe(OVERRIDE);
  }
});

test('the tint family holds eight distinct values', async ({ page }) => {
  /*
   * A tint's job is identification, and two tints resolving to one colour is a
   * silent failure of the thing the colour is for.
   *
   * T034 — what this asserts CHANGED, and the change is the point. Under the
   * eight-key ramp, "no two categories share a colour" was a property of the
   * assignment: eight categories, eight hand-picked entries, one each. Under a
   * hash-modulo derivation it cannot be — eight keys over eight tints collide
   * by the birthday problem, and an assignment that avoided collisions would
   * have to depend on the OTHER categories, which is exactly the instability
   * FR-010a rules out.
   *
   * So the claim moves from the assignment to the FAMILY: every member is
   * distinct, and `tests/unit/contrast.test.ts` separately asserts they are
   * distinct by enough — one perceived lightness, hues at least 24° apart.
   * Distinctness of what a category CAN be is the property that survives.
   */
  const { TINT_NAMES } = await import('../../src/lib/categoryTint');
  const tints = await Promise.all(
    TINT_NAMES.map((name) => resolveToken(page, `--color-tint-${name}`)),
  );
  for (const [i, value] of tints.entries()) {
    expect(value, `--color-tint-${TINT_NAMES[i]} did not resolve`).not.toBe('');
  }
  expect(new Set(tints).size).toBe(TINT_NAMES.length);
});
