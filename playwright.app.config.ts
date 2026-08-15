import { defineConfig } from '@playwright/test';

/*
 * Test layer 2 — the BUILT application, over WebView2's CDP endpoint
 * (research.md §4). Deliberately narrow.
 *
 * Layer 1 (`playwright.config.ts`, `tests/e2e/`) remains the primary loop:
 * fast, hermetic, IPC mocked, both viewports, and where all interface
 * behaviour is proven. This config exists only for the four claims a mock
 * cannot prove, because proving them against a mock proves the mock:
 *
 *   - migrations advancing from an older schema        (SC-002)
 *   - first run, and its interrupted-resume case       (FR-006)
 *   - a full sale committing to a real database        (FR-058)
 *   - backup and restore round-trip                    (SC-003)
 *
 * Adding a fifth case is a decision, not a default.
 *
 * ---------------------------------------------------------------------------
 * Why this is a separate config rather than a project in the main one
 * ---------------------------------------------------------------------------
 * It needs `pnpm tauri build` to have run first and takes minutes rather than
 * seconds. A project in the main config would drag the fast loop down to the
 * slow one's speed on every run. `pnpm test:e2e` never touches this file;
 * `pnpm test:e2e:app` is the only thing that loads it.
 *
 * ---------------------------------------------------------------------------
 * How a spec attaches
 * ---------------------------------------------------------------------------
 * Each spec launches the bundled executable itself with two environment
 * variables, then attaches:
 *
 *   WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9222
 *   POS_DATA_DIR=<a throwaway directory, unique per spec>
 *
 *   const browser = await chromium.connectOverCDP(CDP_ENDPOINT);
 *   const context = browser.contexts()[0];   // TAKE the existing context —
 *   const page = context.pages()[0];         // the app owns its window.
 *
 * `POS_DATA_DIR` is not optional. Without it, layer 2 either destroys the
 * developer's own database or is not repeatable, and the migration spec has
 * nowhere to plant its old-schema fixture.
 */

/** WebView2's remote-debugging endpoint. Specs pass the port to the app. */
export const CDP_ENDPOINT = 'http://127.0.0.1:9222';

export default defineConfig({
  testDir: 'tests/e2e-app',

  /*
   * Serial, always. Every spec drives a real application window against a real
   * SQLite file on a fixed debugging port; two at once would contend for both.
   * This is the opposite of layer 1's `fullyParallel: true`, and deliberately.
   */
  fullyParallel: false,
  workers: 1,

  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: 'list',

  /* A release build launching and applying migrations is not a two-second
   * operation. Layer 1's default would flake on the launch, not on the claim. */
  timeout: 120_000,
  expect: { timeout: 15_000 },

  use: {
    trace: 'on-first-retry',
  },

  /*
   * No `webServer`. Layer 1 has Playwright start the dev server; here the unit
   * under test IS the application, and each spec launches it with its own
   * `POS_DATA_DIR` — a shared server would defeat the isolation that makes
   * these four claims meaningful.
   */
  projects: [
    {
      // One viewport. Layer 2 asserts persistence, never layout — every
      // viewport claim (SC-027) belongs to layer 1, where it runs in seconds.
      name: 'app',
      use: { browserName: 'chromium' },
    },
  ],
});
