import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

import { SCREENS, openScreen } from './helpers/screens';

/*
 * T230 — the touch floors hold on every screen this feature added (FR-096,
 * SC-028).
 *
 * `touch-targets.spec.ts` measures the till: item cards against
 * `--size-touch-card`, keys against `--size-touch-key`, actions against
 * `--size-touch-action`. This is the same three floors, read from the same
 * tokens, applied across the twenty-nine screens added since — administrative
 * lists, forms, interruptions, and reports.
 *
 * Two things worth stating, because they are the difference between this spec
 * being useful and it being a rubber stamp:
 *
 *   - The floors are read from the tokens, never written here. Raising a floor
 *     in theme.css tightens this test rather than leaving it asserting last
 *     month's value.
 *   - The action floor is a HEIGHT (Constitution XI, SC-008). The other axis is
 *     held to 44px, for the reason `touch-targets.spec.ts` sets out at length:
 *     these controls are word-labelled in Arabic, and pinning them square would
 *     size a button to its token rather than to its word.
 *
 * The keypad half of FR-096 — "a keypad on every numeric input" — is the third
 * test below, and it is the one that cannot be satisfied by sizing: it asserts
 * that no screen offers a way to type a number that is not the pad.
 */

const WEB_MINIMUM = 44;

async function floors(page: Page) {
  return page.evaluate(() => {
    const root = getComputedStyle(document.documentElement);
    const px = (name: string) => parseFloat(root.getPropertyValue(name));

    /*
     * T052 — the ACTION floor is the REGISTER'S, and this is what changed.
     *
     * Feature 001 had one button height for the whole application, so reading
     * `--size-touch-action` from the root answered for every screen. Feature
     * 003 has two registers by requirement, not by preference: Constitution
     * XI-a puts the till's primary action at 60px because it is touched
     * standing, one-handed, at speed, and XI-b/FR-016 puts administration at
     * the reference's density instead, because it is used sitting down with a
     * mouse.
     *
     * So a single global floor now asserts the wrong thing on half the screens:
     * held at 60px it fails every administrative screen for meeting its own
     * requirement, and lowered to 40px it stops guarding the till, which is the
     * screen the floor exists for.
     *
     * The assertion is therefore read from the screen's own `[data-register]`
     * ancestor — the one element that decides which register a screen is in
     * (FR-012). Each screen is measured against the floor that actually governs
     * it, and neither register can drift without failing.
     */
    const registered = document.querySelector('[data-register]');
    const scope = getComputedStyle(registered ?? document.documentElement);
    const action = parseFloat(scope.getPropertyValue('--register-button-block'));

    return {
      card: px('--size-touch-card'),
      // A screen with no register ancestor is itself a defect FR-012 covers,
      // but it must not silently disable this check — fall back to the till's
      // floor, which is the stricter of the two.
      action: Number.isFinite(action) ? action : px('--size-touch-action'),
      key: px('--size-touch-key'),
      // Ruling C — the floor for the small glyph marks the reference draws.
      step: px('--size-touch-step'),
      register: registered?.getAttribute('data-register') ?? 'none',
    };
  });
}

/** Every interactive box on screen, labelled well enough to name a failure. */
async function controls(page: Page, selector: string) {
  return page.locator(selector).evaluateAll((els) =>
    els
      .map((el) => {
        const r = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        return {
          label:
            el.getAttribute('data-key') ??
            el.getAttribute('data-item') ??
            el.getAttribute('data-action') ??
            el.getAttribute('data-control') ??
            el.getAttribute('data-nav') ??
            el.getAttribute('data-tab-admin') ??
            el.getAttribute('data-method') ??
            el.getAttribute('data-shift') ??
            el.getAttribute('data-day') ??
            (el.textContent ?? '').trim().slice(0, 24),
          /*
           * Ruling C's marker. A control carrying it is a MARK rather than an
           * action — a stepper's `+`/`−`, an order line's delete, a scroll
           * arrow — and answers to `--size-touch-step` instead of the action
           * floor. It is not an exemption from being measured, and
           * `text-labels.spec.ts` separately requires it to be named.
           */
          glyph: el.getAttribute('data-glyph') === 'ruling-a',
          width: r.width,
          height: r.height,
          hidden: style.visibility === 'hidden' || style.display === 'none',
        };
      })
      .filter((b) => !b.hidden && b.width > 0 && b.height > 0),
  );
}

for (const screen of SCREENS) {
  test(`${screen.id} — every control clears its floor`, async ({ page }) => {
    await openScreen(page, screen);
    const { action, step, register } = await floors(page);

    const found = await controls(page, 'button, [role="button"], a[href]');
    expect(found.length, `${screen.id} has no interactive control at all`).toBeGreaterThan(
      0,
    );

    const floorFor = (b: { glyph: boolean }) => (b.glyph ? step : action);

    const short = found.filter((b) => b.height < floorFor(b));
    expect(
      short,
      `${screen.id} (${register} register): control(s) below their height floor ` +
        `(${action} for an action, ${step} for a Ruling C glyph mark) — ` +
        short.map((s) => `"${s.label}" ${Math.round(s.height)}px`).join('; '),
    ).toEqual([]);

    /*
     * The width bar drops to the step floor for a glyph mark, and stays at the
     * web guideline for everything else.
     *
     * A mark is square by construction — the reference draws these round — so
     * holding it to a width the height does not also have to meet would stretch
     * it back into the button shape Ruling C took it out of.
     */
    const narrow = found.filter((b) => b.width < (b.glyph ? step : WEB_MINIMUM));
    expect(
      narrow,
      `${screen.id}: control(s) below their width floor (${WEB_MINIMUM} for an ` +
        `action, ${step} for a Ruling C glyph mark) — ` +
        narrow.map((s) => `"${s.label}" ${Math.round(s.width)}px`).join('; '),
    ).toEqual([]);
  });
}

for (const screen of SCREENS) {
  test(`${screen.id} — every keypad key and card clears its own floor`, async ({
    page,
  }) => {
    await openScreen(page, screen);
    const { card, key } = await floors(page);

    // A pad is not on every screen; where one is, every key on it clears the key
    // floor on both axes, because a key is a square target with a single glyph
    // and there is no word to size it to.
    const keys = await controls(page, '[data-key]');
    for (const k of keys) {
      expect(
        k.height,
        `${screen.id}: key "${k.label}" is ${Math.round(k.height)}px tall`,
      ).toBeGreaterThanOrEqual(key);
      expect(
        k.width,
        `${screen.id}: key "${k.label}" is ${Math.round(k.width)}px wide`,
      ).toBeGreaterThanOrEqual(key);
    }

    /*
     * Cards — the item grid and the sign-in user tiles.
     *
     * A card is a two-dimensional tile in a grid, and `--size-touch-card` (90px)
     * is its floor on the SHORTER side: that is the axis a sparse grid stretching
     * a tile into an odd shape would break.
     *
     * The shift entries and the day list are NOT cards. They are list entries at
     * `--size-line-block` (76px) — a token deliberately set above the 60px action
     * floor and below the 90px card floor, because a full-width row carrying one
     * date is a different target from a tile carrying a name, a price, and a
     * plate. Holding them to the card floor would be asserting a design decision
     * the token surface does not make, so they are checked against their own
     * token below.
     */
    const cards = await controls(page, '[data-item], [data-user]');
    for (const c of cards) {
      const shorter = Math.min(c.width, c.height);
      expect(
        shorter,
        `${screen.id}: card "${c.label}" is ${Math.round(shorter)}px on its shorter side`,
      ).toBeGreaterThanOrEqual(card);
    }

    const lineBlock = await page.evaluate(() =>
      parseFloat(
        getComputedStyle(document.documentElement).getPropertyValue('--size-line-block'),
      ),
    );
    const entries = await controls(page, '[data-shift], [data-day], [data-order]');
    for (const e of entries) {
      expect(
        e.height,
        `${screen.id}: list entry "${e.label}" is ${Math.round(e.height)}px tall`,
      ).toBeGreaterThanOrEqual(lineBlock);
    }
  });
}

for (const screen of SCREENS) {
  test(`${screen.id} — no numeric value is typed anywhere but the keypad`, async ({
    page,
  }) => {
    await openScreen(page, screen);

    /*
     * FR-096's other half, and the one that is structural rather than dimensional.
     *
     * A `type="number"`, a `inputmode="numeric"`, or a numeric `pattern` on a
     * text field is a control that asks for a number through the operating
     * system's keyboard. On a till with no keyboard attached that is a field the
     * cashier cannot fill; with one attached it is a second way to enter money
     * that does not go through the pad's own validation — and the pad is where
     * FR-093b's *no decimal separator* is enforced.
     *
     * So the assertion is absolute: zero such inputs, on every screen.
     */
    const numericInputs = await page
      .locator(
        'input[type="number"], input[inputmode="numeric"], input[inputmode="decimal"], input[pattern]',
      )
      .evaluateAll((els) =>
        els.map((el) => ({
          name:
            el.getAttribute('data-control') ??
            el.getAttribute('name') ??
            el.getAttribute('id') ??
            '(unnamed)',
          type: el.getAttribute('type') ?? 'text',
          inputMode: el.getAttribute('inputmode') ?? '',
        })),
      );

    expect(
      numericInputs,
      `${screen.id}: numeric input(s) outside the keypad — ` +
        numericInputs.map((i) => `${i.name} (${i.type}/${i.inputMode})`).join('; '),
    ).toEqual([]);
  });
}
