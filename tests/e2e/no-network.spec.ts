import { expect, test } from '@playwright/test';

import { defaultSeed, installMockIpc } from './helpers/mockIpc';
import { openKeypad, openTill, seedOrder } from './helpers/seed';

/*
 * T019 — zero outbound requests across a full session (FR-026, SC-007).
 *
 * The application runs on a till in a restaurant, and the network is not
 * something it may quietly depend on. FR-026 says it makes no outbound request
 * at all; SC-007 is the measurement.
 *
 * This is also — and this is the part worth writing down — **the proof that the
 * fonts are bundled**. Constitution Principle X says the Arabic font ships with
 * the application and is never inherited from the operating system, and feature
 * 003 adds another family under FR-025. The way that requirement actually fails
 * is not a missing file: it is an `@import` or a `<link>` to a font CDN that
 * works perfectly on the developer's machine and silently falls back to
 * whatever Windows happens to have on the client's. A face swap changes every
 * measured box on every screen, so it would break the fit and touch-floor
 * checks by TIMING rather than by layout — the hardest kind of failure to read.
 *
 * A request interceptor cannot be fooled by that. If a font is fetched, it is
 * fetched over the network, and this test sees it.
 *
 * The dev server's own traffic is excluded, and only that: the page itself, the
 * Vite module graph, its HMR socket, and the bundled assets Vite serves from
 * the same origin. Everything else — any scheme, any host — is a finding.
 */

const ORIGIN = 'http://localhost:1420';

/** Vite's own machinery, which exists only in the dev server this suite runs on. */
const isDevServerTraffic = (url: string) =>
  url.startsWith(ORIGIN) || url.startsWith('ws://localhost:1420');

test('a full session makes no outbound request — FR-026, SC-007', async ({ page }) => {
  const outbound: string[] = [];

  page.on('request', (request) => {
    const url = request.url();
    // data: and blob: are the page addressing itself — a canvas the receipt
    // renderer drew, or an inlined asset. Neither leaves the machine.
    if (url.startsWith('data:') || url.startsWith('blob:')) return;
    if (isDevServerTraffic(url)) return;
    outbound.push(`${request.method()} ${url}`);
  });

  /*
   * A FULL session, not a page load. A request made on startup would be caught
   * by opening the page alone; one made when a screen first renders a face, or
   * when a figure is first formatted, would not. So this signs in, sells, and
   * settles — the path every shift actually walks.
   */
  await installMockIpc(page, {}, defaultSeed());
  await openTill(page, 'cashier');

  await seedOrder(page, ['shawaya-dani', 'shai-naanaa']);
  await openKeypad(page);
  for (const digit of '9999') await page.locator(`[data-key="${digit}"]`).click();
  await page.locator('[data-action="commit-order"]').click();
  await page.locator('[data-line]').first().waitFor({ state: 'detached' });

  // The shift destination and its interruptions, then back to the till.
  await page.locator('[data-nav="shift"]').click();
  await page.locator('[data-action="open-history"]').click();
  await page.locator('[data-screen="order-history"]').waitFor({ state: 'visible' });
  await page.locator('[data-nav="order"]').click();

  // Fonts settle last: a face that is fetched rather than bundled is requested
  // when it is first needed to paint, which can be well after the first frame.
  await page.evaluate(() => document.fonts.ready);

  expect(
    outbound,
    `${outbound.length} outbound request(s) — ${outbound.join('; ')}. ` +
      'Every font, icon, and asset must be bundled (FR-026, Principle X).',
  ).toEqual([]);
});
