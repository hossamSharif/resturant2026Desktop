import { expect, test } from '@playwright/test';

import { SCREENS, openScreen } from './helpers/screens';

/*
 * T092 — exactly one `data-register` ancestor per registered screen (FR-012,
 * SC-012).
 *
 * ---------------------------------------------------------------------------
 * WHY THIS IS THE WHOLE OF FR-012, AND WHY IT IS ONE ASSERTION
 * ---------------------------------------------------------------------------
 * The register system's entire design (design-plan-003.md §1.1, contract §2) is
 * that a component NEVER branches on its register. There is no `variant="till"`
 * prop, no `isAdmin` flag, no register-specific class. Components read
 * `var(--register-*)`, and one wrapper attribute decides what those resolve to.
 *
 * That reduces the whole requirement to a counting problem, which is what makes
 * it checkable at all. Two failure modes, and both are silent:
 *
 *   ZERO — every `var(--register-*)` on the screen falls back to whatever the
 *   root defines, or to nothing. Sizes and paddings quietly come out wrong and
 *   the screen still renders, so nothing fails and nobody notices until a
 *   control is the wrong size under a thumb.
 *
 *   TWO — a nested wrapper. The inner one wins for its subtree, so half the
 *   screen is at till density and half at admin, and the seam is invisible in
 *   any single screenshot. This is the more likely of the two: it arrives the
 *   day somebody renders an admin surface inside a till screen, or the reverse,
 *   which this application does in several places (the shift report reached from
 *   the till, order history, the admin auth prompt).
 *
 * ---------------------------------------------------------------------------
 * COUNTED ON THE RENDERED PAGE, NOT IN THE SOURCE
 * ---------------------------------------------------------------------------
 * Grepping `src/` would count the attribute where it is WRITTEN — once, in
 * `App.tsx`. What matters is how many are on the page when a given screen is
 * open, which is a runtime fact about what got mounted inside what. A modal or a
 * slab rendered into a portal is exactly the case a source count would miss.
 *
 * The registry is iterated rather than a list being written here, so a screen
 * added tomorrow is checked tomorrow (FR-033).
 */

for (const screen of SCREENS) {
  test(`${screen.id} has exactly one data-register ancestor (FR-012, SC-012)`, async ({
    page,
  }) => {
    await openScreen(page, screen);

    const registers = await page
      .locator('[data-register]')
      .evaluateAll((nodes) => nodes.map((n) => n.getAttribute('data-register') ?? ''));

    expect(
      registers.length,
      `${screen.id} carries ${registers.length} [data-register] elements ` +
        `(${registers.join(', ') || 'none'}). Exactly one is required: none means ` +
        'every var(--register-*) on the screen falls back silently, and two means ' +
        'part of the screen renders at the other register with an invisible seam.',
    ).toBe(1);

    // A register that is neither of the two defined in `theme.css` resolves to
    // nothing at all, which fails in precisely the same silent way as zero.
    expect(
      registers[0],
      `${screen.id} declares an unknown register`,
    ).toMatch(/^(till|admin)$/);
  });
}
