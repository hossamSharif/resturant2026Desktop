import { defineConfig } from '@playwright/test';

// Chromium only — it matches WebView2 on the target machine (Constitution
// Principle XIV). Every spec runs at both binding resolutions; 1366×768 is the
// one that constrains the design, 1920×1080 is where the frame must not drift.
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: 'list',
  /*
   * 60s rather than Playwright's default 30s, and only because of the FIRST
   * test of a run.
   *
   * `webServer.url` confirms the dev server responds; it does not confirm Vite
   * has transformed the module graph. The first `page.goto` of a cold run pays
   * for the whole transform — a few hundred modules and every bundled font —
   * and on this machine that can pass 30s on its own, so whichever spec happens
   * to sort first fails on a timer while every spec after it passes. That is a
   * measurement of the build cache, not of the application, and it moves every
   * time a spec is added or renamed.
   *
   * Raising the ceiling rather than retrying: a retry would hide a real
   * intermittent failure behind a green run, and this budget is still far below
   * anything a genuine hang would fit inside.
   */
  timeout: 60_000,
  use: {
    baseURL: 'http://localhost:1420',
    trace: 'on-first-retry',
  },
  projects: [
    /*
     * The NARROW terminal (Story 7). Not a binding resolution — 1366 and 1920
     * still are — but the width the responsive frame exists for, and therefore
     * the only place its failures are visible.
     *
     * It is first in the list on purpose: `body { overflow: hidden }` means a
     * frame that does not fit is clipped rather than scrolled, so a regression
     * here shows up as a payment area that is silently off the edge of the
     * screen. That is exactly the failure a run should report before the two
     * comfortable widths pass.
     */
    {
      name: '1024',
      use: {
        browserName: 'chromium',
        viewport: { width: 1024, height: 768 },
      },
    },
    {
      name: '1366',
      use: {
        browserName: 'chromium',
        viewport: { width: 1366, height: 768 },
      },
    },
    {
      name: '1920',
      use: {
        browserName: 'chromium',
        viewport: { width: 1920, height: 1080 },
      },
    },
  ],
  webServer: {
    command: 'pnpm dev',
    /*
     * The ENTRY MODULE, not the page.
     *
     * `http://localhost:1420` answers in about five seconds — Vite serves
     * `index.html` almost immediately. `/src/main.tsx` takes about thirty-eight,
     * because serving it means transforming the whole module graph and the
     * stylesheet with it. Waiting on the page therefore declared the server
     * ready while the expensive work had not started, and the first test of the
     * run paid for it inside its own timeout.
     *
     * That is why whichever spec happened to sort first failed on a timer while
     * every spec after it passed, and why the failure moved to a different file
     * whenever one was added or renamed. It was never about the spec.
     *
     * Requesting the entry module here moves the cost to where it belongs: the
     * server is "ready" once it can actually serve the application.
     */
    url: 'http://localhost:1420/src/main.tsx',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
