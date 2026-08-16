import { expect, test } from '@playwright/test';

import { installMockIpc } from './helpers/mockIpc';
import { figure, openTill, poundsFrom } from './helpers/seed';
import { FIXTURE_FIGURES, FIXTURE_SHIFT, seedDay } from '../fixtures/seedDay';

/*
 * T225 — a cashier reaches zero shift reports other than their own, by any
 * route (FR-090a, SC-009a).
 *
 * ---------------------------------------------------------------------------
 * THE ABSENCE OF A PICKER IS NOT A CONTROL
 * ---------------------------------------------------------------------------
 * This spec asserts both halves and treats them as different claims:
 *
 *   1. The interface offers a cashier no reports destination, no shift picker,
 *      and no date selection. That is the courtesy.
 *   2. The COMMANDS refuse regardless. `daily_sales_report`, `product_report`,
 *      and `list_shifts` reject a cashier outright, and `shift_report` rejects
 *      any shift but their own — and the mock reproduces those refusals
 *      faithfully, so driving the command directly fails here exactly as it
 *      would on the client's machine.
 *
 * Only the second is a control, which is why the last two tests exist.
 */

test.beforeEach(async ({ page }) => {
  await installMockIpc(page, {}, seedDay());
  await openTill(page, 'cashier');
});

test('a cashier is offered no reports destination at all (FR-035, T117)', async ({
  page,
}) => {
  // Not rendered disabled — absent. A disabled destination advertises a
  // section they cannot reach and invites them to ask why.
  await expect(page.locator('[data-nav="reports"]')).toHaveCount(0);
});

test('a cashier reaches their own shift report, from the shift and nowhere else', async ({
  page,
}) => {
  await page.locator('[data-nav="shift"]').click();
  await page.locator('[data-action="open-shift-report"]').click();

  await expect(page.locator('[data-screen="shift-report"]')).toBeVisible();
  expect(poundsFrom(await figure(page, 'expected'))).toBe(
    FIXTURE_FIGURES.expectedCashMinor,
  );
});

test('their own report carries no picker and no date selection (FR-090a, §C.1.6)', async ({
  page,
}) => {
  await page.locator('[data-nav="shift"]').click();
  await page.locator('[data-action="open-shift-report"]').click();

  // There is nothing to pick and no period to choose: the shift they are
  // standing in front of is the only one there is.
  await expect(page.locator('[data-screen="shift-picker"]')).toHaveCount(0);
  await expect(page.locator('[data-action="range-today"]')).toHaveCount(0);
  await expect(page.locator('[data-action="range-pick"]')).toHaveCount(0);
});

test('the three period reports refuse a cashier at the command (SC-009a)', async ({
  page,
}) => {
  /*
   * Driving the IPC surface directly, which is exactly the alternative route
   * FR-035 has in mind. A hidden rail entry does not stop this; the command
   * does, and that is the whole point of the requirement.
   */
  const refusals = await page.evaluate(async () => {
    const table = window.__POS_IPC__!;
    const results: string[] = [];
    for (const command of ['daily_sales_report', 'product_report', 'list_shifts']) {
      try {
        await table[command]!({
          from: '2026-08-16',
          to: '2026-08-16',
          userId: 'u-cashier',
        });
        results.push('ALLOWED');
      } catch (error) {
        results.push((error as { kind: string }).kind);
      }
    }
    return results;
  });

  expect(refusals).toEqual(['Unauthorized', 'Unauthorized', 'Unauthorized']);
});

test('another shift’s report refuses a cashier at the command (SC-009a)', async ({
  page,
}) => {
  const outcome = await page.evaluate(async (shiftId) => {
    const table = window.__POS_IPC__!;
    // A shift that is neither theirs nor open: closed by somebody else, and
    // not the one they just closed.
    const seed = (window as unknown as { __POS_SEED__: { shifts: unknown[] } })
      .__POS_SEED__;
    (seed.shifts as Record<string, unknown>[]).push({
      id: 'shift-other',
      openingFloatMinor: 0,
      openedByUserId: 'u-admin',
      openedAt: '2026-08-15T08:00:00',
      countedCashMinor: 0,
      closedByUserId: 'u-admin',
      closedAt: '2026-08-15T22:00:00',
    });

    try {
      await table.shift_report!({ shiftId: 'shift-other', userId: 'u-cashier' });
      return 'ALLOWED';
    } catch (error) {
      return (error as { kind: string }).kind;
    } finally {
      void shiftId;
    }
  }, FIXTURE_SHIFT);

  expect(outcome).toBe('Unauthorized');
});
