import { expect, test } from '@playwright/test';

import { defaultSeed, installMockIpc, refuses } from './helpers/mockIpc';
import { openTill } from './helpers/seed';

/*
 * T140 — no open shift means no till, and a second open is refused
 * (FR-039, FR-040).
 *
 * Two claims, and they are different in kind:
 *
 *   FR-040 is about ABSENCE — with no open shift the till is not there to use.
 *          Not disabled, not empty, not an error: a different screen with
 *          exactly one action on it.
 *   FR-039 is about a CONSTRAINT — the second open shift is refused by the
 *          `one_open_shift` partial unique index rather than by an application
 *          check, so there is no window between reading and writing
 *          (data-model.md decision 4).
 */

function noShift() {
  return { ...defaultSeed(), shifts: [] };
}

test('with no open shift there is no till (FR-040)', async ({ page }) => {
  await installMockIpc(page, {}, noShift());
  await openTill(page, 'cashier');

  await expect(page.locator('[data-screen="shift-open"]')).toBeVisible();

  // The selling surface is ABSENT, not disabled — a disabled grid full of
  // untappable food is an invitation to keep tapping.
  await expect(page.locator('[data-region="grid"] [data-item]')).toHaveCount(0);
  await expect(page.locator('[data-region="panel"]')).toHaveCount(0);
  await expect(page.locator('[data-control="received"]')).toHaveCount(0);
});

test('the only action offered is opening a shift (FR-040)', async ({ page }) => {
  await installMockIpc(page, {}, noShift());
  await openTill(page, 'cashier');

  const actions = page.locator('[data-screen="shift-open"] [data-action]');
  await expect(actions).toHaveCount(1);
  await expect(actions).toHaveAttribute('data-action', 'open-shift');
});

test('the frame stays, so signing out is still possible (§B.1.1 rule 6)', async ({
  page,
}) => {
  // The shift-open screen takes the grid AND panel tracks, but not the header
  // or the rail — a cashier who reached the wrong terminal must be able to
  // leave without opening a shift they do not own.
  await installMockIpc(page, {}, noShift());
  await openTill(page, 'cashier');

  await expect(page.locator('[data-region="nav"]')).toBeVisible();
  await expect(page.locator('[data-nav="logout"]')).toBeVisible();

  await page.locator('[data-nav="logout"]').click();
  await expect(page.locator('[data-screen="sign-in"]')).toBeVisible();
});

test('a second open shift is refused, and the refusal names why (FR-039)', async ({
  page,
}) => {
  /*
   * The refusal is delivered by the mock as `Conflict`, mirroring what the
   * partial unique index produces in Rust.
   *
   * Reachable on one terminal only in the narrow window this spec constructs —
   * which is the point: `open_shift` does not `SELECT` first, so a screen that
   * saw `null` a moment ago can still be told no, and it has to have something
   * to say when it is.
   */
  await installMockIpc(
    page,
    {
      open_shift: refuses({
        kind: 'Conflict',
        message: 'توجد وردية مفتوحة بالفعل. أقفلها قبل فتح وردية جديدة.',
      }),
    },
    noShift(),
  );
  await openTill(page, 'cashier');

  await page.locator('[data-key="5"]').click();
  await page.locator('[data-action="open-shift"]').click();

  // The Arabic message is SHOWN, not recomposed — it already states what went
  // wrong and what to do (FR-098).
  const refusal = page.locator('[data-refusal="true"]');
  await expect(refusal).toBeVisible();
  await expect(refusal).toContainText('وردية مفتوحة');

  // And the screen is still usable: a refusal is not a dead end.
  await expect(page.locator('[data-action="open-shift"]')).toBeEnabled();
});

test('the shift destination is reachable once a shift is open (FR-040)', async ({
  page,
}) => {
  await installMockIpc(page, {}, defaultSeed());
  await openTill(page, 'cashier');

  await expect(page.locator('[data-region="grid"] [data-item]').first()).toBeVisible();

  await page.locator('[data-nav="shift"]').click();
  await expect(page.locator('[data-screen="shift-actions"]')).toBeVisible();

  // §B.1.0 — the interruption takes the grid track and the frame STAYS. The
  // order panel is still readable, at full contrast and undimmed.
  await expect(page.locator('[data-region="panel"]')).toBeVisible();
  await expect(page.locator('[data-region="nav"]')).toBeVisible();

  // …and `إلغاء` returns to the till without losing it.
  await page.locator('[data-action="cancel-shift"]').click();
  await expect(page.locator('[data-region="grid"] [data-item]').first()).toBeVisible();
});
