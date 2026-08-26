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

test('the PIN pad keeps the digits in reading order (design-plan-002 §3.2)', async ({
  page,
}) => {
  /*
   * WHAT THIS ASSERTS CHANGED (FR-032, SC-010: updated, never deleted).
   *
   * It used to require every digit to sit at the same x in both pad modes —
   * the muscle-memory rule applied to the pad itself, when one component
   * served money and PIN entry and reused the `00` slot for `تم`.
   *
   * The PIN pad is now its own component, built to
   * `design/reference/login.png`: three columns rather than four, a clear key
   * where `00` was, and the confirm moved out of the grid to a full-width
   * button. The two pads are deliberately different shapes, so a comparison
   * between them is asserting that a change was not made.
   *
   * The muscle-memory concern survives and is what is checked now: within the
   * PIN pad, the digits run 1-9 in reading order with 0 beneath, which is the
   * arrangement on every telephone and every other PIN pad these staff have
   * used. A pad that scrambled them would fail here.
   */
  await installMockIpc(page, {}, incomplete());
  await page.goto('/');
  await page.locator('[data-control="restaurant-name"]').fill('مطعم النيل');
  await page.locator('[data-action="next"]').click();

  const pad = page.locator('[data-region="keypad"][data-mode="pin"]');
  await pad.waitFor();

  const rowsOf = async (digits: string) => {
    const seen: { digit: string; x: number; y: number }[] = [];
    for (const digit of digits) {
      const box = (await pad.locator(`[data-key="${digit}"]`).boundingBox())!;
      seen.push({ digit, x: Math.round(box.x), y: Math.round(box.y) });
    }
    return seen;
  };

  const keys = await rowsOf('123456789');

  // Three rows of three, each row further down the card than the last.
  for (const row of [0, 1, 2]) {
    const [a, b, c] = keys.slice(row * 3, row * 3 + 3);
    expect(a!.y, `row ${row} is not level`).toBe(b!.y);
    expect(b!.y).toBe(c!.y);
    // `dir="ltr"` on the pad: 1 2 3 runs left to right inside the RTL card.
    expect(a!.x).toBeLessThan(b!.x);
    expect(b!.x).toBeLessThan(c!.x);
  }
  expect(keys[0]!.y).toBeLessThan(keys[3]!.y);
  expect(keys[3]!.y).toBeLessThan(keys[6]!.y);

  // Zero sits under the 8, on the last row, between the two function keys.
  const zero = (await pad.locator('[data-key="0"]').boundingBox())!;
  expect(Math.round(zero.x)).toBe(keys[7]!.x);
  expect(Math.round(zero.y)).toBeGreaterThan(keys[6]!.y);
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
