import { expect, test } from '@playwright/test';

import { catalogItems, categories } from '../../src/fixtures/catalog';
import { openTill } from './helpers/seed';

/*
 * Story 7 — the order screen's enhancement, end to end.
 *
 * Three things are asserted here, and they are the three the change actually
 * introduces:
 *
 *   1. **The delete control** (Ruling B) takes a line off in ONE press,
 *      whatever its quantity, and every derived figure follows.
 *   2. **The card and the invoice are one quantity**, in both directions. This
 *      was already true — `TillScreen` derives the card's figure from
 *      `state.lines` rather than mirroring it — and it is asserted because a
 *      second copy of a quantity is the first thing a rewrite of this row
 *      would introduce.
 *   3. **The category band is reachable at every width.** Whether it overflows
 *      depends on the viewport, so the assertion is the invariant rather than
 *      the appearance: the arrows are on screen exactly when there is
 *      somewhere to scroll to.
 *
 * The unit suite covers the reducer's own arithmetic (`orderReducer.test.ts`,
 * `REMOVE_LINE`). What only a browser can answer is whether the control exists
 * where a thumb can reach it and whether the two quantities on screen agree.
 */

/*
 * Two items from the category the till opens on.
 *
 * `CatalogItem` carries no availability — that arrives from `list_items` — so
 * these are chosen by category alone, exactly as `touch-targets.spec.ts` does,
 * and the specs below assert `data-available` before treating one as a target.
 */
const grills = catalogItems.filter((i) => i.categoryId === 'grills');
const grill = grills[0]!;
const second = grills[1]!;

const line = (id: string) => `[data-line="${id}"]`;
const card = (id: string) => `[data-item="${id}"]`;

/** The panel's figures, read as they are rendered. */
async function figures(page: import('@playwright/test').Page) {
  const read = async (name: string) =>
    (await page.locator(`[data-figure="${name}"]`).first().innerText()).trim();
  return {
    subtotal: await read('subtotal'),
    total: await read('total'),
    lineCount: await read('line-count'),
  };
}

test.beforeEach(async ({ page }) => {
  await openTill(page);
  await page.waitForSelector('[data-region="grid"] [data-item]');
  // A sold-out card is not a target (FR-022), so a spec that tapped one would
  // fail for a reason that has nothing to do with what it is asserting.
  for (const item of [grill, second]) {
    await expect(page.locator(card(item.id))).toHaveAttribute('data-available', 'true');
  }
});

test('one press takes a six-unit line off the order (Ruling B)', async ({ page }) => {
  await page.locator(card(grill.id)).click();
  const stepper = page.locator(`${line(grill.id)} [data-control="increment"]`);
  for (let i = 0; i < 5; i++) await stepper.click();
  await expect(page.locator(`${line(grill.id)} [data-figure="qty"]`)).toHaveText('6');

  // A second line, so the assertion is "this line went" rather than "the order
  // was cleared" — those look identical on an order of one.
  await page.locator(card(second.id)).click();
  await expect(page.locator('[data-line]')).toHaveCount(2);

  await page.locator(`${line(grill.id)} [data-control="remove-line"]`).click();

  await expect(page.locator(line(grill.id))).toHaveCount(0);
  await expect(page.locator(line(second.id))).toHaveCount(1);
  await expect(page.locator('[data-line]')).toHaveCount(1);
});

test('the totals follow the line off the order', async ({ page }) => {
  await page.locator(card(grill.id)).click();
  await page.locator(card(second.id)).click();
  const before = await figures(page);

  await page.locator(`${line(grill.id)} [data-control="remove-line"]`).click();
  const after = await figures(page);

  expect(after.lineCount).toBe('1');
  expect(before.lineCount).toBe('2');
  // Compared as rendered strings: the point is that the visible figure moved,
  // not that a number in a store did.
  expect(after.subtotal).not.toBe(before.subtotal);
  expect(after.total).not.toBe(before.total);
});

test('deleting the last line returns the panel to its empty state', async ({ page }) => {
  await page.locator(card(grill.id)).click();
  await page.locator(`${line(grill.id)} [data-control="remove-line"]`).click();

  await expect(page.locator('[data-line]')).toHaveCount(0);
  await expect(page.locator('[data-figure="line-count"]')).toHaveText('0');
  // The designed zero state, not a blank track (SC-020).
  await expect(page.locator('[data-region="line-list"]')).toBeVisible();
});

test('the card and the invoice never disagree about a quantity', async ({ page }) => {
  const cardQty = page.locator(`${card(grill.id)} [data-figure="card-qty"]`);
  const lineQty = page.locator(`${line(grill.id)} [data-figure="qty"]`);

  await expect(cardQty).toHaveText('0');
  await page.locator(card(grill.id)).click();
  await expect(cardQty).toHaveText('1');
  await expect(lineQty).toHaveText('1');

  // Panel → card.
  await page.locator(`${line(grill.id)} [data-control="increment"]`).click();
  await expect(lineQty).toHaveText('2');
  await expect(cardQty).toHaveText('2');

  // Card → panel.
  await page.locator(`${card(grill.id)} [data-control="increment"]`).click();
  await expect(cardQty).toHaveText('3');
  await expect(lineQty).toHaveText('3');

  // And the delete resets BOTH, which is the case a mirrored copy would miss.
  await page.locator(`${line(grill.id)} [data-control="remove-line"]`).click();
  await expect(page.locator(line(grill.id))).toHaveCount(0);
  await expect(cardQty).toHaveText('0');
});

test('the card stops being marked as on the order once its line is deleted', async ({
  page,
}) => {
  // The accent border is how a cashier scanning a grid answers "did I already
  // add the tea?" without reading every card. It is driven by the same derived
  // quantity, so a stale border would mean a stale quantity.
  const target = page.locator(card(grill.id));
  await expect(target).toHaveAttribute('data-qty', '0');

  await target.click();
  await expect(target).toHaveAttribute('data-qty', '1');

  await page.locator(`${line(grill.id)} [data-control="remove-line"]`).click();
  await expect(target).toHaveAttribute('data-qty', '0');
});

test('the delete control says what it does, to a screen reader', async ({ page }) => {
  // Ruling A's condition. The glyph is exempt from the visible-word rule only
  // because this label exists; `text-labels.spec.ts` asserts it is non-empty,
  // and this asserts it names the right line.
  await page.locator(card(grill.id)).click();
  await expect(
    page.locator(`${line(grill.id)} [data-control="remove-line"]`),
  ).toHaveAttribute('aria-label', new RegExp(grill.name));
});

test('the category band offers a way to scroll exactly when it overflows', async ({
  page,
}) => {
  const track = page.locator('[data-region="category-track"]');
  await expect(track.locator('[data-tab]')).toHaveCount(categories.length);

  const overflows = await track.evaluate((el) => el.scrollWidth - el.clientWidth > 1);
  const arrows = page.locator('button[data-control^="scroll-categories-"]');

  if (overflows) {
    /*
     * The track's width does not change as the band is scrolled.
     *
     * Recorded before anything is pressed and asserted again at the far end.
     * The arrows are siblings of the track, so mounting one to show it would
     * resize the track mid-journey and shift every chip under a finger already
     * moving toward one (FR-015). They are reserved as a PAIR and toggle only
     * their visibility, and this is what holds that.
     */
    const trackWidth = () => track.evaluate((el) => Math.round(el.clientWidth));
    const widthAtRest = await trackWidth();

    /*
     * At rest the track sits at its inline start, so there is exactly one
     * direction to go and exactly one arrow worth showing. Asserting the
     * SPECIFIC arrow rather than a count is what makes this an RTL test: the
     * first build scrolled the wrong way, and a count of one would have passed
     * while the band could only be moved into a range that does not exist.
     */
    await expect(page.locator('[data-control="scroll-categories-end"]')).toBeVisible();
    // Present but hidden, not absent: both slots are reserved together so the
    // track keeps one width for the whole journey.
    await expect(page.locator('[data-control="scroll-categories-start"]')).toHaveCount(1);
    await expect(page.locator('[data-control="scroll-categories-start"]')).toBeHidden();

    /*
     * The band's scroll offset, READ ONLY ONCE IT HAS SETTLED.
     *
     * `scroll-behavior: smooth` means an offset read straight after a press is
     * a frame somewhere in the middle of the animation, not the destination.
     * Every earlier version of this test read one of those and then acted on
     * it: it saw the band part-way, concluded there was further to go, and
     * clicked an arrow that had already hidden itself by the time the click
     * landed — which waits for a control that is never coming back.
     *
     * So every read here waits for two consecutive samples to agree. That is
     * what makes the assertions below about the component rather than about
     * how fast the machine running them happens to be.
     */
    const at = () => track.evaluate((el) => Math.abs(el.scrollLeft));
    const settled = async () => {
      let previous = await at();
      for (let i = 0; i < 40; i++) {
        await page.waitForTimeout(50);
        const current = await at();
        if (current === previous) return current;
        previous = current;
      }
      throw new Error('the category band never stopped scrolling');
    };

    expect(await settled()).toBe(0);

    const forward = page.locator('[data-control="scroll-categories-end"]');
    const back = page.locator('[data-control="scroll-categories-start"]');
    const max = await track.evaluate((el) => el.scrollWidth - el.clientWidth);

    /*
     * All the way to the end, however many presses that takes.
     *
     * A press moves 60% of the visible band, and whether that clears the
     * overflow in one depends entirely on how many categories the fixture has
     * and how wide the viewport is — at 1366 it does and at 1024 it does not.
     * Asserting a fixed number of presses was asserting the fixture.
     */
    let moved = false;
    for (let press = 0; press < 10; press++) {
      const was = await settled();
      if (was >= max - 1) break;
      await forward.click();
      expect(await settled(), 'pressing the end arrow moved nothing').toBeGreaterThan(was);
      moved = true;
    }
    expect(moved, 'the band never scrolled at all').toBe(true);

    /*
     * At the far end the way forward is gone and the way back remains — an
     * arrow offering to scroll somewhere there is nothing left is exactly what
     * the visibility rule exists to prevent.
     */
    await expect(back).toBeVisible();
    await expect(forward).toBeHidden();
    expect(await trackWidth(), 'the band resized itself mid-scroll').toBe(widthAtRest);

    // And all the way back, so the band cannot strand the first category.
    for (let press = 0; press < 10; press++) {
      const was = await settled();
      if (was <= 1) break;
      await back.click();
      expect(await settled(), 'pressing the start arrow moved nothing').toBeLessThan(was);
    }

    await expect(back).toBeHidden();
    await expect(forward).toBeVisible();
    // Within a pixel — the same slack `measure` uses to decide an arrow is
    // warranted. A smooth scroll settles on a fractional offset, and that is
    // not a category out of reach.
    expect(await at()).toBeLessThan(1);
  } else {
    // The band fits, so neither slot is reserved at all — a band that cannot
    // scroll spends none of its width on controls that would never do anything.
    await expect(arrows).toHaveCount(0);
  }
});

test('selecting a category brings its chip into view', async ({ page }) => {
  const last = categories[categories.length - 1]!;
  const chip = page.locator(`[data-tab="${last.id}"]`);

  await chip.click();
  await expect(chip).toHaveAttribute('aria-selected', 'true');

  // Inside the track's own box, whether or not the track had to scroll to do
  // it. `scrollIntoView` is what makes this true when the band overflows.
  const inView = await chip.evaluate((el) => {
    const track = el.closest('[data-region="category-track"]')!;
    const c = el.getBoundingClientRect();
    const t = track.getBoundingClientRect();
    return c.left >= t.left - 1 && c.right <= t.right + 1;
  });
  expect(inView, `${last.name}'s chip is outside the band's visible box`).toBe(true);
});
