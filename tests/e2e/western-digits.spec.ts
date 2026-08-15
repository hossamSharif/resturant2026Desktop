import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

import { catalogItems, categories } from '../../src/fixtures/catalog';
import { openKeypad, openTill } from './helpers/seed';

/*
 * T068 — every digit on this screen is Western Arabic (FR-005a, SC-006).
 *
 * The interface is Arabic; the numerals are not. Sudanese tills, receipts, and
 * price lists are read in ٠١٢-free Western digits, and a cashier who has to
 * translate a numeral before trusting it is a cashier who will eventually
 * misread the change due.
 *
 * The fixture set is guarded at the source by tests/unit/fixtures.test.ts. This
 * is the other half: what actually reaches the screen, including everything
 * FORMATTED at runtime — formatSDG's output, the keypad faces, the quantity
 * figures, the change due. A locale-aware formatter slipping in later would
 * pass the fixture test and fail here, which is the point of having both.
 */

const ARABIC_INDIC = /[٠-٩۰-۹]/;

/** Every codepoint the screen is currently painting, from the document root. */
async function screenText(page: Page): Promise<string> {
  return page.evaluate(() => document.body.innerText);
}

async function expectNoArabicIndicDigits(page: Page, state: string) {
  const text = await screenText(page);
  const match = ARABIC_INDIC.exec(text);
  expect(
    match,
    match
      ? `Arabic-Indic digit "${match[0]}" rendered in the ${state} state, at ` +
        `…${text.slice(Math.max(0, match.index - 30), match.index + 30)}…`
      : '',
  ).toBeNull();
}

test.beforeEach(async ({ page }) => {
  await openTill(page);
  await page.waitForSelector('[data-region="rail"] [data-tab]');
});

test('no Arabic-Indic digit in the empty state', async ({ page }) => {
  await expectNoArabicIndicDigits(page, 'empty');
});

test('no Arabic-Indic digit in any category', async ({ page }) => {
  // Every item name and price in the fixture set passes through the grid here,
  // one category at a time, rather than only the eight that happen to be
  // visible on load.
  for (const category of categories) {
    await page.locator(`[data-tab="${category.id}"]`).click();
    await expectNoArabicIndicDigits(page, `${category.id} grid`);
  }
});

test('no Arabic-Indic digit in a populated order with a positive change', async ({
  page,
}) => {
  const grills = catalogItems.filter((i) => i.categoryId === 'grills').slice(0, 4);
  for (const item of grills) await page.locator(`[data-item="${item.id}"]`).click();
  await page.locator(`[data-item="${grills[0]!.id}"]`).click();

  await openKeypad(page);
  for (const key of ['9', '9', '9', '9', '9']) {
    await page.locator(`[data-key="${key}"]`).click();
  }
  await expect(page.locator('[data-region="change-window"]')).toHaveAttribute(
    'data-underpaid',
    'false',
  );
  await expectNoArabicIndicDigits(page, 'populated, positive change');
});

test('no Arabic-Indic digit in the underpayment state, where the minus sign lives', async ({
  page,
}) => {
  const dear = [...catalogItems].sort((a, b) => b.priceMinor - a.priceMinor)[0]!;
  await page.locator(`[data-tab="${dear.categoryId}"]`).click();
  await page.locator(`[data-item="${dear.id}"]`).click();
  await openKeypad(page);
  await page.locator('[data-key="1"]').click();
  await expect(page.locator('[data-region="change-window"]')).toHaveAttribute(
    'data-underpaid',
    'true',
  );
  await expectNoArabicIndicDigits(page, 'underpayment');
});

test('no Arabic-Indic digit at a five-digit total', async ({ page }) => {
  // The widest figures the screen can produce — where a formatter's locale
  // handling would show up first.
  const dear = [...catalogItems].sort((a, b) => b.priceMinor - a.priceMinor)[0]!;
  await page.locator(`[data-tab="${dear.categoryId}"]`).click();
  for (let i = 0; i < 12; i += 1) {
    await page.locator(`[data-item="${dear.id}"]`).click();
  }
  await expectNoArabicIndicDigits(page, 'five-digit total');
});

test('the keypad faces are Western digits', async ({ page }) => {
  await openKeypad(page);
  const faces = await page
    .locator('[data-key]')
    .evaluateAll((els) => els.map((el) => el.textContent ?? ''));
  expect(faces.length).toBeGreaterThan(0);
  for (const face of faces) expect(face).not.toMatch(ARABIC_INDIC);
});
