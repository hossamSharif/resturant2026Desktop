import type { CSSProperties } from 'react';

import {
  IconLogout,
  IconOrder,
  IconReports,
  IconSettings,
  IconShift,
} from './NavIcons';

/*
 * The navigation rail (FR-051).
 *
 * Four of its five destinations do not exist in v1. They are rendered as
 * genuinely disabled rather than omitted, because a rail holding one item
 * communicates less than a rail that shows where the product is going — and
 * because a disabled control is honest where a fake working one is not. Shifts,
 * reports and settings arrive in later features; tables and customers, which
 * the reference screenshot carries, never do (Constitution Principle XVI).
 *
 * Every item carries a WORD, not only a mark (FR-048). That is the whole reason
 * --size-nav-inline is as wide as it is, rather than the narrow strip an
 * icon-only rail would need: staff turnover is high and nothing here may assume
 * prior knowledge of the software.
 *
 * No category colour appears in this rail. Colour belongs to the grid, and the
 * chrome stays white so it cannot compete with it (design-plan.md §5).
 */

/*
 * T048 — the reference's sidebar treatment (Story 3 scenario 2).
 *
 * The reference paints its sidebar on the page ground rather than on a raised
 * plane, separates it from the content with a hairline, and marks the active
 * destination with a MINT FILL carrying the teal. Feature 001 marked it with a
 * teal edge rule instead, which belonged to a direction that had no fills in it.
 *
 * The fill is adopted and the edge is dropped. Two markers for one state is one
 * too many, and the fill is the one that survives being read at an angle on a
 * cheap panel — a thin rule at the inline edge of a narrow rail is the first
 * thing to disappear.
 */
const RAIL: CSSProperties = {
  inlineSize: 'var(--size-nav-inline)',
  backgroundColor: 'var(--color-surface)',
  borderInlineEndWidth: 'var(--size-hairline)',
  borderInlineEndStyle: 'solid',
  borderInlineEndColor: 'var(--color-hairline)',
  paddingBlock: 'var(--space-4)',
  paddingInline: 'var(--space-2)',
  gap: 'var(--space-2)',
};

const ITEM: CSSProperties = {
  blockSize: 'var(--size-touch-action)',
  gap: 'var(--space-1)',
  borderRadius: 'var(--radius-control)',
};

/*
 * `--color-primary-tint` is the fill and `--color-accent` is the mark. That is
 * the reference's own pairing, and it is also the safe one: the mint carries
 * ink and the teal was contrast-corrected against every surface it lands on.
 */
const ACTIVE: CSSProperties = {
  backgroundColor: 'var(--color-primary-tint)',
  color: 'var(--color-accent)',
};

const IDLE: CSSProperties = {
  color: 'var(--color-ink-muted)',
};

interface Destination {
  id: string;
  label: string;
  Icon: (props: { className?: string }) => React.JSX.Element;
  /** Built yet? Shifts and reports arrive with Stories 4 and 7. */
  available: boolean;
  /**
   * T117 — administrator only (FR-033, FR-034, FR-035).
   *
   * A restricted destination is **not rendered at all** for a cashier, rather
   * than rendered disabled. Disabled would advertise a section they cannot
   * reach and invite them to ask why; FR-035 wants it unreachable, and the
   * honest expression of "not for you" is absence.
   *
   * This is the courtesy. **The control is `require_admin` in Rust**, because
   * FR-035 says "not reachable by any alternative route" and the IPC surface is
   * an alternative route.
   */
  adminOnly?: boolean;
}

const DESTINATIONS: Destination[] = [
  { id: 'order', label: 'الطلب', Icon: IconOrder, available: true },
  // Story 4 made this real. It was genuinely disabled through Stories 1–3
  // rather than omitted, per the comment above; leaving it disabled now would
  // be the fake working control that comment exists to avoid, inverted.
  { id: 'shift', label: 'الورديّة', Icon: IconShift, available: true },
  // Story 7 made this real, on the same reasoning `الورديّة` was turned on in
  // Story 4: it was genuinely disabled while there was nothing behind it, and
  // leaving it disabled now would be the fake working control inverted.
  { id: 'reports', label: 'التقارير', Icon: IconReports, available: true, adminOnly: true },
  { id: 'menu', label: 'القائمة', Icon: IconSettings, available: true, adminOnly: true },
  // `الموظفون`, not `المستخدمون`: the longer word CLIPPED at
  // --size-nav-inline in the §A.4 screenshot, rendering as `لمستخدمون`, and a
  // clipped word is worse than no word (FR-098). It is also what the staff
  // call themselves — the brief asks for their vocabulary, not the schema's.
  { id: 'staff', label: 'الموظفون', Icon: IconSettings, available: true, adminOnly: true },
  { id: 'settings', label: 'الإعدادات', Icon: IconSettings, available: true, adminOnly: true },
];

/*
 * T115 — sign-out became real in Story 3, when there was finally a session to
 * end. Feature 001 rendered it genuinely disabled because nothing was signed
 * in; leaving it disabled now would be the fake working control that comment
 * was written to avoid, inverted.
 */
const SIGN_OFF: Destination = {
  id: 'logout',
  label: 'خروج',
  Icon: IconLogout,
  available: true,
};

interface NavItemProps extends Destination {
  isActive: boolean;
  onNavigate?: (id: string) => void;
}

function NavItem({ id, label, Icon, available, isActive, onNavigate }: NavItemProps) {
  return (
    <button
      type="button"
      data-nav={id}
      data-nav-available={available}
      disabled={!available}
      aria-disabled={!available}
      aria-current={isActive ? 'page' : undefined}
      onClick={available ? () => onNavigate?.(id) : undefined}
      className="flex w-full flex-col items-center justify-center disabled:cursor-default"
      style={{ ...ITEM, ...(isActive ? ACTIVE : IDLE) }}
    >
      <Icon className="size-6" />
      <span className="font-display text-nav whitespace-nowrap">{label}</span>
    </button>
  );
}

interface NavRailProps {
  /** Which destination is showing. Defaults to the till. */
  active?: string;
  onNavigate?: (id: string) => void;
  /** T117 — a cashier is shown no administrative destination at all. */
  isAdmin?: boolean;
}

export function NavRail({ active = 'order', onNavigate, isAdmin = false }: NavRailProps) {
  const visible = DESTINATIONS.filter((d) => isAdmin || !d.adminOnly);

  return (
    <nav
      data-region="nav"
      aria-label="التنقل"
      className="flex h-full flex-col"
      style={RAIL}
    >
      {visible.map((destination) => (
        <NavItem
          key={destination.id}
          {...destination}
          isActive={destination.id === active}
          onNavigate={onNavigate}
        />
      ))}

      {/* Sign-off sits at the block-end, away from the destinations, so it is
        * never the neighbour of a control a cashier taps at speed. */}
      <div className="mt-auto">
        <NavItem {...SIGN_OFF} isActive={false} onNavigate={onNavigate} />
      </div>
    </nav>
  );
}
