import { expect, test } from '@playwright/test';

import { defaultSeed, installMockIpc } from './helpers/mockIpc';
import { openTill } from './helpers/seed';

/*
 * T094 — items (FR-018, FR-019, FR-020, FR-021, FR-022, FR-093b).
 * Pass A, §A.1.1 / §A.1.2 / §A.1.4 / §A.3 — APPROVED 2026-08-15.
 */

const openItems = async (page: import('@playwright/test').Page) => {
  await openTill(page);
  await page.locator('[data-nav="menu"]').click();
  await page.locator('[data-tab-admin="items"]').click();
  await expect(page.locator('[data-screen="items"]')).toBeVisible();
};

function smallMenu() {
  const seed = defaultSeed();
  seed.categories = [
    { id: 'grills', name: 'مشويات', displayOrder: 1, isActive: true },
    { id: 'cold-drinks', name: 'مشروبات باردة', displayOrder: 2, isActive: true },
  ];
  seed.items = [
    {
      id: 'tikka',
      name: 'تكة لحم',
      priceMinor: 3_200,
      categoryId: 'grills',
      imageFilename: 'tikka.webp',
      isAvailable: true,
      isActive: true,
    },
    {
      id: 'karkade',
      name: 'كركديه',
      priceMinor: 700,
      categoryId: 'cold-drinks',
      imageFilename: null,
      isAvailable: true,
      isActive: true,
    },
  ];
  return seed;
}

test.beforeEach(async ({ page }) => {
  await installMockIpc(page, {}, smallMenu());
});

test('an item is created with a price entered on the keypad (FR-018, FR-096)', async ({
  page,
}) => {
  await openItems(page);

  await page.locator('[data-action="new-item"]').click();
  await page.locator('[data-control="item-name"]').fill('كباب حلة');

  // The price field is a BUTTON, not a text input: the on-screen pad is the
  // only entry path, so a hardware keyboard cannot become a second one.
  const price = page.locator('[data-control="item-price"]');
  await expect(price).toHaveJSProperty('tagName', 'BUTTON');
  await price.click();
  for (const digit of '4500') await page.locator(`[data-key="${digit}"]`).click();
  await page.keyboard.press('Escape');

  await page.locator('[data-action="save-item"]').click();
  await expect(page.locator('[data-entry]').filter({ hasText: 'كباب حلة' })).toHaveCount(1);
});

test('the price keypad offers no decimal separator (FR-093b, SC-012a)', async ({
  page,
}) => {
  await openItems(page);
  await page.locator('[data-action="new-item"]').click();
  await page.locator('[data-control="item-price"]').click();

  const pad = page.locator('[data-region="keypad-float"]');
  await expect(pad).toBeVisible();
  await expect(pad.locator('[data-key="."]')).toHaveCount(0);
  await expect(pad.locator('[data-key=","]')).toHaveCount(0);
});

test('the category field is a plate row, not a select (§A.3, Change 2)', async ({
  page,
}) => {
  await openItems(page);
  await page.locator('[data-action="new-item"]').click();

  // A native <select> opens an OS-drawn list this design system cannot style —
  // rounded corners and a shadow on Windows, breaking two of §0's absolutes —
  // and its affordance is a glyph, which fails FR-098 outright.
  await expect(page.locator('[data-screen="item-form"] select')).toHaveCount(0);

  const picker = page.locator('[data-region="category-picker"]');
  await expect(picker.locator('[data-category-choice]')).toHaveCount(2);
  await expect(picker.locator('[data-category-choice="grills"]')).toContainText('مشويات');

  // Selection lights the category's own plate — the till band's grammar.
  await picker.locator('[data-category-choice="cold-drinks"]').click();
  await expect(picker.locator('[data-category-choice="cold-drinks"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test('an item with no image shows the real plate, not a placeholder (FR-021, §A.1.4)', async ({
  page,
}) => {
  await openItems(page);
  await page.locator('[data-control="open-karkade"]').click();

  const slot = page.locator('[data-region="image-slot"]');
  await expect(slot).toHaveAttribute('data-has-image', 'false');

  // The administrator sees the DESIGNED tile the till will render — a
  // category-coloured plate with the name on it — not a grey box and not a
  // camera glyph, which would be an icon-only affordance.
  const plate = page.locator('[data-figure="image-plate"]');
  await expect(plate).toContainText('كركديه');
  const background = await plate.evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(background).not.toBe('rgba(0, 0, 0, 0)');
});

test('the image slot is the same size in both states (FR-099)', async ({ page }) => {
  await openItems(page);

  await page.locator('[data-control="open-karkade"]').click();
  const without = await page.locator('[data-region="image-slot"]').boundingBox();
  await page.locator('[data-action="cancel-item"]').click();

  await page.locator('[data-control="open-tikka"]').click();
  const with_ = await page.locator('[data-region="image-slot"]').boundingBox();

  // Choosing an image must shift nothing on the form.
  expect(with_?.width).toBe(without?.width);
  expect(with_?.height).toBe(without?.height);
});

test('availability and activity are two different controls (FR-022, FR-025)', async ({
  page,
}) => {
  await openItems(page);

  // "We ran out tonight" and "we stopped selling this" are not the same
  // decision, and collapsing them into one control would lose that.
  await expect(page.locator('[data-action="available-tikka"]')).toContainText('نفد اليوم');
  await expect(page.locator('[data-action="toggle-tikka"]')).toContainText('إيقاف');
});

test('an unavailable item stays on the till, dimmed and untappable (FR-022)', async ({
  page,
}) => {
  await openItems(page);
  await page.locator('[data-action="available-tikka"]').click();
  await expect(page.locator('[data-action="available-tikka"]')).toContainText('متوفر');

  await page.locator('[data-nav="order"]').click();
  await page.locator('[data-tab="grills"]').click();

  // Present, because a cashier who cannot see it keeps looking for it — and
  // NOT addable, because it is not for sale.
  const card = page.locator('[data-item="tikka"]');
  await expect(card).toBeVisible();
  await expect(card.locator('[data-control="add"]')).toBeDisabled();
});

test('an inactive item leaves the till entirely (FR-025)', async ({ page }) => {
  await openItems(page);
  await page.locator('[data-action="toggle-tikka"]').click();

  await page.locator('[data-nav="order"]').click();
  await page.locator('[data-tab="grills"]').click();
  await expect(page.locator('[data-item="tikka"]')).toHaveCount(0);
});

test('a new item cannot be created before a category exists', async ({ page }) => {
  const seed = smallMenu();
  seed.categories = [];
  seed.items = [];
  await installMockIpc(page, {}, seed);
  await openItems(page);

  // The zero state says what to do next rather than offering a form that
  // cannot be completed.
  await expect(page.locator('[data-action="new-item"]')).toBeDisabled();
  await expect(page.locator('[data-region="entries-empty"]')).toContainText('أضف قسمًا أولًا');
});
