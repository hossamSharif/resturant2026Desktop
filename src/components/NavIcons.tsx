/*
 * The only icons in the application.
 *
 * Hand-drawn rather than pulled from an icon set, for two reasons. An icon
 * library ships hundreds of rounded, soft-cornered, stroked glyphs drawn in
 * exactly the vocabulary design-brief.md rejects, and importing one to use five
 * of them would put that vocabulary in the bundle. And FR-048 means every icon
 * on this screen carries a word beside it, so the icon is doing a small job:
 * it is a position marker for the eye, not a label.
 *
 * They are therefore drawn to match the rest of the screen — square ends,
 * square joins, no curves except where a curve is the thing itself (the clock).
 * All geometry is unitless in a 24-unit viewBox; the rendered size comes from a
 * spacing token at the call site, never from an attribute here (FR-007).
 */

interface IconProps {
  className?: string;
}

const SHARED = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'square',
  strokeLinejoin: 'miter',
  'aria-hidden': true,
  focusable: false,
} as const;

/** A ticket on a rail — the order being built. */
export function IconOrder({ className }: IconProps) {
  return (
    <svg {...SHARED} className={className}>
      <path d="M4 3h16v18l-3-2-2 2-3-2-3 2-2-2-3 2z" />
      <path d="M8 8h8M8 12h8" />
    </svg>
  );
}

/** A clock — the shift. */
export function IconShift({ className }: IconProps) {
  return (
    <svg {...SHARED} className={className}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l4 2" />
    </svg>
  );
}

/** Bars — the day's figures. */
export function IconReports({ className }: IconProps) {
  return (
    <svg {...SHARED} className={className}>
      <path d="M4 20h16" />
      <path d="M7 20V11M12 20V5M17 20v-6" />
    </svg>
  );
}

/** Sliders — settings. */
export function IconSettings({ className }: IconProps) {
  return (
    <svg {...SHARED} className={className}>
      <path d="M4 7h16M4 17h16" />
      <path d="M9 4v6M15 14v6" />
    </svg>
  );
}

/** An arrow leaving a box — signing off. */
export function IconLogout({ className }: IconProps) {
  return (
    <svg {...SHARED} className={className}>
      <path d="M14 4H5v16h9" />
      <path d="M18 12H9M15 8l4 4-4 4" />
    </svg>
  );
}

/** A magnifier — the search field. */
export function IconSearch({ className }: IconProps) {
  return (
    <svg {...SHARED} className={className}>
      <circle cx="11" cy="11" r="6" />
      <path d="M20 20l-4.5-4.5" />
    </svg>
  );
}

/** The wordmark's plate: a filled square with a bite out of it. */
export function IconBrand({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden focusable="false">
      <path d="M2 2h20v20H2z" fill="currentColor" />
      <path d="M8 8h8v8H8z" fill="none" stroke="var(--color-surface-raised)" strokeWidth={2} />
    </svg>
  );
}
