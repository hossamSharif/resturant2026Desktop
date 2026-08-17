import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

import { SCREENS, openScreen } from './helpers/screens';

/*
 * T233 — a visible focus ring, motion that respects the preference, and no
 * layout shift as data arrives, on every screen this feature added (FR-099).
 *
 * Three properties in one file because they are one property from the cashier's
 * side: the screen holds still and tells you where you are. The existing
 * `focus-and-motion.spec.ts` and `no-load-motion.spec.ts` establish all three on
 * the till in detail; this extends each across the twenty-nine screens since.
 *
 * The focus half TABS rather than calling `.focus()`, for the reason
 * `focus-and-motion.spec.ts` sets out: `:focus-visible` is exactly the rule that
 * distinguishes the two paths, and a ring that only appears under `.focus()` is
 * a ring the cashier never sees.
 *
 * The layout-shift half is the one specific to this feature. Every screen here
 * fetches through IPC before it can render a figure, and the house style of a
 * generated interface is to render a spinner, then a skeleton, then the content
 * — three layouts where the cashier needed one. So this measures the geometry
 * of the frame twice, a second apart, and requires it to be identical.
 */

async function ringTokens(page: Page) {
  const width = await page.evaluate(() =>
    parseFloat(
      getComputedStyle(document.documentElement).getPropertyValue('--focus-ring-width'),
    ),
  );
  const color = await page.evaluate(() => {
    const probe = document.createElement('span');
    probe.style.color = 'var(--focus-ring-color)';
    document.body.append(probe);
    const value = getComputedStyle(probe).color;
    probe.remove();
    return value;
  });
  return { width, color };
}

async function activeRing(page: Page) {
  return page.evaluate(() => {
    const el = document.activeElement;
    if (!el || el === document.body) return null;
    const style = getComputedStyle(el);
    return {
      tag: el.tagName,
      label:
        el.getAttribute('data-action') ??
        el.getAttribute('data-control') ??
        el.getAttribute('data-key') ??
        (el.textContent ?? '').trim().slice(0, 20),
      width: parseFloat(style.outlineWidth),
      style: style.outlineStyle,
      color: style.outlineColor,
      offset: parseFloat(style.outlineOffset),
      matchesFocusVisible: el.matches(':focus-visible'),
    };
  });
}

const runningAnimations = (page: Page) =>
  page.evaluate(() =>
    document
      .getAnimations()
      .filter((a) => a.playState === 'running')
      .map((a) => {
        const target = (a.effect as KeyframeEffect | null)?.target as Element | null;
        return {
          name: (a as unknown as { animationName?: string }).animationName ?? a.id ?? '?',
          target: target
            ? `${target.tagName}[${target.getAttribute('data-region') ?? target.getAttribute('data-screen') ?? ''}]`
            : 'detached',
        };
      }),
  );

/* ===========================================================================
 * Focus
 * ======================================================================== */

for (const screen of SCREENS) {
  test(`${screen.id} — every element reached by Tab shows a ring`, async ({ page }) => {
    await openScreen(page, screen);
    const { width, color } = await ringTokens(page);

    let checked = 0;
    // Enough presses to traverse a rail, a title track, a list, and a pad.
    for (let i = 0; i < 60; i += 1) {
      await page.keyboard.press('Tab');
      const ring = await activeRing(page);
      if (ring === null || !ring.matchesFocusVisible) continue;

      expect(
        ring.width,
        `${screen.id}: ${ring.tag} "${ring.label}" has no focus ring — nothing opts out`,
      ).toBeGreaterThanOrEqual(width);
      expect(
        ring.style,
        `${screen.id}: ${ring.tag} "${ring.label}" has no outline style`,
      ).not.toBe('none');
      expect(
        ring.color,
        `${screen.id}: ${ring.tag} "${ring.label}" does not use --focus-ring-color`,
      ).toBe(color);
      // Positive offset puts the ring on the surface behind the control rather
      // than on the control's own fill, which is what the contrast argument in
      // theme.css depends on.
      expect(
        ring.offset,
        `${screen.id}: the ring on "${ring.label}" is painted inside the element`,
      ).toBeGreaterThan(0);

      checked += 1;
    }

    // Guard against the whole test passing because Tab went nowhere.
    expect(
      checked,
      `${screen.id}: Tab traversal reached no focusable element`,
    ).toBeGreaterThan(0);
  });
}

/* ===========================================================================
 * Reduced motion
 * ======================================================================== */

for (const screen of SCREENS) {
  test(`${screen.id} — nothing animates under prefers-reduced-motion: reduce`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openScreen(page, screen);

    // Guard the guard: an unapplied preference would make this pass for the
    // wrong reason, and the failure would be silent.
    expect(
      await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches),
      `${screen.id}: the reduce preference is not in effect`,
    ).toBe(true);

    const running = await runningAnimations(page);
    expect(
      running,
      `${screen.id}: animation(s) ran under reduce — ` +
        running.map((a) => `${a.name} on ${a.target}`).join('; '),
    ).toEqual([]);
  });
}

for (const screen of SCREENS) {
  test(`${screen.id} — nothing animates at rest`, async ({ page }) => {
    await openScreen(page, screen);

    // Long enough for anything ambient — a pulse, a shimmer, a loop — to have
    // started at least once. FR-099's whole point: a screen looked at for half a
    // second at a time cannot afford motion that steals the half second.
    await page.waitForTimeout(1200);
    const running = await runningAnimations(page);
    expect(
      running,
      `${screen.id}: ambient animation(s) with the screen idle — ` +
        running.map((a) => `${a.name} on ${a.target}`).join('; '),
    ).toEqual([]);
  });
}

/* ===========================================================================
 * No layout shift as the data lands
 * ======================================================================== */

/**
 * The geometry of every landmark on screen, as a comparable string.
 *
 * A sentinel is stamped on `window` at the same time. It survives a React
 * re-render — which is what this measurement is about — and does NOT survive a
 * document reload, which is what the dev server does on HMR. Distinguishing the
 * two matters: a Vite full-reload would otherwise read as every landmark
 * vanishing at once, which is a false report of the worst possible layout shift.
 */
const SENTINEL = '__pos_geometry_epoch__';

async function geometry(page: Page): Promise<Record<string, string>> {
  return page.evaluate((sentinel) => {
    (window as unknown as Record<string, boolean>)[sentinel] = true;
    const out: Record<string, string> = {};
    const seen = new Map<string, number>();
    for (const el of Array.from(
      document.querySelectorAll('[data-region], [data-screen], [data-group]'),
    )) {
      const key =
        el.getAttribute('data-region') ??
        el.getAttribute('data-screen') ??
        el.getAttribute('data-group') ??
        '?';
      const n = (seen.get(key) ?? 0) + 1;
      seen.set(key, n);
      const r = el.getBoundingClientRect();
      out[`${key}#${n}`] =
        `${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}×${Math.round(r.height)}`;
    }
    return out;
  }, SENTINEL);
}

/** False once the document has been replaced — i.e. the dev server reloaded it. */
async function sameDocument(page: Page): Promise<boolean> {
  return page.evaluate(
    (sentinel) => (window as unknown as Record<string, boolean>)[sentinel] === true,
    SENTINEL,
  );
}

for (const screen of SCREENS) {
  test(`${screen.id} — the frame does not move after it is ready`, async ({ page }) => {
    await openScreen(page, screen);

    /*
     * Two measurements a second apart, which must be identical.
     *
     * A second is far longer than a local IPC call against a file on the same
     * machine, so anything that moves in this window moved for a reason other
     * than waiting for data — a mount transition, a skeleton resolving, a font
     * swap, a count-up. That is the reason FR-099 forbids.
     *
     * The retry is not a tolerance on the assertion. It re-runs the measurement
     * only when the DOCUMENT was replaced under it, which in this suite means
     * Vite reloaded the page — an artefact of the dev server, not a property of
     * the screen. The assertion itself stays exact: identical, or a failure.
     */
    for (let attempt = 1; ; attempt += 1) {
      const before = await geometry(page);
      await page.waitForTimeout(1000);

      if (!(await sameDocument(page))) {
        expect(
          attempt,
          `${screen.id}: the dev server reloaded the page on every attempt`,
        ).toBeLessThan(3);
        await page.locator(screen.ready).first().waitFor({ state: 'visible' });
        continue;
      }

      const after = await geometry(page);
      const moved = Object.keys(before).filter((k) => before[k] !== after[k]);
      const appeared = Object.keys(after).filter((k) => !(k in before));
      const vanished = Object.keys(before).filter((k) => !(k in after));

      expect(
        { moved, appeared, vanished },
        `${screen.id}: the layout shifted after the screen was ready — ` +
          moved.map((k) => `${k}: ${before[k]} → ${after[k]}`).join('; '),
      ).toEqual({ moved: [], appeared: [], vanished: [] });
      return;
    }
  });
}
