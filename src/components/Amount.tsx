import type { ComponentPropsWithoutRef, CSSProperties, ReactNode } from 'react';

import { formatSDG } from '../lib/money';

/*
 * T016 — the SINGLE LTR-isolating primitive (FR-018, FR-025, design decision D4).
 *
 * FR-018 asks for one mechanism, not one convention. Before this, the codebase
 * had a component for money and a hand-written `<bdi dir="ltr" className=
 * "font-numeric tabular-nums">` everywhere else — the report kit, the form kit,
 * the payment area, the shift report, three screens. Fifteen-odd copies of one
 * decision, each of which could drift, and several of which already differed in
 * whether they set the numeric face.
 *
 * So there is one primitive, `<Ltr>`, and `<Amount>` is built on it. Everything
 * that runs left-to-right inside this right-to-left document goes through it:
 * amounts, times, counts, reference numbers, file paths.
 *
 * Three properties, applied here and nowhere else:
 *
 *   1. `<bdi>` with `dir="ltr"` and an explicit `unicode-bidi: isolate`.
 *      `<bdi>` carries isolation by default, but the default is a user-agent
 *      stylesheet rule and a `direction`/`unicode-bidi` shorthand elsewhere can
 *      override it. Isolation is the whole point — without it a numeral can
 *      reorder the Arabic around it and the Arabic can reorder the numeral — so
 *      it is stated rather than inherited.
 *
 *   2. `font-variant-numeric: tabular-nums`, AT THIS BOUNDARY ONLY. Tabular
 *      figures stop a total from reflowing as its digits change (SC-017), and
 *      applying them globally would give running Arabic text monospaced digits
 *      it has no use for (contract §1.5).
 *
 *   3. The numeric face. One family decision, one place.
 *
 * `data-ltr` marks the island for `tests/e2e/rtl-logical.spec.ts`, which asserts
 * this primitive is the only thing running LTR in the rendered tree apart from
 * the two digit GRIDS — the keypad and the PIN squares — which are layouts
 * rather than numeral runs and are documented at their own declarations.
 *
 * There is no decimal separator anywhere in this application: one minor unit is
 * one whole pound, and the comma is a thousands separator (FR-093a, SC-014).
 * `formatSDG` is the only thing that formats an amount, and `<Amount>` is the
 * only thing on SCREEN that calls it — the printed documents call it directly,
 * and they are the only place the `ج.س` marker still appears. See `Amount`.
 */

/** `unicode-bidi` stated rather than inherited from the UA stylesheet. */
const ISOLATE: CSSProperties = { unicodeBidi: 'isolate' };

/**
 * `dir` is not a caller's decision — the whole point of the primitive is that
 * the direction is decided once. Everything else a `<bdi>` accepts passes
 * through, so a call site can still carry its `data-figure`, `data-hour`, or
 * `data-backup` without needing a wrapper element around the run.
 */
type LtrProps = Omit<ComponentPropsWithoutRef<'bdi'>, 'dir'> & {
  children: ReactNode;
};

/**
 * A left-to-right run inside the right-to-left layout.
 *
 * The only sanctioned way to write one. A raw `<bdi dir="ltr">` at a call site
 * fails `rtl-logical.spec.ts`, because a second mechanism is how the first one
 * stops being the single source of the decision.
 */
export function Ltr({ children, className, style, ...rest }: LtrProps) {
  return (
    <bdi
      {...rest}
      dir="ltr"
      data-ltr=""
      // ISOLATE last: a caller may position the run, never un-isolate it.
      style={{ ...style, ...ISOLATE }}
      className={`font-numeric tabular-nums${className ? ` ${className}` : ''}`}
    >
      {children}
    </bdi>
  );
}

interface AmountProps {
  /** Integer minor units. May be negative — the sign is preserved (FR-030). */
  minor: number;
  /** Size, weight, and colour utilities. All values come from theme.css. */
  className?: string;
  /** Names the figure for the measured Playwright assertions. */
  'data-figure'?: string;
}

/**
 * A money figure. The only component permitted to render one.
 *
 * `formatSDG` is called here and nowhere else (Principle II), and the LTR
 * isolation and tabular figures come from `<Ltr>` rather than being repeated.
 */
export function Amount({
  minor,
  className,
  'data-figure': dataFigure,
}: AmountProps) {
  /*
   * THE FIGURE ALONE — the `ج.س` marker is stripped for the screen.
   *
   * It used to be rendered beside every amount, in `--color-ink-muted` so the
   * number carried the weight. On a screen where every figure is money, the
   * marker is the same three characters repeated beside every one of them: it
   * says nothing a cashier in a Sudanese restaurant does not already know, and
   * it was costing the order line's own figures the width they needed to sit
   * under the item name.
   *
   * `formatSDG` is NOT changed, and that distinction is the point. It still
   * emits the marker, and the printed documents still call it directly
   * (`receipt/customerReceipt.ts`) — a receipt leaves the building and has to
   * name its currency. This is a display decision about the screen, taken at
   * the one component that renders money on it.
   */
  const text = formatSDG(minor);
  // formatSDG always ends with a space and the marker; take everything before.
  const figure = text.slice(0, text.lastIndexOf(' '));

  return (
    <Ltr className={className} data-figure={dataFigure}>
      {figure}
    </Ltr>
  );
}
