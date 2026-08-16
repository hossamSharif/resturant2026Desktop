import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

import { catalogItems } from '../../src/fixtures/catalog';
import { openKeypad, openTill } from './helpers/seed';

/*
 * T070 — a visible focus ring on every interactive element (FR-033, SC-011),
 * and a screen that stays fully functional with motion suppressed (FR-034).
 *
 * The focus half is asserted by TABBING, not by querying styles on elements the
 * test focused programmatically: `:focus-visible` is exactly the rule that
 * distinguishes those two paths, and a ring that only appears under
 * `.focus()` is a ring the cashier never sees.
 *
 * The reduced-motion half runs the whole interaction under
 * `prefers-reduced-motion: reduce`. theme.css switches motion ON inside
 * `@media (prefers-reduced-motion: no-preference)` rather than off inside
 * `reduce`, so suppression is the default path and cannot be beaten by
 * specificity — this asserts that the design still works when it takes effect,
 * which is the part FR-034 actually cares about.
 */

/** The focused element's ring, as the browser computes it. */
async function activeRing(page: Page) {
  return page.evaluate(() => {
    const el = document.activeElement;
    if (!el || el === document.body) return null;
    const style = getComputedStyle(el);
    return {
      tag: el.tagName,
      label: (el.textContent ?? '').trim().slice(0, 20),
      width: parseFloat(style.outlineWidth),
      style: style.outlineStyle,
      color: style.outlineColor,
      matchesFocusVisible: el.matches(':focus-visible'),
    };
  });
}

async function resolveToken(page: Page, token: string): Promise<string> {
  return page.evaluate((name) => {
    const probe = document.createElement('span');
    probe.style.color = `var(${name})`;
    document.body.append(probe);
    const value = getComputedStyle(probe).color;
    probe.remove();
    return value;
  }, token);
}

test.describe('focus', () => {
  test.beforeEach(async ({ page }) => {
    await openTill(page);
    await page.waitForSelector('[data-region="rail"] [data-tab]');
  });

  test('every element reached by Tab shows a ring, with no opt-out', async ({ page }) => {
    // A populated order, so the quantity controls exist to be tabbed to.
    const grills = catalogItems.filter((i) => i.categoryId === 'grills').slice(0, 2);
    for (const item of grills) await page.locator(`[data-item="${item.id}"]`).click();

    const ringColor = await resolveToken(page, '--focus-ring-color');
    const ringWidth = await page.evaluate(() =>
      parseFloat(
        getComputedStyle(document.documentElement)
          .getPropertyValue('--focus-ring-width'),
      ),
    );

    const seen = new Set<string>();
    let checked = 0;

    // Enough presses to traverse the rail, a screenful of cards, the quantity
    // controls, the method selector, and the whole keypad.
    for (let i = 0; i < 80; i += 1) {
      await page.keyboard.press('Tab');
      const ring = await activeRing(page);
      if (ring === null) continue;
      if (!ring.matchesFocusVisible) continue;

      expect(
        ring.width,
        `${ring.tag} "${ring.label}" has no focus ring — nothing opts out of FR-033`,
      ).toBeGreaterThanOrEqual(ringWidth);
      expect(ring.style, `${ring.tag} "${ring.label}" has no outline style`).not.toBe('none');
      expect(
        ring.color,
        `${ring.tag} "${ring.label}" does not use --focus-ring-color`,
      ).toBe(ringColor);

      seen.add(`${ring.tag}:${ring.label}`);
      checked += 1;
    }

    // Guard against the test passing because Tab went nowhere.
    expect(checked, 'Tab traversal reached no focusable element').toBeGreaterThan(20);
    expect(seen.size).toBeGreaterThan(10);
  });

  test('the ring sits outside the element, so it is not painted over', async ({ page }) => {
    await page.keyboard.press('Tab');
    const offset = await page.evaluate(() =>
      parseFloat(getComputedStyle(document.activeElement!).outlineOffset),
    );
    // Positive offset puts the ring on --color-surface / --color-surface-raised,
    // which is what the contrast argument in theme.css depends on — including
    // over a bright category plate.
    expect(offset).toBeGreaterThan(0);
  });
});

test.describe('reduced motion', () => {
  test.beforeEach(async ({ page }) => {
    // Set on the page rather than through `test.use({ reducedMotion })`: the
    // fixture form does not reach the page in this project configuration, and a
    // preference that silently fails to apply would make every assertion below
    // pass for the wrong reason. The first assertion in each test checks that
    // it actually took.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openTill(page);
    await page.waitForSelector('[data-region="rail"] [data-tab]');
  });

  test('the screen is fully functional with animation suppressed', async ({ page }) => {
    expect(
      await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches),
      'the reduce preference is not in effect',
    ).toBe(true);

    const grills = catalogItems.filter((i) => i.categoryId === 'grills').slice(0, 2);

    // Browse, add, adjust, pay — the whole of US1, US2, and US3, with motion off.
    await page.locator('[data-tab="hot-drinks"]').click();
    await expect(page.locator('[data-region="grid"] [data-item]').first()).toBeVisible();
    await page.locator('[data-tab="grills"]').click();

    for (const item of grills) await page.locator(`[data-item="${item.id}"]`).click();
    await expect(page.locator('[data-line]')).toHaveCount(2);

    await page
      .locator(`[data-line="${grills[0]!.id}"] [data-control="increment"]`)
      .click();
    await expect(
      page.locator(`[data-line="${grills[0]!.id}"] [data-figure="qty"]`),
    ).toHaveText('2');

    await page.locator('[data-method="bank"]').click();
    await expect(page.locator('[data-method="bank"]')).toHaveAttribute(
      'aria-checked',
      'true',
    );

    /*
     * T166 — back to cash before keying an amount.
     *
     * Under the bank method the received field is not there to key into: its
     * slot holds the bank destination instead, because a transfer hands over
     * nothing and `payments` refuses a `received_minor` on one. Feature 001
     * could select bank and carry on using the pad, since selecting a method
     * changed nothing; Story 5 made the two methods genuinely different
     * payments.
     *
     * The test still covers both — the selection above, the cash entry below —
     * which is what it was actually for.
     */
    await page.locator('[data-method="cash"]').click();
    await openKeypad(page);
    for (const key of ['9', '9', '9', '9', '9']) {
      await page.locator(`[data-key="${key}"]`).click();
    }
    await expect(page.locator('[data-region="change-window"]')).toHaveAttribute(
      'data-underpaid',
      'false',
    );
    await expect(page.locator('[data-figure="change"]')).toBeVisible();
  });

  test('nothing animates under reduce, including the confirm flash', async ({ page }) => {
    // Guard the guard: if the preference were not actually applied, everything
    // below would pass for the wrong reason.
    expect(
      await page.evaluate(
        () => matchMedia('(prefers-reduced-motion: reduce)').matches,
      ),
      'the reduce preference is not in effect',
    ).toBe(true);

    const item = catalogItems.find((i) => i.categoryId === 'grills')!;
    await page.locator(`[data-item="${item.id}"]`).click();
    await expect(page.locator(`[data-line="${item.id}"]`)).toBeVisible();

    // The class the confirm flash uses is still applied — suppression happens in
    // CSS, at the media query, rather than by a JS branch that could disagree
    // with the user's setting.
    const running = await page.evaluate(() =>
      document
        .getAnimations()
        .filter((a) => a.playState === 'running')
        .map((a) => {
          const target = (a.effect as KeyframeEffect | null)?.target as Element | null;
          return {
            name: (a as unknown as { animationName?: string }).animationName ?? '?',
            target: target?.tagName ?? 'detached',
          };
        }),
    );
    expect(running, 'an animation ran under prefers-reduced-motion: reduce').toEqual([]);
  });
});
