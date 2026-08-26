import { expect, test } from '@playwright/test';

import { catalogItems, categories } from '../../src/fixtures/catalog';
import { openKeypad, openTill } from './helpers/seed';

/*
 * T055 — User Story 3. The payment area.
 *
 * The independent test for US3: with an order on screen, enter a range of
 * received amounts via the keypad and read the resulting change due. Verify the
 * cash default, the recalculation, the distinct underpayment treatment, and
 * that the keypad is reachable without scrolling at 1366×768 in every state.
 */

const first = categories[0]!;
const grills = catalogItems.filter((i) => i.categoryId === first.id);

const pounds = (minor: number) => minor.toLocaleString('en-US');

const press = async (page: import('@playwright/test').Page, keys: string[]) => {
  // The pad is summoned by the received field since the 2026-08-15 FR-031
  // amendment; before it, the keys were always mounted.
  await openKeypad(page);
  for (const key of keys) await page.locator(`[data-key="${key}"]`).click();
};

test.beforeEach(async ({ page }) => {
  await openTill(page);
  await page.waitForSelector('[data-region="rail"] [data-tab]');
});

test('the method selector reads cash on load, with no cashier action (FR-027)', async ({
  page,
}) => {
  await expect(page.locator('[data-method="cash"]')).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await expect(page.locator('[data-method="bank"]')).toHaveAttribute(
    'aria-checked',
    'false',
  );
});

test('selecting bank changes the selection and nothing else (FR-027)', async ({
  page,
}) => {
  await page.locator(`[data-item="${grills[0]!.id}"]`).click();
  const totalBefore = await page.locator('[data-figure="total"]').textContent();

  await page.locator('[data-method="bank"]').click();

  await expect(page.locator('[data-method="bank"]')).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await expect(page.locator('[data-method="cash"]')).toHaveAttribute(
    'aria-checked',
    'false',
  );
  await expect(page.locator('[data-figure="total"]')).toHaveText(totalBefore!);
  await expect(page.locator('[data-line]')).toHaveCount(1);
});

test('both method options carry a text label (FR-048, SC-015)', async ({ page }) => {
  await expect(page.locator('[data-method="cash"]')).toHaveText('كاش');
  await expect(page.locator('[data-method="bank"]')).toHaveText('بنك');
});

test('the keypad shows change due as received minus total (FR-029)', async ({
  page,
}) => {
  const item = grills[0]!;
  await page.locator(`[data-item="${item.id}"]`).click();

  const total = await page
    .locator('[data-figure="total"]')
    .evaluate((el) => el.textContent ?? '');
  const totalPounds = Number(total.replace(/[^\d]/g, ''));

  await press(page, ['9', '0', '0', '0']);
  await expect(page.locator('[data-figure="received"]')).toContainText('9,000');
  await expect(page.locator('[data-figure="change"]')).toContainText(
    (9000 - totalPounds).toLocaleString('en-US'),
  );
});

test('change due recalculates as the entry changes (FR-029)', async ({ page }) => {
  await page.locator(`[data-item="${grills[0]!.id}"]`).click();

  await press(page, ['5', '0', '0', '0']);
  const atFive = await page.locator('[data-figure="change"]').textContent();

  await press(page, ['back']);
  const atFiveHundred = await page.locator('[data-figure="change"]').textContent();
  expect(atFiveHundred).not.toBe(atFive);

  await press(page, ['0']);
  await expect(page.locator('[data-figure="change"]')).toHaveText(atFive!);
});

test('an underpayment renders in a visually distinct treatment (FR-030)', async ({
  page,
}) => {
  const window = page.locator('[data-region="change-window"]');

  // Captured on the empty order, where change is zero — the only state that is
  // not already an underpayment. Adding an item first would make the "before"
  // reading an underpayment too, and the comparison meaningless.
  await expect(window).toHaveAttribute('data-underpaid', 'false');
  const positiveBg = await window.evaluate(
    (el) => getComputedStyle(el).backgroundColor,
  );

  const dear = [...grills].sort((a, b) => b.priceMinor - a.priceMinor)[0]!;
  await page.locator(`[data-item="${dear.id}"]`).click();
  // Enter far less than the total.
  await press(page, ['1', '0']);
  await expect(window).toHaveAttribute('data-underpaid', 'true');

  const underpaidBg = await window.evaluate(
    (el) => getComputedStyle(el).backgroundColor,
  );
  const underpaidColor = await window.evaluate((el) => getComputedStyle(el).color);

  // Not a formatting variant of a positive amount: the whole window changes
  // ground, and the figure knocks out of it (design-plan.md §4).
  expect(underpaidBg).not.toBe(positiveBg);
  expect(underpaidColor).not.toBe('');

  /*
   * The fill is the alert token, whatever its current value. Pinning the hex
   * here made this test fail on a palette change that FR-030 does not care
   * about — the requirement is that the window fills with the alert colour and
   * the figure knocks out of it, not that the alert colour is any given red.
   * contracts/tokens.md says it outright: names are the contract, values are
   * not, and tests/unit/contrast.test.ts is what guards the value.
   */
  const alert = await page.evaluate(() => {
    const probe = document.createElement('span');
    probe.style.backgroundColor = 'var(--color-alert)';
    document.body.append(probe);
    const value = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return value;
  });
  expect(underpaidBg).toBe(alert);

  await expect(page.locator('[data-figure="change"]')).toContainText('-');
});

test('a zero change due is not treated as an underpayment', async ({ page }) => {
  await expect(page.locator('[data-region="change-window"]')).toHaveAttribute(
    'data-underpaid',
    'false',
  );
});

test('the keypad is available, complete, and labelled in every state (FR-031, FR-048)', async ({
  page,
}) => {
  const expected = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '00', 'back'];

  /*
   * FR-031 as amended 2026-08-15 requires the pad be AVAILABLE, not permanently
   * displayed — so this asserts two things the old wording folded into one: that
   * it is absent until summoned, and that summoning it always produces the same
   * complete pad.
   */
  await expect(page.locator('[data-key]')).toHaveCount(0);

  await openKeypad(page);
  await expect(page.locator('[data-key]')).toHaveCount(expected.length);
  for (const key of expected) {
    await expect(page.locator(`[data-key="${key}"]`)).toBeVisible();
  }
  // The backspace is a word, not a glyph (SC-015).
  await expect(page.locator('[data-key="back"]')).toHaveText('حذف');

  // Still all there with an overflowing order.
  for (const item of grills.slice(0, 10)) {
    await page.locator(`[data-item="${item.id}"]`).click();
  }
  await openKeypad(page);
  await expect(page.locator('[data-key]')).toHaveCount(expected.length);
});

test('the keypad closes on Escape and on a tap outside it (FR-031)', async ({ page }) => {
  const pad = page.locator('[data-region="keypad-float"]');

  await openKeypad(page);
  await expect(pad).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(pad).toHaveCount(0);

  await openKeypad(page);
  await expect(pad).toBeVisible();
  // A tap on the grid — the commonest way a cashier leaves the field, because
  // the next thing they do is add another item.
  await page.locator(`[data-item="${grills[0]!.id}"]`).click();
  await expect(pad).toHaveCount(0);
});

test('the keypad is reachable without scrolling, in every state (FR-031a)', async ({
  page,
}) => {
  const viewport = page.viewportSize()!;
  // The keypad's own floor, read from its token — see us3-pin-keypad for why
  // this is not written as a literal any more (Ruling C).
  const floor = await page.evaluate(() =>
    parseFloat(
      getComputedStyle(document.documentElement).getPropertyValue('--size-touch-key'),
    ),
  );

  const assertReachable = async () => {
    const boxes = await page
      .locator('[data-key]')
      .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()));
    for (const box of boxes) {
      expect(box.top).toBeGreaterThanOrEqual(0);
      expect(box.bottom).toBeLessThanOrEqual(viewport.height + 1);
      expect(box.left).toBeGreaterThanOrEqual(0);
      expect(box.right).toBeLessThanOrEqual(viewport.width + 1);
      // Every key clears the touch floor on its short side.
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(floor);
    }
  };

  await openKeypad(page);
  await assertReachable();
  for (const item of grills.slice(0, 12)) {
    await page.locator(`[data-item="${item.id}"]`).click();
  }
  await openKeypad(page);
  await assertReachable();
});

test('00 appends two zeros and back removes one digit', async ({ page }) => {
  await press(page, ['1', '2', '00']);
  await expect(page.locator('[data-figure="received"]')).toContainText('1,200');
  await press(page, ['back']);
  await expect(page.locator('[data-figure="received"]')).toContainText('120');
});

test('an untouched order has nothing to give back (the exact payment default)', async ({
  page,
}) => {
  /*
   * WHAT THIS ASSERTS REVERSED, DELIBERATELY (FR-032, SC-010).
   *
   * It used to require the change window to read `−total` and mark itself
   * underpaid the moment a line went on the order, because an untouched
   * received field meant zero received.
   *
   * The received amount now DEFAULTS to the order total. The overwhelmingly
   * common case at this counter is the exact amount, or the cashier making the
   * change themselves, and making that case cost four keypresses made the till
   * slower than the paper it replaced. So an untouched order is not an
   * underpayment — it is a sale waiting for one press.
   *
   * The underpaid TREATMENT is not weakened and is asserted where it now
   * belongs: below, on cash that is actually short.
   */
  const item = grills[0]!;
  await page.locator(`[data-item="${item.id}"]`).click();

  const window = page.locator('[data-region="change-window"]');
  await expect(window).toHaveAttribute('data-underpaid', 'false');
  await expect(page.locator('[data-figure="change"]')).toContainText(pounds(0));
  await expect(page.locator('[data-figure="received"]')).toContainText(
    pounds(item.priceMinor),
  );
});

test('cash that is actually short still lights the window (FR-030)', async ({
  page,
}) => {
  const item = grills[0]!;
  await page.locator(`[data-item="${item.id}"]`).click();

  // One pound — the first key replaces the default rather than appending.
  await openKeypad(page);
  await page.locator('[data-key="1"]').click();

  await expect(page.locator('[data-region="change-window"]')).toHaveAttribute(
    'data-underpaid',
    'true',
  );
  await expect(page.locator('[data-figure="change"]')).toContainText(
    pounds(item.priceMinor - 1),
  );
});
