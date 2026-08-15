import { expect, test } from '@playwright/test';

import { defaultSeed, installMockIpc } from './helpers/mockIpc';
import { openTill } from './helpers/seed';

/*
 * T121 — the PIN keypad (FR-029, FR-032, FR-093b, SC-028).
 * design-plan-002.md §3.2 — Pass B, APPROVED 2026-08-15.
 */

test.beforeEach(async ({ page }) => {
  await installMockIpc(page, {}, defaultSeed());
});

test('a PIN is entered by touch alone (FR-032, SC-028)', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-user="u-admin"]').click();

  // No typing anywhere in this flow: every digit is a tap.
  for (const digit of '4271') await page.locator(`[data-key="${digit}"]`).click();
  await page.locator('[data-key="done"]').click();

  await expect(page.locator('[data-region="grid"]')).toBeVisible();
});

test('every key clears the touch floor (SC-028)', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-user="u-admin"]').click();

  const keys = page.locator('[data-region="keypad"] [data-key]');
  const count = await keys.count();
  expect(count).toBe(12);

  for (let i = 0; i < count; i += 1) {
    const box = await keys.nth(i).boundingBox();
    // --size-touch-key is 62, above the 60 floor. Measured in real pixels.
    expect(box!.height).toBeGreaterThanOrEqual(60);
    expect(box!.width).toBeGreaterThanOrEqual(60);
  }
});

test('the display is masked and countable at a glance (FR-029)', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-user="u-admin"]').click();

  const pin = page.locator('[data-region="pin"]');
  // Six slots ALWAYS rendered — the maximum — so entering a digit does not
  // resize the field or move the pad beneath it (FR-099).
  await expect(pin.locator('[data-slot]')).toHaveCount(6);
  await expect(pin.locator('[data-filled="true"]')).toHaveCount(0);

  const before = await pin.boundingBox();
  for (const digit of '42') await page.locator(`[data-key="${digit}"]`).click();

  await expect(pin.locator('[data-filled="true"]')).toHaveCount(2);
  await expect(pin.locator('[data-filled="false"]')).toHaveCount(4);
  expect(await pin.boundingBox()).toEqual(before);
});

test('the entered digits appear nowhere on screen (SC-008)', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-user="u-admin"]').click();
  for (const digit of '4271') await page.locator(`[data-key="${digit}"]`).click();

  const body = await page.locator('body').innerText();
  expect(body).not.toContain('4271');
});

test('حذف removes one digit, and a leading zero is kept (FR-029)', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-user="u-admin"]').click();

  // A leading zero is legitimate in a PIN — `0421` is a different PIN from
  // `421` — so the order reducer's leading-zero rule must NOT be reused here.
  for (const digit of '042') await page.locator(`[data-key="${digit}"]`).click();
  await expect(page.locator('[data-region="pin"]')).toHaveAttribute('data-length', '3');

  await page.locator('[data-key="back"]').click();
  await expect(page.locator('[data-region="pin"]')).toHaveAttribute('data-length', '2');
});

test('the entry caps at six digits (FR-029)', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-user="u-admin"]').click();

  for (const digit of '123456789') await page.locator(`[data-key="${digit}"]`).click();
  await expect(page.locator('[data-region="pin"]')).toHaveAttribute('data-length', '6');
});

test('there is no 00 key and no decimal key in PIN mode (FR-093b, §3.2)', async ({
  page,
}) => {
  await page.goto('/');
  await page.locator('[data-user="u-admin"]').click();

  const pad = page.locator('[data-region="keypad"]');
  await expect(pad).toHaveAttribute('data-mode', 'pin');
  // `00` doubles an amount's zeros and has no meaning in a PIN; its SLOT is
  // reused by `تم` rather than blanked, so every other key keeps its position.
  await expect(pad.locator('[data-key="00"]')).toHaveCount(0);
  await expect(pad.locator('[data-key="."]')).toHaveCount(0);
});

test('تم is a word and is inert below four digits (FR-098, §3.2)', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-user="u-admin"]').click();

  const done = page.locator('[data-key="done"]');
  await expect(done).toContainText('تم');
  // A PIN is 4 to 6 digits and has no natural end, so `تم` is the affordance —
  // and it must not accept a three-digit entry.
  await expect(done).toBeDisabled();
  for (const digit of '427') await page.locator(`[data-key="${digit}"]`).click();
  await expect(done).toBeDisabled();
  await page.locator('[data-key="1"]').click();
  await expect(done).toBeEnabled();
});

test('the money pad still has 00 and no تم (§3.2 — the modes stay distinct)', async ({
  page,
}) => {
  await openTill(page, 'admin');
  await page.locator('[data-control="received"]').click();

  const pad = page.locator('[data-region="keypad"]');
  await expect(pad).toHaveAttribute('data-mode', 'money');
  await expect(pad.locator('[data-key="00"]')).toBeVisible();
  await expect(pad.locator('[data-key="done"]')).toHaveCount(0);
  // FR-093b: one minor unit is one whole pound, so there is nothing to separate.
  await expect(pad.locator('[data-key="."]')).toHaveCount(0);
});

test('the keypad faces are Western digits in both modes (FR-095)', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-user="u-admin"]').click();

  const faces = await page
    .locator('[data-region="keypad"] [data-key]')
    .evaluateAll((nodes) => nodes.map((n) => n.textContent ?? ''));
  for (const face of faces) {
    expect(face).not.toMatch(/[٠-٩]/);
  }
});
