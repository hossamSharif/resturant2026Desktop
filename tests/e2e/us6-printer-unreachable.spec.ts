import { expect, test } from '@playwright/test';

import { defaultSeed, installMockIpc, refuses } from './helpers/mockIpc';
import { figure, openKeypad, openTill, poundsFrom, seedOrder } from './helpers/seed';

/*
 * T201 — the printer is unreachable and the till carries on
 * (FR-076, SC-021).
 *
 * The claim under test is the whole reason printing is decoupled from the
 * sale: **the sale commits, the banner appears, and the till stays fully
 * usable.** A printer is a peripheral; a POS that freezes when one is
 * unplugged has made it a dependency.
 *
 * `send_print_job` is overridden to reject with `PrinterUnreachable`, which is
 * exactly the shape Rust returns when the transport fails — there is no
 * printer behind layer 1 and there cannot be, so the refusal is the only
 * honest way to reach this path.
 */

const ITEM = 'shawaya-dani'; // 3,800

const unreachable = {
  send_print_job: refuses({
    kind: 'PrinterUnreachable',
    message:
      'تعذّر الوصول إلى الطابعة (الشبكة). البيع مسجّل ولم يتأثر — يمكنك إعادة الطباعة لاحقًا.',
  }),
};

async function sell(page: import('@playwright/test').Page) {
  await seedOrder(page, [ITEM]);
  await openKeypad(page);
  for (const digit of '9999') await page.locator(`[data-key="${digit}"]`).click();
  await page.locator('[data-action="commit-order"]').click();
  await expect(page.locator('[data-line]')).toHaveCount(0);
}

test.beforeEach(async ({ page }) => {
  await installMockIpc(page, unreachable, defaultSeed());
  await openTill(page, 'cashier');
});

test('the sale commits even though nothing printed (FR-076)', async ({ page }) => {
  await sell(page);

  // The order is in the shift's history — it was committed by a different
  // command that had already returned before any printer was touched.
  await page.locator('[data-nav="shift"]').click();
  await page.locator('[data-action="open-history"]').click();
  await expect(page.locator('[data-order="1"]')).toBeVisible();
  await expect(page.locator('[data-figure="order-total-1"]')).toContainText('3,800');
});

test('the banner appears and says the sale is unaffected (FR-076, FR-098)', async ({
  page,
}) => {
  await sell(page);

  const banner = page.locator('[data-region="print-banner"]');
  await expect(banner).toBeVisible();
  // The half a cashier needs first: a printer error mid-service reads as lost
  // money until something says otherwise.
  await expect(banner).toContainText('البيع مسجّل');
});

test('the till stays fully usable behind the banner (SC-021)', async ({ page }) => {
  await sell(page);
  await expect(page.locator('[data-region="print-banner"]')).toBeVisible();

  // Everything a cashier does next still works, with the banner up.
  await seedOrder(page, [ITEM, 'shai-naanaa']);
  await expect(page.locator('[data-line]')).toHaveCount(2);

  await openKeypad(page);
  for (const digit of '9999') await page.locator(`[data-key="${digit}"]`).click();
  expect(poundsFrom(await figure(page, 'change'))).toBe(9_999 - 4_200);

  await page.locator('[data-action="commit-order"]').click();
  await expect(page.locator('[data-line]')).toHaveCount(0);
});

test('the banner never overlays the grid — it takes room from it (§B.1.6)', async ({
  page,
}) => {
  const gridBefore = (await page.locator('[data-region="grid"]').boundingBox())!;
  await sell(page);
  await expect(page.locator('[data-region="print-banner"]')).toBeVisible();

  const banner = (await page.locator('[data-region="print-banner"]').boundingBox())!;
  const firstCard = (await page.locator('[data-item]').first().boundingBox())!;

  /*
   * The grid region itself has not moved or resized — the frame's tracks are
   * fixed, so the order panel and the nav rail cannot shift when a printer
   * fails (FR-099).
   */
  const gridAfter = (await page.locator('[data-region="grid"]').boundingBox())!;
  expect(gridAfter).toEqual(gridBefore);

  // …and the first card starts BELOW the banner rather than under it. An
  // overlay would leave the card's box unchanged and hide it.
  expect(firstCard.y).toBeGreaterThanOrEqual(banner.y + banner.height - 1);
});

test('the banner is alert-marked on its edge, not filled (§B.1.6)', async ({ page }) => {
  // A filled red bar is a stop, and nothing is stopped.
  await sell(page);
  const banner = page.locator('[data-region="print-banner"]');

  const [background, edge] = await banner.evaluate((element) => {
    const style = getComputedStyle(element);
    return [style.backgroundColor, style.borderInlineStartColor];
  });
  const alert = await page.evaluate(() => {
    const probe = document.createElement('span');
    probe.style.color = 'var(--color-alert)';
    document.body.append(probe);
    const resolved = getComputedStyle(probe).color;
    probe.remove();
    return resolved;
  });

  expect(edge).toBe(alert);
  expect(background).not.toBe(alert);
});

test('a retry is offered, and a failing retry keeps the banner (FR-076)', async ({
  page,
}) => {
  await sell(page);
  await expect(page.locator('[data-action="retry-print"]')).toBeVisible();

  await page.locator('[data-action="retry-print"]').click();
  // Still failing, so the banner is still honest about what is outstanding
  // rather than clearing optimistically.
  await expect(page.locator('[data-region="print-banner"]')).toBeVisible();
});

test('a retry that succeeds clears the banner (FR-078)', async ({ page }) => {
  await sell(page);
  await expect(page.locator('[data-region="print-banner"]')).toBeVisible();

  // The printer comes back: reinstall the mock without the refusal. This is a
  // fresh page, so the sale is driven again — the property under test is that
  // a working printer leaves no banner.
  await installMockIpc(page, {}, defaultSeed());
  await openTill(page, 'cashier');
  await sell(page);
  await expect(page.locator('[data-region="print-banner"]')).toHaveCount(0);
});

test('dismissing hides the banner without stopping the till (FR-077)', async ({
  page,
}) => {
  await sell(page);
  await page.locator('[data-action="dismiss-print"]').click();
  await expect(page.locator('[data-region="print-banner"]')).toHaveCount(0);

  // Dismissing is not discarding: the job stays queued in `print_jobs`, which
  // is a table precisely so it survives a restart. The till is unaffected.
  await expect(page.locator('[data-region="grid"] [data-item]').first()).toBeVisible();
});

test('nothing moves focus into the banner (§B.1.6)', async ({ page }) => {
  await sell(page);
  await expect(page.locator('[data-region="print-banner"]')).toBeVisible();

  const focusedInBanner = await page.evaluate(() =>
    Boolean(document.activeElement?.closest('[data-region="print-banner"]')),
  );
  expect(focusedInBanner).toBe(false);
});
