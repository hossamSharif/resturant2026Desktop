import { expect, test } from '@playwright/test';

import { defaultSeed, installMockIpc } from './helpers/mockIpc';
import { openTill, signInAs } from './helpers/seed';

/*
 * T119 — role access (FR-033, FR-034, FR-035, SC-009).
 *
 * SC-009 is absolute: a cashier reaches **zero** administrative sections, by
 * any route. This spec covers the two routes the interface exposes — the nav
 * rail, and a destination held over from a previous session.
 *
 * The third route is the IPC surface itself, and that is `cargo test`'s to
 * prove (`require_admin` in domain/mod.rs). Hiding is the courtesy; the command
 * check is the control.
 */

const ADMIN_DESTINATIONS = ['menu', 'staff', 'settings'];

test.beforeEach(async ({ page }) => {
  await installMockIpc(page, {}, defaultSeed());
});

test('an administrator reaches every administrative section (FR-034)', async ({ page }) => {
  await openTill(page, 'admin');

  for (const destination of ADMIN_DESTINATIONS) {
    await expect(page.locator(`[data-nav="${destination}"]`)).toBeVisible();
    await page.locator(`[data-nav="${destination}"]`).click();
    await expect(page.locator('[data-region="admin-frame"]')).toBeVisible();
    await page.locator('[data-nav="order"]').click();
  }
});

test('a cashier is shown no administrative destination at all (FR-035, SC-009)', async ({
  page,
}) => {
  await openTill(page, 'cashier');

  // Not rendered, rather than rendered disabled: disabled would advertise a
  // section they cannot reach and invite them to ask why. FR-035 wants it
  // unreachable, and the honest expression of "not for you" is absence.
  for (const destination of ADMIN_DESTINATIONS) {
    await expect(page.locator(`[data-nav="${destination}"]`)).toHaveCount(0);
  }
  await expect(page.locator('[data-nav="order"]')).toBeVisible();
});

test('a cashier keeps the till itself (FR-033)', async ({ page }) => {
  await openTill(page, 'cashier');
  await expect(page.locator('[data-region="grid"]')).toBeVisible();
  await expect(page.locator('[data-region="panel"]')).toBeVisible();
});

test('a destination held over from an admin session does not survive a cashier (FR-035)', async ({
  page,
}) => {
  // The alternative route the interface can actually produce: an administrator
  // navigates to settings, signs out, and a cashier signs in on the same
  // running application.
  await openTill(page, 'admin');
  await page.locator('[data-nav="settings"]').click();
  await expect(page.locator('[data-screen="settings"]')).toBeVisible();

  await page.locator('[data-nav="logout"]').click();
  await expect(page.locator('[data-screen="sign-in"]')).toBeVisible();

  /*
   * The shared helper, not a hand-rolled sign-in.
   *
   * This spelled the flow out — tap the name, key the PIN, press done — which
   * was fine until the flow gained a step. `signInAs` grew the confirm tap and
   * this did not, so it sat clicking a keypad that was not on screen yet. The
   * helper is the one place the sequence is written down; a spec that repeats
   * it is a second copy that drifts silently.
   */
  await signInAs(page, 'cashier');

  // Lands on the till, not on the settings screen the previous session left.
  await expect(page.locator('[data-region="grid"]')).toBeVisible();
  await expect(page.locator('[data-screen="settings"]')).toHaveCount(0);
});

test('the backup banner offers a manual backup to an administrator only (FR-011)', async ({
  page,
}) => {
  const reason = 'تعذّر حفظ النسخة الاحتياطية.';
  await installMockIpc(
    page,
    { run_backup: { outcome: 'Unavailable', reason } },
    defaultSeed(),
  );

  await openTill(page, 'cashier');
  await expect(page.locator('[data-region="backup-banner"]')).toBeVisible();
  // A cashier sees the warning — it is theirs to notice — but taking a backup
  // is an administrative act.
  await expect(page.locator('[data-action="backup-now"]')).toHaveCount(0);
  // And it never blocks them.
  await expect(page.locator('[data-region="grid"]')).toBeVisible();
});
