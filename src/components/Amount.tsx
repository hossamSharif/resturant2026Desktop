import { formatSDG } from '../lib/money';

/*
 * The ONLY component permitted to render a money figure (contracts/tokens.md,
 * consumer-side contract). It exists so that three things happen in one place
 * instead of at a dozen call sites:
 *
 *   1. formatSDG is called, and nothing else formats an amount (Principle II)
 *   2. tabular-nums is applied, so figures do not reflow as digits change —
 *      a direct contributor to FR-015 and SC-010
 *   3. the LTR isolation FR-012 requires inside the RTL layout is applied
 *      once, rather than as a `dir` attribute repeated and eventually forgotten
 */

interface AmountProps {
  /** Integer minor units. May be negative — the sign is preserved (FR-030). */
  minor: number;
  /** Size, weight, and colour utilities. All values come from theme.css. */
  className?: string;
  /**
   * Set the `ج.س` marker in `--color-ink-muted` so the number itself carries
   * the weight (design-plan.md §4). Used wherever the figure is the point —
   * the change window, the panel footer, the amount received. Left off where
   * the amount sits on a category plate, whose ink pairing is fixed by its own
   * `-ink` token and must not be overridden.
   */
  quietMarker?: boolean;
  /** Names the figure for the measured Playwright assertions. */
  'data-figure'?: string;
}

export function Amount({
  minor,
  className,
  quietMarker = false,
  'data-figure': dataFigure,
}: AmountProps) {
  const text = formatSDG(minor);
  // formatSDG always ends with a space and the marker.
  const split = text.lastIndexOf(' ');
  const figure = text.slice(0, split);
  const marker = text.slice(split + 1);

  return (
    // <bdi> isolates the run from surrounding Arabic; dir="ltr" fixes the
    // digits, comma, and sign in reading order regardless of what is beside it.
    <bdi
      dir="ltr"
      data-figure={dataFigure}
      className={`font-numeric tabular-nums${className ? ` ${className}` : ''}`}
    >
      {figure}{' '}
      <span className={quietMarker ? 'text-ink-muted' : undefined}>{marker}</span>
    </bdi>
  );
}
