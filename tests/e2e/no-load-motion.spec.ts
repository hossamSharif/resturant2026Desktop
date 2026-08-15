import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

import { catalogItems } from '../../src/fixtures/catalog';
import { openKeypad, openTill } from './helpers/seed';

/*
 * T072 — nothing animates on load, nothing animates at rest, and every
 * animation that does exist is traceable to a specific user action (FR-035,
 * FR-047, SC-016).
 *
 * This is the FR-044 "AI default" check expressed as a measurement. Skeleton
 * shimmers, fade-in-on-mount, pulsing badges, and a counting-up total are the
 * house style of generated interfaces, and they are all banned here for the
 * same practical reason: a till is looked at for half a second at a time, and
 * motion at rest is motion that steals that half second.
 *
 * `document.getAnimations()` reports every running CSS animation and transition
 * in the document, so this catches motion introduced anywhere — including in a
 * component this spec has never heard of.
 */

const runningAnimations = (page: Page) =>
  page.evaluate(() =>
    document
      .getAnimations()
      .filter((a) => a.playState === 'running')
      .map((a) => {
        const effect = a.effect as KeyframeEffect | null;
        const target = effect?.target as Element | null;
        return {
          name: (a as unknown as { animationName?: string }).animationName ?? a.id ?? '?',
          target: target
            ? `${target.tagName}${target.getAttribute('data-region') ?? target.getAttribute('data-line') ?? ''}`
            : 'detached',
        };
      }),
  );

test('nothing animates on load', async ({ page }) => {
  await openTill(page);
  await page.waitForSelector('[data-region="rail"] [data-tab]');

  // Immediately after first paint — the window in which a mount transition or a
  // skeleton would be running.
  expect(
    await runningAnimations(page),
    'an animation was running on load',
  ).toEqual([]);
});

test('nothing animates at rest', async ({ page }) => {
  await openTill(page);
  await page.waitForSelector('[data-region="rail"] [data-tab]');

  // Long enough for anything ambient — a pulse, a shimmer, a loop — to have
  // started at least once.
  await page.waitForTimeout(1500);
  expect(
    await runningAnimations(page),
    'an ambient animation is running with the screen idle',
  ).toEqual([]);
});

test('nothing animates at rest with an order on screen', async ({ page }) => {
  await openTill(page);
  await page.waitForSelector('[data-region="rail"] [data-tab]');

  const grills = catalogItems.filter((i) => i.categoryId === 'grills').slice(0, 3);
  for (const item of grills) await page.locator(`[data-item="${item.id}"]`).click();
  await openKeypad(page);
  for (const key of ['2', '5', '0', '0', '0']) {
    await page.locator(`[data-key="${key}"]`).click();
  }

  await page.waitForTimeout(1000);
  expect(
    await runningAnimations(page),
    'something animates once the screen has content',
  ).toEqual([]);
});

test('the one animation that exists confirms a tap, and ends', async ({ page }) => {
  await openTill(page);
  await page.waitForSelector('[data-region="rail"] [data-tab]');

  const item = catalogItems.find((i) => i.categoryId === 'grills')!;
  const row = page.locator(`[data-line="${item.id}"]`);

  // Adding a line runs the confirm flash — the single animation design-plan.md
  // §5 permits. It is triggered by the tap, it acknowledges the tap, and its
  // duration is the --motion-confirm token, not a number chosen at the call site.
  await page.locator(`[data-item="${item.id}"]`).click();
  await expect(row).toHaveAttribute('data-confirming', 'true');

  const duration = await page.evaluate(() =>
    parseFloat(
      getComputedStyle(document.documentElement).getPropertyValue('--motion-confirm'),
    ),
  );
  expect(duration).toBeGreaterThan(0);

  // And it is over. `data-confirming` clears on animationend, so this asserts
  // the animation actually finished rather than that a timer elapsed.
  await expect(row).toHaveAttribute('data-confirming', 'false');
  expect(await runningAnimations(page)).toEqual([]);
});

test('the change figure does not animate when it changes', async ({ page }) => {
  await openTill(page);
  await page.waitForSelector('[data-region="rail"] [data-tab]');

  const item = catalogItems.find((i) => i.categoryId === 'grills')!;
  await page.locator(`[data-item="${item.id}"]`).click();

  // The one place a designer reaches for a count-up, and the one place it is
  // banned: a number in motion is a number that gets misread (design-plan.md §5).
  await openKeypad(page);
  for (const key of ['1', '2', '3', '4', '5']) {
    await page.locator(`[data-key="${key}"]`).click();
    const onFigure = await page.evaluate(() => {
      const el = document.querySelector('[data-figure="change"]');
      return el ? el.getAnimations({ subtree: true }).length : -1;
    });
    expect(onFigure, 'the change figure animated').toBe(0);
  }
});
