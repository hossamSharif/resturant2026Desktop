import type { CSSProperties } from 'react';

import { Action } from './FormKit';
import { Ltr } from './Amount';

/*
 * T219 — date selection for the daily sales and product reports
 * (FR-085, design-plan-002.md §C.1.6, §C.3 Change 3 — APPROVED 2026-08-16).
 *
 * ---------------------------------------------------------------------------
 * A LIST OF DAYS, NOT A CALENDAR
 * ---------------------------------------------------------------------------
 * §C.3 Change 3, and the reasoning is §A.2.2 finding 2's about the native
 * select: a date picker is an OS-drawn or library-drawn surface this design
 * system does not control. It will arrive with rounded corners, a shadow, and
 * an icon-only affordance (FR-098), and none of the three can be styled away.
 *
 * A list of the last thirty days is touch-native, needs no keypad, and is built
 * from material Pass A already has — the same `--size-line-block` entry the
 * categories list uses. On an instrument with no keyboard, picking a day off a
 * list is one tap where a calendar is a navigation.
 *
 * ---------------------------------------------------------------------------
 * A CASHIER SEES NONE OF THIS (FR-090a)
 * ---------------------------------------------------------------------------
 * The shift report carries no selection at all — the control is simply absent,
 * not disabled. **And that is the courtesy, not the control**: `shift_report`,
 * `daily_sales_report`, `product_report`, and `list_shifts` each decide for
 * themselves in Rust, because the absence of a picker is not a control and the
 * IPC surface is an alternative route (SC-009a).
 */

/** An inclusive business-date range, `YYYY-MM-DD` at both ends. */
export interface DateRange {
  from: string;
  to: string;
  /** What the sentence under the answer calls this period. */
  label: string;
}

/**
 * Local calendar arithmetic, deliberately.
 *
 * `orders.business_date` is a local date stored explicitly (data-model.md
 * decisions 1 and 5), so the period the owner asks for is a local one. Going
 * through `toISOString()` here would convert to UTC and file a late-evening
 * day under tomorrow — the exact class of one-query timezone bug decision 5
 * exists to remove.
 */
export function localDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function daysAgo(count: number): Date {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() - count);
  return date;
}

const WEEKDAYS = [
  'الأحد',
  'الاثنين',
  'الثلاثاء',
  'الأربعاء',
  'الخميس',
  'الجمعة',
  'السبت',
];

const MONTHS = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'مايو',
  'يونيو',
  'يوليو',
  'أغسطس',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
];

/**
 * `الأحد 16 أغسطس` — the words a person uses for a day.
 *
 * Written out rather than taken from `Intl.DateTimeFormat`, which would render
 * the numerals in Eastern Arabic digits on an Arabic locale. FR-095 requires
 * Western digits everywhere, and a formatter that decides that for us is a
 * second source of truth for it.
 */
export function describeDay(iso: string): string {
  const date = new Date(`${iso}T12:00:00`);
  return `${WEEKDAYS[date.getDay()]} ${date.getDate()} ${MONTHS[date.getMonth()]}`;
}

export function todayRange(): DateRange {
  const day = localDate(daysAgo(0));
  return { from: day, to: day, label: 'اليوم' };
}

export function yesterdayRange(): DateRange {
  const day = localDate(daysAgo(1));
  return { from: day, to: day, label: `أمس، ${describeDay(day)}` };
}

export function dayRange(iso: string): DateRange {
  return { from: iso, to: iso, label: describeDay(iso) };
}

interface DateRangeSelectProps {
  range: DateRange;
  onRange: (range: DateRange) => void;
  /** True while the day list is showing, so the third action reads as current. */
  picking: boolean;
  onPick: () => void;
}

/**
 * The three actions, in the title track — Pass A's action grammar, unchanged.
 *
 * The selected period is an **ink plate** and the others are quiet text, the
 * same *primary is visible across the room, dismissing is not* distinction
 * §A.3 Change 1 established. There is no third treatment for "selected".
 */
export function DateRangeSelect({
  range,
  onRange,
  picking,
  onPick,
}: DateRangeSelectProps) {
  const today = todayRange();
  const yesterday = yesterdayRange();
  const isToday = !picking && range.from === today.from && range.to === today.to;
  const isYesterday =
    !picking && range.from === yesterday.from && range.to === yesterday.to;

  return (
    <div className="flex items-center" style={{ gap: 'var(--space-3)' }}>
      <Action
        name="range-today"
        label="اليوم"
        variant={isToday ? 'primary' : 'quiet'}
        onClick={() => onRange(today)}
      />
      <Action
        name="range-yesterday"
        label="أمس"
        variant={isYesterday ? 'primary' : 'quiet'}
        onClick={() => onRange(yesterday)}
      />
      <Action
        name="range-pick"
        label="اختر يومًا"
        variant={picking || (!isToday && !isYesterday) ? 'primary' : 'quiet'}
        onClick={onPick}
      />
    </div>
  );
}

/* ===========================================================================
 * The day list
 * ======================================================================== */

/*
 * T074 — the admin register's density, on the redesigned row.
 *
 * `var(--register-control-pad)` rather than a fixed spacing step, and the card
 * radius and hairline that every other row in this application now carries. The
 * accent edge stays: it marks the chosen range, which is the same job the
 * reference's teal edge does on its selected category row.
 */
const ENTRY: CSSProperties = {
  blockSize: 'var(--size-line-block)',
  paddingInline: 'var(--register-control-pad)',
  backgroundColor: 'var(--color-surface-raised)',
  borderRadius: 'var(--radius-control)',
  borderWidth: 'var(--size-hairline)',
  borderStyle: 'solid',
  borderColor: 'var(--color-hairline)',
  borderInlineStartWidth: 'var(--size-cat-edge)',
  borderInlineStartColor: 'var(--color-accent)',
};

/** How far back the list goes. Thirty days is §C.1.6's figure. */
const DAYS = 30;

/**
 * The last thirty days as entries — Pass A's `--size-line-block` entry, one
 * date each, separated by a gap of bare counter rather than by a rule.
 *
 * The stack is capped at the panel measure and does not widen at 1920, for the
 * same reason the report column does not (§C.1.2 rule 7): a full-width row
 * would put the weekday at one edge of the screen and its date at the other.
 */
export function DayPicker({
  onPickDay,
  onCancel,
}: {
  onPickDay: (iso: string) => void;
  onCancel: () => void;
}) {
  const days = Array.from({ length: DAYS }, (_, index) => localDate(daysAgo(index)));

  return (
    <div
      className="flex h-full w-full flex-col overflow-hidden"
      style={{ backgroundColor: 'var(--color-surface)' }}
      data-screen="day-picker"
    >
      <div
        className="flex shrink-0 items-center justify-between"
        style={{
          blockSize: 'var(--size-panel-title-block)',
          paddingInline: 'var(--space-5)',
        }}
      >
        <h2 className="font-display text-brand text-ink">اختر يومًا</h2>
        <Action name="cancel-day-pick" label="إلغاء" variant="quiet" onClick={onCancel} />
      </div>

      <div
        className="flex flex-col overflow-y-auto"
        style={{
          gap: 'var(--space-2)',
          padding: 'var(--space-5)',
          maxInlineSize: 'calc(var(--size-panel-inline) * 2)',
        }}
        data-region="day-entries"
      >
        {days.map((iso) => (
          <button
            key={iso}
            type="button"
            data-day={iso}
            onClick={() => onPickDay(iso)}
            className="flex shrink-0 items-center justify-between"
            style={ENTRY}
          >
            <span className="font-body text-line text-ink">{describeDay(iso)}</span>
            {/* The ISO date, LTR in Western digits like every other numeral
              * (FR-095). It is what the report is actually keyed on, so it is
              * shown rather than hidden behind the friendly form. */}
            <Ltr
              className="text-footer-label"
              style={{ color: 'var(--color-ink-muted)' }}
            >
              {iso}
            </Ltr>
          </button>
        ))}
      </div>
    </div>
  );
}
