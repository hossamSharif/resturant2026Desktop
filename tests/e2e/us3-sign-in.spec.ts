import { expect, test } from '@playwright/test';

import { defaultSeed, installMockIpc, refuses } from './helpers/mockIpc';

/*
 * T118 — sign-in (FR-030, FR-030a, FR-031, SC-007).
 * Pass B, §B.1.2 — APPROVED 2026-08-15.
 *
 * The lockout's *mechanism* — five failures, 60 seconds, persisted across a
 * restart, per user — is `cargo test`'s to prove (domain/users.rs). This layer
 * proves what the SCREEN does when the command says `LockedOut`.
 */

test.beforeEach(async ({ page }) => {
  await installMockIpc(page, {}, defaultSeed());
});

test('the till is unreachable until somebody signs in (FR-030)', async ({ page }) => {
  await page.goto('/');

  await expect(page.locator('[data-screen="sign-in"]')).toBeVisible();
  await expect(page.locator('[data-region="grid"]')).toHaveCount(0);
  await expect(page.locator('[data-region="panel"]')).toHaveCount(0);
  await expect(page.locator('[data-region="nav"]')).toHaveCount(0);
});

test('name first, then PIN — never the other way round (FR-030, FR-030a)', async ({
  page,
}) => {
  await page.goto('/');

  // Step 1: names, and NO pad. A PIN entered first could only be used to
  // *search* for whoever it belonged to, and FR-030a permits two staff to share
  // one — so they would sign in as each other and every financial row would
  // name the wrong person.
  await expect(page.locator('[data-screen="sign-in"]')).toHaveAttribute('data-step', 'name');
  await expect(page.locator('[data-region="user-tiles"]')).toBeVisible();
  await expect(page.locator('[data-region="keypad"]')).toHaveCount(0);

  await page.locator('[data-user="u-admin"]').click();

  // Step 2: the pad, for the identity already chosen.
  await expect(page.locator('[data-screen="sign-in"]')).toHaveAttribute('data-step', 'pin');
  await expect(page.locator('[data-region="pin"]')).toBeVisible();
});

test('a correct PIN reaches the till (FR-030)', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-user="u-admin"]').click();
  for (const digit of '4271') await page.locator(`[data-key="${digit}"]`).click();
  await page.locator('[data-key="done"]').click();

  await expect(page.locator('[data-region="grid"]')).toBeVisible();
  await expect(page.locator('[data-screen="sign-in"]')).toHaveCount(0);
});

test('a wrong PIN is refused and the entry is cleared', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-user="u-admin"]').click();
  for (const digit of '0000') await page.locator(`[data-key="${digit}"]`).click();
  await page.locator('[data-key="done"]').click();

  await expect(page.locator('[data-region="pin-notice"]')).not.toHaveText('');
  await expect(page.locator('[data-region="pin"]')).toHaveAttribute('data-length', '0');
  await expect(page.locator('[data-region="grid"]')).toHaveCount(0);
});

test('a lockout says how long remains AND offers the way out (FR-031, §B.3)', async ({
  page,
}) => {
  await installMockIpc(
    page,
    {
      sign_in: refuses({
        kind: 'LockedOut',
        message: 'تم إيقاف الإدخال مؤقتًا.',
        seconds_remaining: 43,
      }),
    },
    defaultSeed(),
  );
  await page.goto('/');
  await page.locator('[data-user="u-admin"]').click();
  for (const digit of '0000') await page.locator(`[data-key="${digit}"]`).click();
  await page.locator('[data-key="done"]').click();

  const notice = page.locator('[data-region="pin-notice"]');
  await expect(notice).toContainText('43');
  // The alternative is in the SAME sentence, not implied: the per-user lockout
  // exists precisely so someone else can sign in during a rush.
  await expect(notice).toContainText('مستخدمًا آخر');
});

test('a lockout does not read as an accusation — muted, not alert (§B.1.2)', async ({
  page,
}) => {
  await installMockIpc(
    page,
    {
      sign_in: refuses({
        kind: 'LockedOut',
        message: 'تم إيقاف الإدخال مؤقتًا.',
        seconds_remaining: 43,
      }),
    },
    defaultSeed(),
  );
  await page.goto('/');
  await page.locator('[data-user="u-admin"]').click();
  for (const digit of '0000') await page.locator(`[data-key="${digit}"]`).click();
  await page.locator('[data-key="done"]').click();

  // Red is reserved for an underpayment — money going wrong. A cashier who
  // mistyped a PIN during a rush has not done anything wrong.
  const colour = await page
    .locator('[data-region="pin-notice"]')
    .evaluate((el) => getComputedStyle(el).color);
  const alert = await page.evaluate(() => {
    const probe = document.createElement('span');
    probe.style.color = 'var(--color-alert)';
    document.body.append(probe);
    const value = getComputedStyle(probe).color;
    probe.remove();
    return value;
  });
  expect(colour).not.toBe(alert);
});

test('the countdown is live, not a stale number (§B.3, Change 3)', async ({ page }) => {
  await installMockIpc(
    page,
    {
      sign_in: refuses({
        kind: 'LockedOut',
        message: 'تم إيقاف الإدخال مؤقتًا.',
        seconds_remaining: 43,
      }),
    },
    defaultSeed(),
  );
  await page.goto('/');
  await page.locator('[data-user="u-admin"]').click();
  for (const digit of '0000') await page.locator(`[data-key="${digit}"]`).click();
  await page.locator('[data-key="done"]').click();

  const notice = page.locator('[data-region="pin-notice"]');
  await expect(notice).toContainText('43');
  // A cashier watching a number that does not move cannot tell whether the
  // lockout is still in force.
  await expect(notice).toContainText('41', { timeout: 5_000 });
});

test('a cashier can go back and choose another name', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-user="u-admin"]').click();
  await expect(page.locator('[data-screen="sign-in"]')).toHaveAttribute('data-step', 'pin');

  await page.locator('[data-action="back-to-names"]').click();
  await expect(page.locator('[data-screen="sign-in"]')).toHaveAttribute('data-step', 'name');
  await expect(page.locator('[data-user="u-cashier"]')).toBeVisible();
});

test('the role is a word on every tile, not a colour alone (FR-098, SC-029)', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.locator('[data-user="u-admin"]')).toContainText('مدير');
  await expect(page.locator('[data-user="u-cashier"]')).toContainText('كاشير');
});

test('signing out returns to sign-in and clears the session (FR-030)', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-user="u-admin"]').click();
  for (const digit of '4271') await page.locator(`[data-key="${digit}"]`).click();
  await page.locator('[data-key="done"]').click();
  await expect(page.locator('[data-region="grid"]')).toBeVisible();

  await page.locator('[data-nav="logout"]').click();
  await expect(page.locator('[data-screen="sign-in"]')).toBeVisible();
  await expect(page.locator('[data-region="grid"]')).toHaveCount(0);
});
