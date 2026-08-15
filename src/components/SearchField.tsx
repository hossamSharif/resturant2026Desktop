import type { CSSProperties } from 'react';

import { IconSearch } from './NavIcons';

/*
 * The item search (FR-052).
 *
 * The reference screenshot carries a search box; this one filters. A search
 * field that does not search is decoration, and decoration in the chrome is
 * exactly what design-brief.md rejects — so it was either built for real or
 * left out.
 *
 * On FR-048. A placeholder is not a label, and this is the one control on the
 * screen where the visible text disappears the moment it is used. It therefore
 * carries three things: a visible Arabic placeholder that says what the field
 * does, an `aria-label` for assistive technology, and a mark that survives
 * typing. Nothing here requires prior knowledge of the software.
 *
 * Not a recession (design-plan.md §4): the field is a white slab with an edge
 * along its block-end, the same grammar an unselected category tile uses. The
 * one aperture on this screen is the change window, and it stays the one.
 */

const FIELD: CSSProperties = {
  backgroundColor: 'var(--color-surface-raised)',
  paddingInline: 'var(--space-4)',
  gap: 'var(--space-3)',
  blockSize: 'var(--size-touch-action)',
  borderBlockEndWidth: 'var(--size-cat-edge)',
  borderBlockEndStyle: 'solid',
  borderBlockEndColor: 'var(--color-ink-muted)',
};

interface SearchFieldProps {
  value: string;
  onChange: (value: string) => void;
}

export function SearchField({ value, onChange }: SearchFieldProps) {
  return (
    <div className="flex items-center" style={FIELD} data-region="search">
      <IconSearch className="size-6 shrink-0 text-ink-muted" />
      <input
        type="text"
        value={value}
        data-control="search"
        aria-label="ابحث عن صنف"
        placeholder="ابحث عن صنف"
        // The terminal has no physical keyboard, but this field is the one place
        // a connected one would be used, so it is a real text input rather than
        // a keypad target. Autocomplete and spellcheck are off: neither has
        // anything useful to say about a Sudanese menu.
        autoComplete="off"
        spellCheck={false}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape') onChange('');
        }}
        // No `outline-none`: the global :focus-visible rule is the only focus
        // treatment on this screen and FR-033 admits no opt-out. Suppressing it
        // here would leave the one keyboard-driven control with no ring.
        className="font-body text-line min-w-0 flex-1 bg-transparent text-ink placeholder:text-ink-muted"
      />
    </div>
  );
}
