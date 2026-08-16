import { expect, test } from '@playwright/test';

import { defaultSeed, installMockIpc } from './helpers/mockIpc';
import { figure, openTill, poundsFrom } from './helpers/seed';
import { FIXTURE_SHIFT, closeFixtureShift, seedAllVoided } from '../fixtures/seedDay';

/*
 * T224 — the two designed zero states (FR-091, SC-025, §C.1.4).
 *
 * SC-025 says *in 100% of cases*, and §C.2 is right that the zero state is the
 * thing that gets skipped. There are two, and they are different:
 *
 *   1. A period with no sales. Every figure reads a real 0 and the LAYOUT IS
 *      UNCHANGED — the groups keep their headings and their zeros, because a
 *      report that shrinks when the number is zero teaches the reader that
 *      zero is a malfunction. It is a Sunday.
 *
 *   2. A shift where everything was voided. The harder one: every money figure
 *      is zero and the VOID COUNT IS NOT, so a screen showing only zeros would
 *      be actively wrong. The sentence under the answer names the one non-zero
 *      fact and points at it.
 */

test.describe('a period with no sales', () => {
  test.beforeEach(async ({ page }) => {
    // The default seed trades nothing — an open shift and no orders at all.
    await installMockIpc(page, {}, defaultSeed());
    await openTill(page, 'admin');
    await page.locator('[data-nav="reports"]').click();
  });

  test('the sales report reads zero without collapsing (FR-091)', async ({ page }) => {
    await expect(page.locator('[data-screen="daily-sales-report"]')).toBeVisible();

    expect(poundsFrom(await figure(page, 'answer-net'))).toBe(0);
    expect(poundsFrom(await figure(page, 'gross'))).toBe(0);
    expect(poundsFrom(await figure(page, 'discounts'))).toBe(0);
    expect(poundsFrom(await figure(page, 'net'))).toBe(0);
    expect(poundsFrom(await figure(page, 'cash'))).toBe(0);
    expect(poundsFrom(await figure(page, 'order-count'))).toBe(0);
    // No division by zero, and no `NaN` reaching the screen.
    expect(poundsFrom(await figure(page, 'average-ticket'))).toBe(0);

    // The layout is unchanged: every group is still on the screen, holding its
    // heading and its zeros. This is the assertion that a "no data" placeholder
    // would fail.
    for (const group of ['totals', 'sources', 'orders']) {
      await expect(page.locator(`[data-group="${group}"]`)).toBeVisible();
    }

    // What changes is the sentence, and it says what to do next.
    await expect(page.locator('[data-figure="sentence-net"]')).toContainText(
      'لم تُسجَّل مبيعات',
    );
    await expect(page.locator('[data-figure="sentence-net"]')).toContainText(
      'جرّب فترة أخرى',
    );
  });

  test('the product report says nothing sold rather than rendering an empty chart', async ({
    page,
  }) => {
    await page.locator('[data-tab-admin="products"]').click();

    await expect(page.locator('[data-group="products"]')).toContainText('لم يُبع أي صنف');
    // No hour rows at all — and no axis, gridline, or empty plot area standing
    // in for them, because none of those exists anywhere in this pass.
    await expect(page.locator('[data-hour]')).toHaveCount(0);
  });
});

test.describe('a shift where everything was voided', () => {
  test.beforeEach(async ({ page }) => {
    await installMockIpc(page, {}, closeFixtureShift(seedAllVoided(), 2_000));
    await openTill(page, 'admin');
    await page.locator('[data-nav="reports"]').click();
    await page.locator('[data-tab-admin="shifts"]').click();
    await page.locator(`[data-shift="${FIXTURE_SHIFT}"]`).click();
  });

  test('every money figure reads zero and the void count does not (SC-025)', async ({
    page,
  }) => {
    expect(poundsFrom(await figure(page, 'cash-sales'))).toBe(0);
    expect(poundsFrom(await figure(page, 'gross'))).toBe(0);
    expect(poundsFrom(await figure(page, 'discounts'))).toBe(0);
    expect(poundsFrom(await figure(page, 'net'))).toBe(0);
    // Only the opening float is left in the drawer.
    expect(poundsFrom(await figure(page, 'expected'))).toBe(2_000);

    // The one figure that is NOT zero — six orders were voided.
    expect(poundsFrom(await figure(page, 'void-count'))).toBe(6);
  });

  test('the sentence names the one non-zero fact and points at it (§C.1.4)', async ({
    page,
  }) => {
    const sentence = page.locator('[data-figure="sentence-variance"]');
    await expect(sentence).toContainText('لم تُسجَّل مبيعات');
    // A screen that showed only zeros here would be actively wrong, so the
    // sentence carries the count itself rather than leaving it to be found.
    await expect(sentence).toContainText('6');
  });

  test('the voids group is the only one with content, and it is not hidden', async ({
    page,
  }) => {
    // Every voided order is listed with its reason and who authorized it —
    // FR-086 wants them reported, not merely counted.
    await expect(page.locator('[data-line="void-1"]')).toContainText('طلب خاطئ');
    await expect(page.locator('[data-line="void-6"]')).toContainText('حسن');

    // …while the bank group holds its place with its designed empty sentence
    // rather than vanishing.
    await expect(page.locator('[data-group="bank"]')).toContainText(
      'لا توجد تحويلات بنكية',
    );
  });
});
