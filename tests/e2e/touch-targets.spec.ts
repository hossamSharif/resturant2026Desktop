import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

import { catalogItems, categories } from '../../src/fixtures/catalog';
import { openKeypad, openTill } from './helpers/seed';

/*
 * T071 — the touch floors, measured (FR-006, FR-031a, SC-008).
 *
 * Constitution Principle XI held that the 44px web guideline is insufficient
 * for this screen: people working fast, standing up, sometimes with wet hands,
 * on a resistive panel.
 *
 * **Ruling C narrows where that applies** (`design-plan-003.md`, 2026-08-21).
 * The reference is now the standard where the two disagree, and the reference's
 * own controls are far smaller than XI's floors. What survives the override is
 * a distinction the old rule did not make: between a control that COMMITS
 * something and a control that NUDGES something already on screen.
 *
 *   - An action, a method, a keypad key — still held to their floors. A
 *     mis-tapped keypad digit is a wrong amount of money taken and it looks
 *     exactly like a right one.
 *   - A stepper's `+`/`−`, an order line's delete, the band's scroll arrows —
 *     held to `--size-touch-step` instead. These sit beside the thing they
 *     change, their effect is visible the instant it happens, and a mis-tap is
 *     undone by the key next to the one you hit. The reference draws them as
 *     marks, and holding them to the action floor is what forced a 264px card.
 *
 * The exempt controls are identified by `data-glyph="ruling-a"`, the same
 * marker `text-labels.spec.ts` reads — one attribute, one meaning, checked in
 * two places rather than two lists that can drift apart.
 *
 * Every floor is read from its token rather than written as a number here, so
 * raising a floor in theme.css tightens this test automatically instead of
 * leaving it asserting last month's value.
 */

async function floors(page: Page) {
  return page.evaluate(() => {
    const root = getComputedStyle(document.documentElement);
    const px = (name: string) => parseFloat(root.getPropertyValue(name));
    return {
      card: px('--size-touch-card'),
      action: px('--size-touch-action'),
      key: px('--size-touch-key'),
      // Ruling C — the reference's small glyph marks answer to their own floor.
      step: px('--size-touch-step'),
    };
  });
}

/** Every box for a selector, with a label good enough to name the failure. */
async function boxes(page: Page, selector: string) {
  return page.locator(selector).evaluateAll((els) =>
    els.map((el) => {
      const r = el.getBoundingClientRect();
      return {
        glyph: el.getAttribute('data-glyph') === 'ruling-a',
        label:
          el.getAttribute('data-item') ??
          el.getAttribute('data-key') ??
          el.getAttribute('data-control') ??
          el.getAttribute('data-method') ??
          el.getAttribute('data-tab') ??
          (el.textContent ?? '').trim().slice(0, 16),
        width: r.width,
        height: r.height,
      };
    }),
  );
}

test.beforeEach(async ({ page }) => {
  await openTill(page);
  await page.waitForSelector('[data-region="rail"] [data-tab]');
});

test('every item card clears the card floor on its shorter side', async ({ page }) => {
  const { card } = await floors(page);

  // Every category, not just the one on load: column count and card content
  // both vary, and a sparse category is where a stretched-to-fit grid would
  // produce an oddly shaped card.
  for (const category of categories) {
    await page.locator(`[data-tab="${category.id}"]`).click();
    const cards = await boxes(page, '[data-region="grid"] [data-item]');
    expect(cards.length, `${category.id} rendered no cards`).toBeGreaterThan(0);

    for (const c of cards) {
      const shorter = Math.min(c.width, c.height);
      expect(
        shorter,
        `card "${c.label}" in ${category.id} is ${shorter}px on its shorter side`,
      ).toBeGreaterThanOrEqual(card);
    }
  }
});

test('every keypad key clears the key floor', async ({ page }) => {
  const { key } = await floors(page);
  // The pad is summoned by the received field now (FR-031 as amended); before
  // that amendment it was always mounted and this step did not exist.
  await openKeypad(page);
  const keys = await boxes(page, '[data-region="keypad"] [data-key]');
  expect(keys).toHaveLength(12);
  for (const k of keys) {
    expect(k.height, `key "${k.label}" is ${k.height}px tall`).toBeGreaterThanOrEqual(key);
    expect(k.width, `key "${k.label}" is ${k.width}px wide`).toBeGreaterThanOrEqual(key);
  }
});

test('every primary action clears the action floor', async ({ page }) => {
  const { action } = await floors(page);

  // The quantity controls only exist with a line on screen, and they are the
  // controls pressed most often in a shift.
  const item = catalogItems.find((i) => i.categoryId === 'grills')!;
  await page.locator(`[data-item="${item.id}"]`).click();

  const { step } = await floors(page);

  for (const selector of ['[data-method]']) {
    const found = await boxes(page, selector);
    expect(found.length, `${selector} matched nothing`).toBeGreaterThan(0);
    for (const b of found) {
      expect(
        b.height,
        `control "${b.label}" (${selector}) is ${b.height}px tall`,
      ).toBeGreaterThanOrEqual(action);
    }
  }

  /*
   * The quantity controls, at the step floor rather than the action floor
   * (Ruling C). They are the most-pressed controls in a shift, and they are
   * SQUARE — the reference draws them as round marks, and a mark is the same
   * size on both axes. Asserting both axes is what stops a future change from
   * quietly stretching one of them back into a button.
   */
  for (const selector of ['[data-control="increment"]', '[data-control="decrement"]']) {
    const found = await boxes(page, selector);
    expect(found.length, `${selector} matched nothing`).toBeGreaterThan(0);
    for (const b of found) {
      expect(
        b.glyph,
        `control "${b.label}" is not marked as a Ruling A glyph control, so it ` +
          `is claiming the step floor without claiming the label obligation ` +
          `that comes with it`,
      ).toBe(true);
      expect(
        b.height,
        `control "${b.label}" (${selector}) is ${b.height}px tall`,
      ).toBeGreaterThanOrEqual(step);
      expect(
        b.width,
        `control "${b.label}" (${selector}) is ${b.width}px wide`,
      ).toBeGreaterThanOrEqual(step);
    }
  }
});

test('every category tab is a chip-sized target in the band', async ({ page }) => {
  /*
   * T049 — what this asserts CHANGED, and the change is deliberate (FR-032,
   * SC-010: updated, never deleted or skipped).
   *
   * It used to require each tab to fill its band EXACTLY, on the argument that
   * a tab shorter than its own rail leaves dead space above and below it. That
   * argument belonged to a direction with no chips in it. The reference sets
   * these as separated rounded chips with the band's ground visible around
   * them, and a chip that bled into the band's edges would be a nameable
   * difference from `oreder.png` — the redesign cannot both adopt the chip and
   * fill the band.
   *
   * The underlying REQUIREMENT is unchanged and is what is asserted now: every
   * tab is still a comfortable target, still clears the till register's own
   * button floor with room to spare, and still spans at least the band's height
   * on its inline axis. What was dropped is the assertion that it fills its
   * container to the pixel — which was never the requirement, only the shape
   * the old design happened to take.
   */
  const { railBlock, floor } = await page.evaluate(() => {
    const root = getComputedStyle(document.documentElement);
    const scope = getComputedStyle(
      document.querySelector('[data-register]') ?? document.documentElement,
    );
    return {
      railBlock: parseFloat(root.getPropertyValue('--size-rail-block')),
      floor: parseFloat(scope.getPropertyValue('--register-button-block')),
    };
  });

  const tabs = await boxes(page, '[data-tab]');
  expect(tabs).toHaveLength(categories.length);
  for (const tab of tabs) {
    expect(
      tab.height,
      `tab "${tab.label}" is ${tab.height}px tall, below the register's button floor`,
    ).toBeGreaterThanOrEqual(floor);
    // Still inside its band: a chip taller than the track it sits in would be
    // clipped or would push the grid down.
    expect(tab.height).toBeLessThanOrEqual(railBlock);
    expect(tab.width).toBeGreaterThanOrEqual(railBlock);
  }
});

test('no interactive element anywhere falls below its floor', async ({ page }) => {
  /*
   * The catch-all. A control added later without a size — the failure mode the
   * specific tests above cannot see.
   *
   * TWO floors now, chosen per control by the `data-glyph` marker rather than
   * one floor for everything (Ruling C). The marker is not a way to opt out of
   * being measured: an exempt control is still measured, against
   * `--size-touch-step`, and `text-labels.spec.ts` separately requires it to
   * carry an `aria-label`. What it opts out of is being a BUTTON when the
   * reference draws a mark.
   */
  const { action, step } = await floors(page);
  const item = catalogItems.find((i) => i.categoryId === 'grills')!;
  await page.locator(`[data-item="${item.id}"]`).click();

  const small = await page.locator('button').evaluateAll(
    (els, floors) =>
      els
        .map((el) => {
          const r = el.getBoundingClientRect();
          return {
            label: (el.textContent ?? '').trim().slice(0, 24),
            glyph: el.getAttribute('data-glyph') === 'ruling-a',
            width: r.width,
            height: r.height,
          };
        })
        // Cards below the scroll fold still have real boxes; only genuinely
        // unrendered elements are excluded.
        .filter((b) => b.width > 0 && b.height > 0)
        .filter((b) => b.height < (b.glyph ? floors.step : floors.action)),
    { action, step },
  );

  expect(
    small,
    `controls below their floor (${action} for an action, ${step} for a ` +
      `Ruling C glyph mark): ${small.map((s) => s.label).join(', ')}`,
  ).toEqual([]);
});
