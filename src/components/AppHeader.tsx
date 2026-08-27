import type { CSSProperties } from 'react';

import { useSession } from '../lib/session';
import type { LicenceState } from '../lib/ipc';
import { TrialChip } from './TrialChip';

import { IconBrand } from './NavIcons';
import { SearchField } from './SearchField';

/*
 * The header (FR-052).
 *
 * This is the weakest region in the design and design-plan.md §5 says so
 * outright: a wordmark, a search field and a user block across the top is
 * dashboard furniture, and the till worked without it. It is here because the
 * owner asked for it, and it is kept on a short leash —
 *
 *   - a shallow band, against the reference screenshot's much deeper one;
 *   - no notification bell, because an offline single-terminal till has nothing
 *     to notify;
 *   - no menu behind the user block, because there is no account to manage;
 *   - no category colour anywhere, so it cannot compete with the grid;
 *   - a search field that performs a real filter rather than sitting there.
 *
 * If the built screen reads generic, this is the first place to look.
 *
 * The user block is a LABEL, not a control. It is not focusable and it does
 * nothing when tapped, which is why it is a <div> and not a <button> — a
 * control that does nothing is worse than no control. Signing out is a labelled
 * destination in the nav rail, not a hidden menu behind a name.
 *
 * **It names the SIGNED-IN user** (Story 3, FR-030). Feature 001 had no
 * authentication, so it carried a fixture name — `إبراهيم قادري / كاشير` — the
 * same way the menu carried real dishes. Once sign-in existed that stopped
 * being placeholder content and became a LIE: the §A.4 screenshot showed the
 * header naming a cashier who does not exist while an administrator was signed
 * in and editing the menu. On a screen whose whole job is to record who did
 * what (FR-037), that is the worst possible thing to get wrong.
 */

/*
 * T048 — the reference's header treatment.
 *
 * On the page ground with a hairline beneath it, not on a raised plane. The
 * reference separates its header from the content by a rule rather than by a
 * fill, and that is the same device the nav rail now uses on its own edge — one
 * grammar for "this is chrome, that is content", used on both edges of the
 * frame rather than a fill on one and a rule on the other.
 */
const HEADER: CSSProperties = {
  blockSize: 'var(--size-header-block)',
  backgroundColor: 'var(--color-surface)',
  borderBlockEndWidth: 'var(--size-hairline)',
  borderBlockEndStyle: 'solid',
  borderBlockEndColor: 'var(--color-hairline)',
  paddingInline: 'var(--space-5)',
  gap: 'var(--space-6)',
};

const BRAND: CSSProperties = { gap: 'var(--space-3)' };

const SEARCH_SLOT: CSSProperties = {
  // Bounded rather than fluid: an input that grows with the viewport would put
  // the search box in a different place at 1366 and at 1920, and the brief's
  // fixed-position rule covers the chrome as well as the controls.
  inlineSize: 'var(--size-panel-inline)',
};

const USER: CSSProperties = { gap: 'var(--space-1)' };

/** Fixture content, like the menu. No authentication exists in this feature. */

interface AppHeaderProps {
  search: string;
  onSearch: (value: string) => void;
  /**
   * 004 FR-006. The trial chip sits beside the user block, at the inline-end of
   * the header — the quietest place on the screen that is still always visible.
   * Absent while the licence state has not loaded, and the chip renders nothing
   * at all once the machine is activated (FR-009).
   */
  licence?: LicenceState | null;
}

export function AppHeader({ search, onSearch, licence = null }: AppHeaderProps) {
  const { session } = useSession();
  return (
    <header
      data-region="header"
      className="flex items-center justify-between"
      style={HEADER}
    >
      <div className="flex shrink-0 items-center" style={BRAND}>
        <IconBrand className="size-7 text-accent" />
        <span className="font-display text-brand whitespace-nowrap text-ink">
          محطة الذوق
        </span>
      </div>

      <div style={SEARCH_SLOT}>
        <SearchField value={search} onChange={onSearch} />
      </div>

      {licence ? <TrialChip licence={licence} /> : null}

      <div
        className="flex shrink-0 flex-col items-end"
        style={USER}
        data-region="user"
      >
        <span className="font-body text-footer-label whitespace-nowrap text-ink">
          {session?.name ?? ''}
        </span>
        <span className="font-body text-tab-count whitespace-nowrap text-ink-muted">
          {session === null ? '' : session.role === 'admin' ? 'مدير' : 'كاشير'}
        </span>
      </div>
    </header>
  );
}
