import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { chromium, type Browser, type Page } from '@playwright/test';

import { CDP_ENDPOINT } from '../../../playwright.app.config';

/*
 * Launching and attaching to the BUILT application (research.md §4).
 *
 * WebView2 is Chromium, so `chromium.connectOverCDP` reaches it once the host
 * process passes a remote-debugging port. Two environment variables do all the
 * work, and neither is optional:
 *
 *   WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9222
 *     WebView2 forwards these to its Chromium host. Without it there is no CDP
 *     endpoint and nothing to attach to.
 *
 *   POS_DATA_DIR=<a throwaway directory, unique per spec>
 *     Read by src-tauri/src/db/paths.rs in preference to the platform app-data
 *     path. Without it, layer 2 would destroy the developer's own database and
 *     would not be repeatable — and the migration spec would have nowhere to
 *     plant its old-schema fixture.
 *
 * ---------------------------------------------------------------------------
 * Attach, do not launch a browser
 * ---------------------------------------------------------------------------
 * `connectOverCDP` gives back a Browser whose FIRST context is the application's
 * own. Take it. Calling `newContext()` would create a second, empty WebView2
 * context with no application in it — which produces a blank page and a very
 * confusing failure, because everything about the call looks correct.
 */

/** Where `pnpm tauri build` leaves the executable. */
const RELEASE_BINARY = join(
  'src-tauri',
  'target',
  'release',
  process.platform === 'win32' ? 'resturant2026.exe' : 'resturant2026',
);

const DEBUG_PORT = 9222;

/** How long to wait for the window to come up and expose CDP. */
const ATTACH_TIMEOUT_MS = 60_000;
const ATTACH_POLL_MS = 250;

export interface RunningApp {
  page: Page;
  browser: Browser;
  process: ChildProcess;
  /** The throwaway data directory this instance was pointed at. */
  dataDir: string;
  /** Kill the app, close the connection, and remove the data directory. */
  close: (options?: { keepDataDir?: boolean }) => Promise<void>;
}

/**
 * Launch the built application against a fresh throwaway data directory.
 *
 * @param seed Runs before the application starts, with the data directory path
 *             — the seam the migration spec uses to plant an old-schema
 *             database, and the restore spec uses to plant a backup.
 */
export async function launchApp(
  seed?: (dataDir: string) => void | Promise<void>,
): Promise<RunningApp> {
  if (!existsSync(RELEASE_BINARY)) {
    throw new Error(
      `The built application is missing at ${RELEASE_BINARY}.\n` +
        `Layer 2 drives the release binary — run \`pnpm tauri build\` first ` +
        `(quickstart.md, Test layer 2).`,
    );
  }

  const dataDir = mkdtempSync(join(tmpdir(), 'pos-e2e-'));
  await seed?.(dataDir);

  const child = spawn(RELEASE_BINARY, [], {
    env: {
      ...process.env,
      POS_DATA_DIR: dataDir,
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${DEBUG_PORT}`,
    },
    stdio: 'ignore',
    windowsHide: false,
  });

  let browser: Browser;
  try {
    browser = await attach();
  } catch (error) {
    child.kill();
    rmSync(dataDir, { recursive: true, force: true });
    throw error;
  }

  // TAKE the existing context and page — the app owns its window.
  const context = browser.contexts()[0];
  if (!context) throw new Error('WebView2 exposed no browser context.');
  const page = context.pages()[0] ?? (await context.waitForEvent('page'));

  return {
    page,
    browser,
    process: child,
    dataDir,
    close: async ({ keepDataDir = false } = {}) => {
      // Disconnect before killing. Closing the connection after the host has
      // gone leaves Playwright waiting on a socket that will never answer.
      await browser.close().catch(() => {});
      child.kill();
      await once(child, 'exit', 10_000).catch(() => {});
      if (!keepDataDir) rmSync(dataDir, { recursive: true, force: true });
    },
  };
}

/**
 * Poll the CDP endpoint until the window is up.
 *
 * A poll rather than a fixed delay: a release build applying migrations on a
 * cold filesystem takes a variable amount of time, and a sleep long enough to
 * be safe would be paid on every spec.
 */
async function attach(): Promise<Browser> {
  const deadline = Date.now() + ATTACH_TIMEOUT_MS;
  let lastError: unknown;

  while (Date.now() < deadline) {
    try {
      return await chromium.connectOverCDP(CDP_ENDPOINT);
    } catch (error) {
      lastError = error;
      await delay(ATTACH_POLL_MS);
    }
  }

  throw new Error(
    `Could not attach to WebView2 at ${CDP_ENDPOINT} within ` +
      `${ATTACH_TIMEOUT_MS}ms. Is WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS ` +
      `reaching the process? Last error: ${String(lastError)}`,
  );
}

/** The SQLite file inside a data directory — what a spec asserts against. */
export const databasePath = (dataDir: string) => join(dataDir, 'pos.db');

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function once(
  child: ChildProcess,
  event: 'exit',
  timeoutMs: number,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), timeoutMs);
    child.once(event, () => {
      clearTimeout(timer);
      resolve();
    });
  });
}
