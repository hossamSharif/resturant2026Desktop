import type { CSSProperties, ReactNode } from 'react';

import { AppHeader } from './AppHeader';
import { NavRail } from './NavRail';

/*
 * The shell an administrative screen sits inside
 * (design-plan-002.md §0 — "New screens sit inside the existing shell:
 * AppHeader and NavRail persist").
 *
 * ---------------------------------------------------------------------------
 * THREE ROWS, NOT TWO — and the third one is load-bearing
 * ---------------------------------------------------------------------------
 * The obvious frame here is header + content, because an administrative screen
 * has no category band. That was the first version, and it was wrong:
 *
 *   till      header 64 · band 88 · content  →  nav rail at y=152, height 616
 *   settings  header 64 · content            →  nav rail at y=64,  height 704
 *
 * The rail persisted, but its BUTTONS MOVED. Tapping `الإعدادات` and then
 * `الطلب` would need the thumb in two different places, which is precisely the
 * failure `design-brief.md` names when it says controls must never move,
 * reflow, or reorder between states — muscle memory is the primary interaction
 * model. Caught by `us1-settings.spec.ts` comparing the two bounding boxes,
 * not by reading the layout.
 *
 * So this frame reserves the band's track as well, and **spends it on the
 * screen title** rather than leaving it empty. The rail lands in the identical
 * rectangle on both screens, and the row is not wasted.
 *
 * Every track is an existing token; the pass added none:
 *
 *   --size-header-block   the header, full width, identical at both resolutions
 *   --size-rail-block     the title row, where the till puts its category band
 *   --size-nav-inline     the rail, inline-start (the RIGHT edge in RTL)
 *
 * ---------------------------------------------------------------------------
 * Why this is a separate component from the till's own frame
 * ---------------------------------------------------------------------------
 * The till carries a fourth track these screens do not — the fixed order panel
 * (--size-panel-inline) — and its grid is three columns to this one's two.
 *
 * Folding both into one component would mean a template with optional tracks,
 * and the till's frame is what feature 001's `viewport-fit` and
 * `position-stability` specs measure in real pixels. Those assertions are the
 * reason "controls never move" is structural rather than careful, and a shared
 * abstraction would put the most heavily-asserted layout in the application one
 * prop away from changing shape.
 *
 * What must not diverge — the three track sizes and which components fill them
 * — is exactly what is shared, and the spec asserts it.
 */

const FRAME: CSSProperties = {
  gridTemplateRows: [
    'var(--size-header-block)',
    'var(--size-rail-block)',
    '1fr',
  ].join(' '),
  gridTemplateColumns: ['var(--size-nav-inline)', '1fr'].join(' '),
};

/*
 * T069 — the reference's admin title row (`manage.png`).
 *
 * The reference sets its content header on the page ground with the screen's
 * name at the inline-start edge and its ONE primary action — a filled teal
 * button — at the inline-end edge, separated from the content below by a
 * hairline rather than by a fill.
 *
 * That is the same device the till's header and nav rail now use on their own
 * edges. One grammar for "this is chrome, that is content", across both
 * registers, which is what makes the two screens read as one application rather
 * than as a till and a separate admin tool.
 */
const TITLE_ROW: CSSProperties = {
  blockSize: 'var(--size-rail-block)',
  paddingInline: 'var(--space-5)',
  gap: 'var(--space-3)',
  backgroundColor: 'var(--color-surface)',
  borderBlockEndWidth: 'var(--size-hairline)',
  borderBlockEndStyle: 'solid',
  borderBlockEndColor: 'var(--color-hairline)',
};

interface AdminFrameProps {
  title: string;
  /** Which nav destination is showing, so the rail marks it. */
  active: string;
  onNavigate: (id: string) => void;
  isAdmin?: boolean;
  /** Screen-level actions, in the title row — the same place on every screen. */
  actions?: ReactNode;
  children: ReactNode;
}

export function AdminFrame({
  title,
  active,
  onNavigate,
  isAdmin = false,
  actions,
  children,
}: AdminFrameProps) {
  return (
    <div
      className="grid h-full w-full overflow-hidden bg-surface"
      style={FRAME}
      data-region="admin-frame"
    >
      {/* The header's search filters the menu, which is a till concern. It is
        * rendered inert here rather than omitted, so the header does not change
        * height or content position between destinations (FR-099). */}
      <div className="col-span-full">
        <AppHeader search="" onSearch={() => {}} />
      </div>

      <header
        className="col-span-full flex items-center justify-between"
        data-region="title"
        style={TITLE_ROW}
      >
        <h1 className="font-display text-brand text-ink">{title}</h1>
        <div className="flex items-center" style={{ gap: 'var(--space-3)' }}>
          {actions}
        </div>
      </header>

      <NavRail active={active} onNavigate={onNavigate} isAdmin={isAdmin} />

      <main className="min-h-0 overflow-hidden">{children}</main>
    </div>
  );
}
