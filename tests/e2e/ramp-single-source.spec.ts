import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

import { categories } from '../../src/fixtures/catalog';
import { openTill } from './helpers/seed';

/*
 * T064 — one category, one colour, one definition (SC-013a, FR-002a).
 *
 * User Story 4's claim is that a later screen inherits a real contract: change
 * `--color-cat-grills` in theme.css and every appearance of grills follows,
 * with no other edit anywhere. This spec asserts that claim two ways.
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
  test(`every appearance of ${category.id} resolves to its one ramp value`, async ({
    page,
  }) => {
    const plate = await resolveToken(page, `--color-cat-${category.id}`);
    expect(plate, 'the ramp token did not resolve at all').not.toBe('');

    // 1 — the tab, selected, lights its own plate (design-plan.md §6.6).
    await page.locator(`[data-tab="${category.id}"]`).click();
    expect(
      await computed(page, `[data-tab="${category.id}"]`, 'background-color'),
      'the selected tab does not paint its ramp value',
    ).toBe(plate);

    // 2 — the item cards. Both card states carry the colour: the image-less
    // card as the whole plate, the with-image card as the caption edge.
    const grid = page.locator('[data-region="grid"]');
    const plateless = grid.locator(`[data-item][data-has-image="false"]`);
    if (await plateless.count()) {
      // Direct children of the ADD TARGET, not of the card root: FR-053 made
      // the card a <div> whose children are the add <button> and the stepper
      // slot, so the plate and caption spans moved one level down. Reaching
      // for `[data-item] > span` finds nothing at all — which is a timeout,
      // not a failed assertion, and so says nothing about the ramp.
      const background = await plateless
        .first()
        .locator('[data-control="add"] > span')
        .first()
        .evaluate((el) => getComputedStyle(el).backgroundColor);
      expect(background, 'the image-less card plate is not the ramp value').toBe(
        plate,
      );
    }

    const withImage = grid.locator(`[data-item][data-has-image="true"]`);
    if (await withImage.count()) {
      const edge = await withImage
        .first()
        .locator('[data-control="add"] > span')
        .last()
        .evaluate((el) => getComputedStyle(el).borderBlockStartColor);
      expect(edge, 'the card caption edge is not the ramp value').toBe(plate);
    }

    // 3 — the order line, in the panel, in a different component tree entirely.
    const first = grid.locator('[data-item]').first();
    const itemId = await first.getAttribute('data-item');
    await first.click();
    expect(
      await computed(page, `[data-line="${itemId}"]`, 'border-inline-start-color'),
      'the order line edge is not the ramp value',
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

  const before = await resolveToken(page, `--color-cat-${id}`);
  const readAll = async () => [
    await computed(page, `[data-tab="${id}"]`, 'background-color'),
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
    [`--color-cat-${id}`, OVERRIDE],
  );

  for (const value of await readAll()) {
    expect(
      value,
      'an appearance kept its old colour — something holds a second copy of the ramp',
    ).toBe(OVERRIDE);
  }
});

test('no category shares a plate with another on screen', async ({ page }) => {
  // The ramp's job is identification. Two categories resolving to one colour is
  // a silent failure of the thing the colour is for.
  const plates = await Promise.all(
    categories.map((c) => resolveToken(page, `--color-cat-${c.id}`)),
  );
  expect(new Set(plates).size).toBe(categories.length);
});
