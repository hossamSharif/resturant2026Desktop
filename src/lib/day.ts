/*
 * How a day is written in words.
 *
 * Lifted out of `DateRangeSelect.tsx` by T083, unchanged. It is a pure string
 * function over an ISO date with no React, no tokens, and no DOM in it, so
 * `src/lib` is where it always belonged — and `tests/e2e/baseline-equality.spec.ts`
 * needs to call it from Node to normalise the one date-bearing string in the
 * committed report baseline (see that file for why).
 *
 * The alternative was for the spec to carry its own copy of the weekday and
 * month lists, which would have been a second source of truth for the exact
 * strings it exists to compare. This move keeps it at one.
 */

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
 *
 * Noon rather than midnight, so a timezone offset in either direction cannot
 * roll the date onto the neighbouring day.
 */
export function describeDay(iso: string): string {
  const date = new Date(`${iso}T12:00:00`);
  return `${WEEKDAYS[date.getDay()]} ${date.getDate()} ${MONTHS[date.getMonth()]}`;
}
