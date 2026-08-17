import type { CSSProperties, ReactNode } from 'react';

import { Amount } from './Amount';

/*
 * Pass C's report pattern (design-plan-002.md §C.1.2, §C.3 — APPROVED
 * 2026-08-16).
 *
 * ---------------------------------------------------------------------------
 * THE ANSWER, THEN THE WORKING
 * ---------------------------------------------------------------------------
 * §C.1.0's governing idea, and the reason there is no card grid anywhere in
 * this feature: **a row of equal-weight figures makes the reader do the
 * synthesis**, which is exactly the work a report is supposed to have done for
 * them. So every report opens with ONE figure at `--text-total`, with a plain
 * sentence saying what it answers, and everything below is the working that
 * produced it — one column, in the order the arithmetic runs.
 *
 * ---------------------------------------------------------------------------
 * THE PRINTED FORM CHOSE THIS LAYOUT (§C.1.1)
 * ---------------------------------------------------------------------------
 * FR-082 prints the shift report through the receipt renderer: 576 or 384 dots
 * wide, **one bit deep**. One bit means no ground tone, so a card grid prints
 * as figures floating in white with nothing indicating what grouped them. A
 * single labelled column at the panel measure *is already a receipt* and
 * survives the reduction with nothing lost.
 *
 * The on-screen report and the printed one are therefore the same document at
 * two resolutions, not two designs kept in sync.
 *
 * ---------------------------------------------------------------------------
 * THREE RULES THIS FILE ENFORCES STRUCTURALLY
 * ---------------------------------------------------------------------------
 * 1. **No rule, border, divider, or hairline** (§0). Groups are a heading and
 *    space — Pass A's §A.3 Change 3, reused verbatim.
 * 2. **The column does not widen at 1920** (§C.1.2 rule 7). It stays at
 *    `--size-panel-inline` and the counter takes the extra room; a figure
 *    column stretched to the full grid region puts a label and its number at
 *    opposite ends
 *    of the screen, which is how a report becomes unreadable.
 * 3. **No line sums cash and bank** (§C.1.2 rule 6, FR-047, FR-088). There is
 *    no component here that could render one — a reader who wants the total
 *    adds two numbers, which is the correct friction for the figure whose
 *    misreading FR-046 exists to prevent.
 */

const COLUMN: CSSProperties = {
  inlineSize: 'var(--size-panel-inline)',
  // Rule 7. The cap and the size are the same value, stated twice, because a
  // future `width: 100%` here would silently undo the whole rule.
  maxInlineSize: 'var(--size-panel-inline)',
  padding: 'var(--space-5)',
};

const SENTENCE: CSSProperties = {
  color: 'var(--color-ink-muted)',
  marginBlockStart: 'var(--space-2)',
};

const GROUP: CSSProperties = {
  marginBlockStart: 'var(--space-7)',
  gap: 'var(--space-3)',
};

const HEADING: CSSProperties = {
  color: 'var(--color-ink)',
  marginBlockEnd: 'var(--space-4)',
};

/**
 * The scrolling ground a report sits on.
 *
 * `--color-surface` — bare counter. The column is not a raised slab either:
 * §C.1.1's argument is that the report *is* a sheet of paper, and a sheet on a
 * counter with another sheet under it is two grounds doing one job. The single
 * measure is what holds it together.
 */
export function ReportColumn({
  name,
  children,
}: {
  name: string;
  children: ReactNode;
}) {
  return (
    <div
      className="flex h-full w-full flex-col overflow-y-auto"
      style={{ backgroundColor: 'var(--color-surface)' }}
      data-screen={name}
    >
      <div className="flex flex-col" style={COLUMN} data-region="report-column">
        {children}
      </div>
    </div>
  );
}

interface AnswerProps {
  /** What the figure is — `الصافي`, `الفرق`. */
  label: string;
  /**
   * The one figure, at `--text-total`. Money passes `minor`; the product
   * report's answer is a name and a count, so it passes `children` instead —
   * quantities are not money and must not be dressed as it.
   */
  minor?: number;
  children?: ReactNode;
  /**
   * The sentence under the answer, naming the period and any qualification —
   * *بعد الخصومات*, *لا تشمل الطلبات الملغاة*. **This is where both zero states
   * do their work** (§C.1.4): the layout never collapses, the sentence changes.
   */
  sentence: string;
  /** `--color-alert`, for a short drawer only. Never merely for non-zero. */
  alert?: boolean;
  name: string;
}

/**
 * The one figure the report answers, at the block-start, never in a box.
 *
 * `--text-total` is the largest thing on the screen and it stays well
 * below the change window's `--text-change`, which nothing outside the
 * till approaches (§B.1.3's register table, unchanged by this pass).
 */
export function Answer({
  label,
  minor,
  children,
  sentence,
  alert = false,
  name,
}: AnswerProps) {
  return (
    <section className="flex flex-col" data-region={`answer-${name}`}>
      <span className="font-body text-footer-label" style={{ color: 'var(--color-ink-muted)' }}>
        {label}
      </span>
      {minor === undefined ? (
        <span className="font-display text-total text-ink" data-figure={`answer-${name}`}>
          {children}
        </span>
      ) : (
        <Amount
          minor={minor}
          className="text-total"
          quietMarker
          data-figure={`answer-${name}`}
        />
      )}
      <p
        className="font-body text-footer-label"
        data-figure={`sentence-${name}`}
        style={{
          ...SENTENCE,
          ...(alert ? { color: 'var(--color-alert)' } : undefined),
        }}
      >
        {sentence}
      </p>
    </section>
  );
}

/**
 * A group of the working: a heading and space. **No box, no border, no rule.**
 *
 * The heading is `--color-ink` where a field label is `--color-ink-muted` —
 * §A.4's finding, reused: with no container marking where a group starts, the
 * heading is the only thing that can, so it has to carry it on its own.
 */
export function ReportGroup({
  heading,
  name,
  children,
}: {
  heading: string;
  name: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col" style={GROUP} data-group={name}>
      <h2 className="font-display text-footer-label" style={HEADING}>
        {heading}
      </h2>
      <div className="flex flex-col" style={{ gap: 'var(--space-3)' }}>
        {children}
      </div>
    </section>
  );
}

/**
 * One line of the working: label inline-start, figure inline-end.
 *
 * Money goes through `<Amount>` and therefore `formatSDG`, LTR in Western
 * digits (FR-095, Principle II). A `count` is **not** money and is rendered as
 * a bare LTR numeral — dressing a quantity as an amount is how a product
 * report starts reading as revenue.
 */
export function ReportLine({
  label,
  minor,
  count,
  name,
  note,
}: {
  label: string;
  minor?: number;
  count?: number;
  name: string;
  /** A qualification beside the label — an authorizer, a void's reason. */
  note?: string;
}) {
  return (
    <div className="flex items-baseline justify-between" data-line={name}>
      <span className="font-body text-line text-ink">
        {label}
        {note ? (
          /*
           * T227 finding 2 — the note is separated by a MIDDLE DOT, not by a
           * space.
           *
           * The §C.4 capture showed `دجاج مشويات` reading as one phrase: an
           * item name and its category, both Arabic, differing only in size and
           * tone, ran together into what looked like a two-word dish. The dot
           * is a character rather than a rule, so it costs §0 nothing, and it
           * survives the reduction to one bit on paper — where the same pairing
           * appears on the discount lines of the printed shift report.
           */
          <span className="text-footer-label" style={{ color: 'var(--color-ink-muted)' }}>
            {' · '}
            {note}
          </span>
        ) : null}
      </span>
      {minor !== undefined ? (
        <Amount
          minor={minor}
          className="text-line-amount"
          quietMarker
          data-figure={name}
        />
      ) : count !== undefined ? (
        <bdi
          dir="ltr"
          data-figure={name}
          className="font-numeric text-line-amount tabular-nums text-ink"
        >
          {count}
        </bdi>
      ) : (
        // A line whose whole content is its label — a void's reason and who
        // authorized it. The slot stays, empty, so the lines above and below
        // keep their alignment.
        <span data-figure={name} />
      )}
    </div>
  );
}

/**
 * One hour of the tally (§C.1.3, §C.3 Change 2).
 *
 * **The numbers are the data and the bar is the annotation**, which is the
 * correct way round for a document whose whole purpose is figures — a bar
 * without its number is a sparkline, and the brief bans the vocabulary.
 *
 * No axis, no gridline, no scale label, no legend: all four are furniture made
 * of hairlines, and §0 bans hairlines outright. The row's own figure is the
 * scale. The bar is `--color-ink`, not the accent, because teal stays reserved
 * for the selected payment method and the focus ring — and near-black on bone
 * is the highest-contrast pairing available, which is what *legible at arm's
 * length on a cheap panel* asks for.
 *
 * **An empty hour renders at zero length rather than being dropped.** A quiet
 * hour is information, and omitting it would make the day look continuous when
 * it was not.
 */
export function TallyRow({
  hour,
  minor,
  orders,
  fraction,
}: {
  hour: number;
  minor: number;
  orders: number;
  /** 0…1 of the busiest hour on the report. The bar's length, and nothing else. */
  fraction: number;
}) {
  const label = `${String(hour).padStart(2, '0')}:00`;
  return (
    <div
      className="flex items-center"
      style={{ gap: 'var(--space-4)' }}
      data-hour={hour}
    >
      <bdi
        dir="ltr"
        className="font-numeric text-footer-label tabular-nums shrink-0"
        style={{ color: 'var(--color-ink-muted)', inlineSize: 'var(--space-8)' }}
      >
        {label}
      </bdi>

      {/* The bar's track is bare counter — no well, no outline, nothing drawn
        * where there is no ink. An hour with no trade is an empty row, not an
        * empty container. */}
      <div className="min-w-0 flex-1">
        <div
          data-figure={`tally-bar-${hour}`}
          data-fraction={fraction.toFixed(3)}
          style={{
            blockSize: 'var(--space-3)',
            inlineSize: `${Math.round(fraction * 100)}%`,
            backgroundColor: 'var(--color-ink)',
          }}
        />
      </div>

      <Amount
        minor={minor}
        className="text-footer-label"
        quietMarker
        data-figure={`tally-amount-${hour}`}
      />
      <bdi
        dir="ltr"
        data-figure={`tally-orders-${hour}`}
        className="font-numeric text-footer-label tabular-nums shrink-0"
        style={{ color: 'var(--color-ink-muted)', inlineSize: 'var(--space-8)' }}
      >
        {orders}
      </bdi>
    </div>
  );
}
