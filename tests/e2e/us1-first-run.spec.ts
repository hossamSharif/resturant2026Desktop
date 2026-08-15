import { expect, test } from '@playwright/test';

import { defaultSeed, installMockIpc, refuses } from './helpers/mockIpc';
import { openTill } from './helpers/seed';

/*
 * T062 — the first-run wizard (FR-004, FR-005, FR-006, SC-001).
 *
 * Layer 1: the interface behaviour. The *persistence* claims — that an
 * interrupted wizard leaves zero administrators on disk, and that the flag and
 * the administrator are written in one transaction — belong to `cargo test`
 * (domain/system.rs) and to layer 2 (`tests/e2e-app/first-run.spec.ts`),
 * because proving them against a mock would prove the mock.
 */

/** A seed whose first run has NOT been completed. */
function incomplete() {
  const seed = defaultSeed();
  seed.settings.first_run_complete = '0';
  seed.settings.restaurant_name = null;
  return seed;
}

test('an unconfigured machine opens the wizard, not the till (FR-004)', async ({
  page,
}) => {
  await installMockIpc(page, {}, incomplete());
  await page.goto('/');

  await expect(page.locator('[data-screen="first-run"]')).toBeVisible();
  await expect(page.locator('[data-region="grid"]')).toHaveCount(0);
});

test('the wizard reaches a working till in two steps (SC-001)', async ({ page }) => {
  await installMockIpc(page, {}, incomplete());
  await page.goto('/');

  // Step 1 — the restaurant name.
  await expect(page.locator('[data-screen="first-run"]')).toHaveAttribute('data-step', '1');
  await page.locator('[data-control="restaurant-name"]').fill('مطعم النيل');
  await page.locator('[data-action="next"]').click();

  // Step 2 — the first administrator and a PIN, by touch alone.
  await expect(page.locator('[data-screen="first-run"]')).toHaveAttribute('data-step', '2');
  await page.locator('[data-control="admin-name"]').fill('حسن');
  for (const digit of '4271') {
    await page.locator(`[data-key="${digit}"]`).click();
  }

  await expect(page.locator('[data-region="pin"]')).toHaveAttribute('data-length', '4');
  await page.locator('[data-key="done"]').click();

  // The claim SC-001 actually makes: a working till, from an empty machine, in
  // two steps and by touch alone. `complete_first_run` flips the seed, the
  // startup sequence re-runs, and the wizard is gone for good (FR-006).
  await expect(page.locator('[data-region="grid"]')).toBeVisible();
  await expect(page.locator('[data-screen="first-run"]')).toHaveCount(0);
  await expect(page.locator('[data-region="nav"]')).toBeVisible();
});

test('the PIN is masked and never rendered as digits (FR-029, SC-008)', async ({
  page,
}) => {
  await installMockIpc(page, {}, incomplete());
  await page.goto('/');
  await page.locator('[data-control="restaurant-name"]').fill('مطعم النيل');
  await page.locator('[data-action="next"]').click();

  for (const digit of '4271') await page.locator(`[data-key="${digit}"]`).click();

  // Four slots filled, two empty — and the entered digits appear nowhere in
  // the rendered text of the entry region.
  const pin = page.locator('[data-region="pin"]');
  await expect(pin.locator('[data-filled="true"]')).toHaveCount(4);
  await expect(pin.locator('[data-filled="false"]')).toHaveCount(2);
  await expect(pin).not.toContainText('4271');
});

test('the PIN pad offers no 00 key and confirms only at four digits (FR-029, FR-032)', async ({
  page,
}) => {
  await installMockIpc(page, {}, incomplete());
  await page.goto('/');
  await page.locator('[data-control="restaurant-name"]').fill('مطعم النيل');
  await page.locator('[data-action="next"]').click();

  // `00` doubles an amount's zeros and has no meaning in a PIN. Its SLOT is
  // reused by `تم` rather than blanked, so every other key keeps its position.
  await expect(page.locator('[data-region="keypad"] [data-key="00"]')).toHaveCount(0);
  await expect(page.locator('[data-key="done"]')).toBeVisible();

  // Inert below the minimum length — a PIN has no natural end, so `تم` is the
  // affordance and it must not accept a three-digit entry.
  await expect(page.locator('[data-key="done"]')).toBeDisabled();
  for (const digit of '427') await page.locator(`[data-key="${digit}"]`).click();
  await expect(page.locator('[data-key="done"]')).toBeDisabled();
  await page.locator('[data-key="1"]').click();
  await expect(page.locator('[data-key="done"]')).toBeEnabled();
});

test('every key sits in the same place in both pad modes (design-plan-002 §3.2)', async ({
  page,
}) => {
  // The muscle-memory rule applied to the pad itself. If PIN mode moved the
  // digits, a cashier who learned the money pad would have to relearn it.
  await installMockIpc(page, {}, defaultSeed());
  await openTill(page);
  await page.locator('[data-control="received"]').click();

  const moneyBoxes: Record<string, number> = {};
  for (const digit of '0123456789') {
    const box = await page.locator(`[data-key="${digit}"]`).boundingBox();
    moneyBoxes[digit] = box!.x;
  }

  await installMockIpc(page, {}, incomplete());
  await page.goto('/');
  await page.locator('[data-control="restaurant-name"]').fill('مطعم النيل');
  await page.locator('[data-action="next"]').click();

  // The pads are in different places on screen, so compare the RELATIVE order
  // of the digit columns rather than absolute coordinates.
  const pinOrder: string[] = [];
  for (const digit of '0123456789') {
    const box = await page.locator(`[data-key="${digit}"]`).boundingBox();
    pinOrder.push(`${digit}:${Math.round(box!.x)}`);
  }
  const moneyOrder = Object.entries(moneyBoxes)
    .sort((a, b) => a[1] - b[1])
    .map(([d]) => d);
  const pinSorted = pinOrder
    .map((entry) => entry.split(':'))
    .sort((a, b) => Number(a[1]) - Number(b[1]))
    .map(([d]) => d);

  expect(pinSorted).toEqual(moneyOrder);
});

test('there is no seeded account and no default PIN anywhere (FR-005)', async ({
  page,
}) => {
  await installMockIpc(page, {}, incomplete());
  await page.goto('/');

  // The wizard asks for a name and a PIN. It never offers one, never prefills
  // one, and never shows a "default" to change — losing the only administrator
  // PIN means restoring from a backup (FR-027), so a seeded one would be a
  // permanent unlocked door.
  const body = await page.locator('body').innerText();
  expect(body).not.toMatch(/\b(0000|1234|admin|default)\b/i);
});

test('a refusal from the native layer is shown, not replaced (FR-098)', async ({
  page,
}) => {
  const message = 'تم إعداد المطعم بالفعل. سجّل الدخول بحساب المدير.';
  await installMockIpc(
    page,
    { complete_first_run: refuses({ kind: 'Conflict', message }) },
    incomplete(),
  );
  await page.goto('/');

  await page.locator('[data-control="restaurant-name"]').fill('مطعم النيل');
  await page.locator('[data-action="next"]').click();
  await page.locator('[data-control="admin-name"]').fill('حسن');
  for (const digit of '4271') await page.locator(`[data-key="${digit}"]`).click();
  await page.locator('[data-action="finish"]').click();

  // The Rust message already says what went wrong AND what to do. Composing a
  // second wording here would give one failure two messages, only one reviewed.
  await expect(page.locator('[data-screen="first-run"]')).toContainText(message);
});

test('the wizard is never shown once first run is complete (FR-006)', async ({
  page,
}) => {
  await installMockIpc(page, {}, defaultSeed());
  await openTill(page);

  await expect(page.locator('[data-screen="first-run"]')).toHaveCount(0);
  await expect(page.locator('[data-region="grid"]')).toBeVisible();
});
