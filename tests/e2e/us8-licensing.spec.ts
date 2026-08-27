import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

import { MOCK_ACTIVATION_CODE, defaultSeed, installMockIpc, refuses } from './helpers/mockIpc';
import type { MockSeed } from './helpers/mockIpc';
import { openKeypad, openTill, seedOrder } from './helpers/seed';

/*
 * Story 8 — the free trial and offline activation (004).
 *
 * What this layer proves is what the SCREEN does: that the chip counts down,
 * that the block opens the licence surface instead of the generic refusal, that
 * the order survives that refusal, and that activating unblocks the till in
 * place. The derivations, the anchor merge and the clock are `cargo test`'s —
 * they need a vendor key and a machine identity, and neither exists in a
 * browser.
 *
 * **No spec here sells twenty times to reach the block.** The states are
 * reached by seeding the count, because twenty sales is twenty chances to fail
 * for a reason that has nothing to do with the screen under test.
 */

const ITEM = 'shawaya-dani';

/** A trial with `remaining` free orders left. */
function trialSeed(remaining: number, extra: Partial<MockSeed['licence']> = {}): MockSeed {
  const seed = defaultSeed();
  seed.licence = {
    ...seed.licence,
    status: 'trial',
    trialOrdersUsed: seed.licence.trialOrdersLimit - remaining,
    ordersRemaining: remaining,
    ...extra,
  };
  return seed;
}

/** Build an order and tap the commit button. */
async function attemptSale(page: Page): Promise<void> {
  await seedOrder(page, [ITEM]);
  await openKeypad(page);
  for (const digit of '90000') await page.locator(`[data-key="${digit}"]`).click();
  await page.locator('[data-action="commit-order"]').click();
}

/* ===========================================================================
 * The chip (FR-006, FR-007, FR-009)
 * ======================================================================== */

test('the trial chip shows what is left, in its resting tone', async ({ page }) => {
  await installMockIpc(page, {}, trialSeed(12));
  await openTill(page, 'cashier');

  const chip = page.locator('[data-region="trial-chip"]');
  await expect(chip).toBeVisible();
  await expect(chip).toHaveAttribute('data-tone', 'muted');
  await expect(page.locator('[data-figure="trial-remaining"]')).toHaveText('12');
});

test('the chip turns to its warning tone at five remaining (FR-007)', async ({ page }) => {
  await installMockIpc(page, {}, trialSeed(5));
  await openTill(page, 'cashier');

  await expect(page.locator('[data-region="trial-chip"]')).toHaveAttribute('data-tone', 'alert');
});

test('an activated machine carries no trial chip at all (FR-009)', async ({ page }) => {
  // A shop that has paid is not reminded of it on every order.
  const seed = defaultSeed();
  seed.licence = { ...seed.licence, status: 'active', expiresOn: '2027-08-26', daysRemaining: 365 };
  await installMockIpc(page, {}, seed);
  await openTill(page, 'cashier');

  await expect(page.locator('[data-region="trial-chip"]')).toHaveCount(0);
});

/* ===========================================================================
 * The one-time notice (FR-008)
 * ======================================================================== */

test('the notice fires near the end of the trial and carries the request code', async ({
  page,
}) => {
  await installMockIpc(page, {}, trialSeed(3, { shouldWarn: true }));
  await openTill(page, 'cashier');

  // It arrives BEFORE a sale is refused, which is the whole point: a shop
  // warned at the moment of refusal discovers it with a customer waiting.
  await expect(page.locator('[data-screen="licence-blocked"]')).toBeVisible();
  await expect(page.locator('[data-figure="licence-request"]')).toHaveText('4821-9077-3164');

  // Dismissible while the machine can still sell, and dismissing returns the
  // till to the item grid rather than to a dead end.
  await page.locator('[data-action="dismiss-licence"]').click();
  await expect(page.locator('[data-screen="licence-blocked"]')).toHaveCount(0);
});

test('the notice does not fire while there is plenty of trial left', async ({ page }) => {
  await installMockIpc(page, {}, trialSeed(12));
  await openTill(page, 'cashier');

  await expect(page.locator('[data-screen="licence-blocked"]')).toHaveCount(0);
});

/* ===========================================================================
 * The block (FR-010, FR-011, FR-012, FR-013, FR-015)
 * ======================================================================== */

test('a sale past the trial opens the licence surface, not the generic refusal', async ({
  page,
}) => {
  await installMockIpc(page, {}, trialSeed(0));
  await openTill(page, 'cashier');
  await attemptSale(page);

  await expect(page.locator('[data-screen="licence-blocked"]')).toBeVisible();
  // FR-011. A licence block is branched on `kind`, so it never lands in the
  // refusal slab, which offers `حسنًا` and nothing to act on.
  await expect(page.locator('[data-screen="commit-refused"]')).toHaveCount(0);
});

test('the refused order is still there, line for line (FR-012, SC-008)', async ({ page }) => {
  await installMockIpc(page, {}, trialSeed(0));
  await openTill(page, 'cashier');
  await attemptSale(page);

  await expect(page.locator('[data-screen="licence-blocked"]')).toBeVisible();
  // The order panel is beside the gate at full contrast, holding the sale the
  // cashier just built. `RESET` runs on the success path only.
  await expect(page.locator('[data-line]')).toHaveCount(1);
});

test('the frame stands while the gate is open (FR-015)', async ({ page }) => {
  await installMockIpc(page, {}, trialSeed(0));
  await openTill(page, 'cashier');
  await attemptSale(page);

  await expect(page.locator('[data-screen="licence-blocked"]')).toBeVisible();
  // Not a third full-screen takeover. The header and the nav rail are still
  // there, and the rail is still how the operator reaches the rest of the day.
  await expect(page.locator('[data-region="header"]')).toBeVisible();
  await expect(page.locator('[data-nav="shift"]')).toBeVisible();
});

test('a blocked till still reaches order history and shift close (FR-013, SC-007)', async ({
  page,
}) => {
  // The requirement most likely to be eroded later. A commercial control that
  // strands counted cash in an unreconciled drawer has created a data problem
  // to solve a billing one.
  await installMockIpc(page, {}, trialSeed(0));
  await openTill(page, 'cashier');
  await attemptSale(page);
  await expect(page.locator('[data-screen="licence-blocked"]')).toBeVisible();

  await page.locator('[data-nav="shift"]').click();
  await expect(page.locator('[data-action="open-history"]')).toBeVisible();
  await expect(page.locator('[data-action="open-close-shift"]')).toBeVisible();
});

test('the gate offers no way back while the machine cannot sell', async ({ page }) => {
  await installMockIpc(page, {}, trialSeed(0));
  await openTill(page, 'cashier');
  await attemptSale(page);

  // There is nothing to go back to: the grid behind it would accept taps that
  // produce the same refusal. The rail is the way out, and it is still there.
  await expect(page.locator('[data-action="dismiss-licence"]')).toHaveCount(0);
});

/* ===========================================================================
 * Activation (FR-020, FR-021, FR-024, FR-027)
 * ======================================================================== */

async function reachEntry(page: Page): Promise<void> {
  await page.locator('[data-action="open-licence-entry"]').click();
  await page.locator('[data-admin="u-admin"]').click();
  for (const digit of '4271') await page.locator(`[data-key="${digit}"]`).click();
  await page.locator('[data-key="done"]').click();
  await expect(page.locator('[data-screen="licence-activate"]')).toBeVisible();
}

test('activation needs an administrator PIN first, with a reason (FR-021)', async ({ page }) => {
  await installMockIpc(page, {}, trialSeed(0));
  await openTill(page, 'cashier');
  await attemptSale(page);

  await page.locator('[data-action="open-licence-entry"]').click();

  await expect(page.locator('[data-region="admin-auth"]')).toBeVisible();
  // §B.1.5 — a full sentence naming what is being authorized. An administrator
  // handed a bare PIN box will simply type it.
  await expect(page.locator('[data-figure="auth-reason"]')).toContainText('تفعيل');
});

test('a correct code unblocks the till in place, with no restart (FR-024)', async ({ page }) => {
  await installMockIpc(page, {}, trialSeed(0));
  await openTill(page, 'cashier');
  await attemptSale(page);
  await reachEntry(page);

  for (const digit of MOCK_ACTIVATION_CODE.replace(/-/g, '')) {
    await page.locator(`[data-key="${digit}"]`).click();
  }
  await page.locator('[data-action="submit-licence-code"]').click();

  await expect(page.locator('[data-screen="licence-activate"]')).toHaveCount(0);
  await expect(page.locator('[data-screen="licence-blocked"]')).toHaveCount(0);
  // Selling again, and no trial chip: the machine is activated.
  await expect(page.locator('[data-region="grid"]')).toBeVisible();
  await expect(page.locator('[data-region="trial-chip"]')).toHaveCount(0);
});

test('the entry is grouped as the request code is, and is only submittable at twelve digits', async ({
  page,
}) => {
  await installMockIpc(page, {}, trialSeed(0));
  await openTill(page, 'cashier');
  await attemptSale(page);
  await reachEntry(page);

  const submit = page.locator('[data-action="submit-licence-code"]');
  await expect(submit).toBeDisabled();

  for (const digit of '11112222') await page.locator(`[data-key="${digit}"]`).click();
  // Grouped four-four, mirroring the request code above it so the operator's
  // eye maps one onto the other.
  await expect(page.locator('[data-figure="licence-entry"]')).toHaveText('1111-2222');
  await expect(submit).toBeDisabled();

  for (const digit of '3333') await page.locator(`[data-key="${digit}"]`).click();
  await expect(page.locator('[data-figure="licence-entry"]')).toHaveText('1111-2222-3333');
  await expect(submit).toBeEnabled();
});

test('a wrong code is refused in place, and the code may be retried (FR-027)', async ({ page }) => {
  await installMockIpc(page, {}, trialSeed(0));
  await openTill(page, 'cashier');
  await attemptSale(page);
  await reachEntry(page);

  for (const digit of '000000000000') await page.locator(`[data-key="${digit}"]`).click();
  await page.locator('[data-action="submit-licence-code"]').click();

  // The refusal replaces the label rather than joining it, so nothing below it
  // shifts (FormKit's fixed label track).
  await expect(page.locator('[data-refusal="true"]')).toBeVisible();
  await expect(page.locator('[data-screen="licence-activate"]')).toBeVisible();
  // Cleared, ready to be typed again.
  await expect(page.locator('[data-figure="licence-entry"]')).toHaveText('');
});

test('a lockout is shown with its remaining time (FR-028)', async ({ page }) => {
  await installMockIpc(
    page,
    {
      activate_licence: refuses({
        kind: 'LockedOut',
        message: 'تم إيقاف الإدخال مؤقتًا بعد عدة محاولات. حاول بعد 60 ثانية.',
        seconds_remaining: 60,
      }),
    },
    trialSeed(0),
  );
  await openTill(page, 'cashier');
  await attemptSale(page);
  await reachEntry(page);

  for (const digit of '000000000000') await page.locator(`[data-key="${digit}"]`).click();
  await page.locator('[data-action="submit-licence-code"]').click();

  // Shown verbatim: the Rust message already says how long, which is what keeps
  // it from reading as an accusation (FR-098).
  await expect(page.locator('[data-refusal="true"]')).toContainText('60');
});

/* ===========================================================================
 * Renewal (FR-032, FR-033)
 * ======================================================================== */

test('the renewal notice appears inside the thirty-day window (FR-032)', async ({ page }) => {
  const seed = defaultSeed();
  seed.licence = {
    ...seed.licence,
    status: 'expiring',
    expiresOn: '2026-09-13',
    daysRemaining: 18,
  };
  await installMockIpc(page, {}, seed);
  await openTill(page, 'cashier');

  const banner = page.locator('[data-region="licence-banner"]');
  await expect(banner).toBeVisible();
  await expect(banner).toHaveAttribute('role', 'status');
  await expect(page.locator('[data-figure="licence-days"]')).toHaveText('18');
});

test('dismissing the renewal notice changes nothing but its own visibility (FR-033)', async ({
  page,
}) => {
  const seed = defaultSeed();
  seed.licence = {
    ...seed.licence,
    status: 'expiring',
    expiresOn: '2026-09-13',
    daysRemaining: 18,
  };
  await installMockIpc(page, {}, seed);
  await openTill(page, 'cashier');

  await page.locator('[data-action="dismiss-licence-banner"]').click();
  await expect(page.locator('[data-region="licence-banner"]')).toHaveCount(0);

  // Still selling. It is a notice, not an acknowledgement, and it silences
  // nothing.
  await seedOrder(page, [ITEM]);
  await expect(page.locator('[data-line]')).toHaveCount(1);
});

test('an expired term shows no strip — the gate says it once (FR-032)', async ({ page }) => {
  const seed = defaultSeed();
  seed.licence = {
    ...seed.licence,
    status: 'expired',
    expiresOn: '2026-08-01',
    daysRemaining: 0,
  };
  await installMockIpc(page, {}, seed);
  await openTill(page, 'cashier');
  await attemptSale(page);

  await expect(page.locator('[data-screen="licence-blocked"]')).toBeVisible();
  await expect(page.locator('[data-region="licence-banner"]')).toHaveCount(0);
});

/* ===========================================================================
 * Settings (FR-030)
 * ======================================================================== */

test('an administrator reaches the licence without being blocked first (FR-030)', async ({
  page,
}) => {
  // Without this, the only route to a licence would be to try to sell and be
  // refused — useless to a shop renewing three weeks early.
  await installMockIpc(page, {}, trialSeed(12));
  await openTill(page, 'admin');
  await page.locator('[data-nav="settings"]').click();

  const status = page.locator('[data-region="licence-status"]');
  await expect(status).toBeVisible();
  await expect(page.locator('[data-figure="licence-remaining"]')).toHaveText('12');
  await expect(page.locator('[data-figure="licence-request"]')).toHaveText('4821-9077-3164');
});
