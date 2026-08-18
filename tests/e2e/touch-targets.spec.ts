import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

import { catalogItems, categories } from '../../src/fixtures/catalog';
import { openKeypad, openTill } from './helpers/seed';

/*
 * T071 — the touch floors, measured (FR-006, FR-031a, SC-008).
 *
 * Constitution Principle XI: the 44px web guideline is insufficient for this
 * screen. These are people working fast, standing up, sometimes with wet hands,
 * on a resistive panel — a target that is technically tappable and practically
 * missed costs an order.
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
    };
  });
}

/** Every box for a selector, with a label good enough to name the failure. */
async function boxes(page: Page, selector: string) {
  return page.locator(selector).evaluateAll((els) =>
    els.map((el) => {
      const r = el.getBoundingClientRect();
      return {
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

  for (const selector of [
    '[data-control="increment"]',
    '[data-control="decrement"]',
    '[data-method]',
  ]) {
    const found = await boxes(page, selector);
    expect(found.length, `${selector} matched nothing`).toBeGreaterThan(0);
    for (const b of found) {
      expect(
        b.height,
        `control "${b.label}" (${selector}) is ${b.height}px tall`,
      ).toBeGreaterThanOrEqual(action);
      /*
       * Width is held to the web guideline, not to the action floor.
       *
       * Constitution Principle XI and SC-008 both state the strict bar as a
       * HEIGHT — "primary action buttons: minimum 60px height" — and the
       * quantity controls are word-labelled (أقل / أكثر), so pinning them
       * square would size the button to the touch token rather than to the
       * word. In a 460px order-panel row holding a name, a unit price, two
       * buttons, a quantity and a line total, that cost the item name a third
       * of its width and truncated the one string the cashier actually reads.
       *
       * So: the strict floor applies on the axis the constitution names, and
       * the other axis still clears 44px, below which a target is genuinely
       * hard to hit.
       */
      expect(b.width, `control "${b.label}" is ${b.width}px wide`).toBeGreaterThanOrEqual(
        44,
      );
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

test('no interactive element anywhere falls below the action floor', async ({ page }) => {
  // The catch-all. A control added later without a size — the failure mode the
  // three specific tests above cannot see.
  const { action } = await floors(page);
  const item = catalogItems.find((i) => i.categoryId === 'grills')!;
  await page.locator(`[data-item="${item.id}"]`).click();

  const small = await page.locator('button').evaluateAll(
    (els, floor) =>
      els
        .map((el) => {
          const r = el.getBoundingClientRect();
          return {
            label: (el.textContent ?? '').trim().slice(0, 24),
            width: r.width,
            height: r.height,
          };
        })
        // Cards below the scroll fold still have real boxes; only genuinely
        // unrendered elements are excluded.
        .filter((b) => b.width > 0 && b.height > 0)
        .filter((b) => b.height < floor),
    action,
  );

  expect(
    small,
    `controls below the ${action}px floor: ${small.map((s) => s.label).join(', ')}`,
  ).toEqual([]);
});
