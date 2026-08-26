import type { CSSProperties, ReactNode } from 'react';

import { Amount, Ltr } from './Amount';

/*
 * The report pattern.
 *
 * Pass C of feature 002 (design-plan-002.md §C.1.2, §C.3) established the
 * STRUCTURE — one answer, then the working in the order the arithmetic runs —
 * and T078 of feature 003 restyles that structure into the reference's
 * language at the admin register. The structure survives; the surface does not.
 *
 * ---------------------------------------------------------------------------
 * WHAT SURVIVES FROM PASS C, AND WHY IT SURVIVES
 * ---------------------------------------------------------------------------
 * 1. **One answer at `--text-total`, then the working.** §C.1.0's governing
 *    idea: a row of equal-weight figures makes the reader do the synthesis,
 *    which is the work a report is supposed to have done for them. Feature 003
 *    changes the reference this design copies; it does not change what a report
 *    is for.
 *
 * 2. **The column does not widen to the screen.** §C.1.2 rule 7. A figure
 *    column stretched to the full grid region puts a label and its number at
 *    opposite ends of the screen, which is how a report becomes unreadable at
 *    1920 having been legible at 1366.
 *
 * 3. **No line sums cash and bank** (§C.1.2 rule 6, FR-047, FR-088, and
 *    feature 003 FR-005). There is no component here that could render one.
 *
 * 4. **The printed form still chose the single column** (§C.1.1). FR-082 prints
 *    the shift report through the receipt renderer at one bit deep, where a
 *    card grid prints as figures floating in white with nothing indicating what
 *    grouped them. A labelled column at a fixed measure *is already a receipt*.
 *
 * ---------------------------------------------------------------------------
 * WHAT T078 REVERSES, AND WHY THE REVERSAL IS DELIBERATE
 * ---------------------------------------------------------------------------
 * Pass C enforced §0's ban: **no rule, border, divider, or hairline anywhere**,
 * with groups marked by a heading and space alone. That ban belonged to feature
 * 001's invented direction — *the enamelled counter*: zero radius, no shadows,
 * no hairlines. **design-plan-003.md §0 retires that direction outright**, on
 * Constitution XIII's rationale: with a reference in hand the agent stops
 * inventing one.
 *
 * The reference's own language is rounded cards, one very soft shadow paired
 * with a hairline at `--size-hairline` (§1.4), and a near-white ground. So this
 * file now draws
 * what Pass C banned, and the reversal is the point rather than a regression:
 *
 *   - The report is a **card** — `--color-surface-raised`, `--radius-card`,
 *     `--shadow-soft`, and `--color-hairline` at `--size-hairline`. The shadow
 *     and the hairline are ONE device and are never used apart (contract §1.4):
 *     the shadow alone reads as a smudge on a cheap panel, the hairline alone
 *     reads as a table with no paper under it.
 *
 *   - The working is a **dense table** at the admin register (Constitution
 *     XI-b, FR-016). Rows are separated by a hairline rather than by space,
 *     which is what buys the density: a reader comparing eleven figures down a
 *     column tracks them across a rule, and space alone at this row height
 *     leaves the eye without a guide.
 *
 *   - Row rhythm is `var(--register-control-pad)`, not a fixed spacing step.
 *     One component, two registers, no branch — the `[data-register]` wrapper
 *     decides (contract §2). These screens live under `admin`, so they take the
 *     reference's density directly; the identical component under `till` is
 *     comfortable at arm's length. Neither is a variant.
 *
 * ---------------------------------------------------------------------------
 * THE FIGURES ARE FROZEN, AND THIS FILE IS WHERE THEY WOULD HAVE MOVED
 * ---------------------------------------------------------------------------
 * `baseline/report-figures.json` records every `[data-figure]` this file
 * renders, captured on the PRE-redesign build, and `baseline-equality.spec.ts`
 * asserts EXACT equality against it (FR-031b, SC-009). The redesign is visual.
 * A figure that moves is a defect, not a design decision — so every restyle
 * here changes a surface and none changes a string, a rounding, or which
 * element carries a `data-figure`.
 */

/** The hairline and the shadow are one device, never used apart (§1.4). */
const HAIRLINE = {
  borderWidth: 'var(--size-hairline)',
  borderStyle: 'solid',
  borderColor: 'var(--color-hairline)',
} as const;

/*
 * The card the report is printed on.
 *
 * Pass C put the column straight on the bare counter, arguing that a sheet on a
 * counter with another sheet under it is two grounds doing one job. That was
 * true of a design with no shadow and no radius in it; under the reference's
 * language the sheet is exactly the right metaphor and the card is how the
 * reference draws one. The ground below stays `--color-surface`.
 *
 * The measure is capped at TWICE the order panel — the same cap T176 derived
 * for the order-history stack, reused rather than tokenised again (the token
 * surface is closed, contract §1). At 1366 the region is already narrower than
 * the cap, so it does nothing there; at 1920 it is the whole of rule 7.
 */
const COLUMN: CSSProperties = {
  inlineSize: '100%',
  maxInlineSize: 'calc(var(--size-panel-inline) * 2)',
  backgroundColor: 'var(--color-surface-raised)',
  borderRadius: 'var(--radius-card)',
  ...HAIRLINE,
  boxShadow: 'var(--shadow-soft)',
  // The card's own inset. Rows below carry the register's rhythm on the block
  // axis only, so the inline edge is set once, here.
  paddingBlock: 'var(--register-control-pad)',
  paddingInline: 'var(--register-control-pad)',
};

/** The ground the card sits on, and the room around it. */
const GROUND: CSSProperties = {
  backgroundColor: 'var(--color-surface)',
  padding: 'var(--space-5)',
};

const SENTENCE: CSSProperties = {
  color: 'var(--color-ink-muted)',
  marginBlockStart: 'var(--space-2)',
};

/*
 * A group opens with a rule across the full measure, which is what makes the
 * table read as a table rather than as three loose lists. The heading sits
 * under it, and the first row's own rule closes the header off — a caption
 * band, drawn with the one device this feature owns.
 */
const GROUP: CSSProperties = {
  marginBlockStart: 'var(--register-control-pad)',
  paddingBlockStart: 'var(--register-control-pad)',
  borderBlockStartWidth: 'var(--size-hairline)',
  borderBlockStartStyle: 'solid',
  borderBlockStartColor: 'var(--color-hairline)',
};

const HEADING: CSSProperties = {
  color: 'var(--color-ink)',
  marginBlockEnd: 'var(--space-2)',
};

/*
 * One row of the dense table.
 *
 * The rule is on the BLOCK-START edge of every row, so a group with one row and
 * a group with eleven both close on space rather than on a rule left hanging
 * under the last figure. It also means the first row's rule doubles as the
 * heading's underline, which is the one rule a table actually needs.
 */
const LINE: CSSProperties = {
  paddingBlock: 'calc(var(--register-control-pad) / 2)',
  gap: 'var(--space-4)',
  borderBlockStartWidth: 'var(--size-hairline)',
  borderBlockStartStyle: 'solid',
  borderBlockStartColor: 'var(--color-hairline)',
};

/**
 * The scrolling ground a report sits on, and the card it prints on.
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
      style={GROUND}
      data-screen={name}
    >
      <div className="flex flex-col" style={COLUMN} data-region="report-column">
        {children}
      </div>
    </div>
  );
}

/*
 * The designed zero state (T081, FR-031, US6 scenario 2).
 *
 * ---------------------------------------------------------------------------
 * IT IS AN ADDITION TO THE REPORT, NEVER A REPLACEMENT FOR IT
 * ---------------------------------------------------------------------------
 * The obvious build — swap the whole report for an illustration when the period
 * is empty — is **forbidden here, by a mechanism rather than by taste**.
 * `baseline/report-figures.json` records `gross`, `net`, `cash`, `discounts`,
 * `order-count` and the rest for the `empty` and `all-voided` periods, and
 * `baseline-equality.spec.ts` asserts every one of them still renders (T083,
 * SC-009). A zero state that collapsed the column would delete figures the
 * baseline requires, and the spec would fail — which is the correct outcome,
 * because §C.1.4's original finding still holds: a report that shrank when its
 * number was zero would teach the reader that zero is a malfunction. It is a
 * Sunday.
 *
 * So this is what the spec's "not an empty table, a blank panel, or a raw 'no
 * data' string" actually asks for: the working stays, reading honest zeros, and
 * every place that previously held a bare grey sentence now holds a designed
 * block in the interface's voice — a title and the next useful action, the same
 * two-line shape `ItemGrid`'s empty state uses (SC-020's consistency).
 */
const ZERO_BASE: CSSProperties = {
  paddingBlock: 'var(--register-control-pad)',
  paddingInline: 'var(--register-control-pad)',
  marginBlockStart: 'var(--space-2)',
  gap: 'var(--space-1)',
  borderRadius: 'var(--radius-control)',
};

/*
 * TWO TONES, AND THE REASON IS WHAT THE FIRST CAPTURE LOOKED LIKE.
 *
 * The first build gave every zero block the mint tint. On the T084 capture the
 * empty daily sales report came back carrying two mint slabs and the empty
 * product report two more, stacked one group apart — and the effect was that
 * the report's actual answer, the `0` at `--text-total`, was the quietest thing
 * on a screen shouting twice about being empty. Four panels saying "nothing
 * here" is not a designed zero state; it is a designed zero state repeated
 * until it becomes wallpaper.
 *
 * So the tint is spent once, on the one block that answers *is this period
 * empty* — and the group-level blocks, which answer the much smaller question
 * *is this group empty*, are drawn on the raised plane with a hairline. They
 * are still designed states in the interface's voice, still a title and a next
 * action rather than a bare grey sentence, and they no longer compete with the
 * figure they sit under.
 */
const ZERO_PERIOD: CSSProperties = {
  ...ZERO_BASE,
  backgroundColor: 'var(--color-primary-tint)',
};

const ZERO_GROUP: CSSProperties = {
  ...ZERO_BASE,
  backgroundColor: 'var(--color-surface)',
  ...HAIRLINE,
};

export function ReportZero({
  title,
  hint,
  name,
  tone = 'group',
}: {
  title: string;
  hint: string;
  name: string;
  /**
   * `period` is the report-level block and there is at most ONE per screen.
   * `group` is the default, because most zero blocks are group-level and the
   * cheap mistake is reaching for the loud one.
   */
  tone?: 'period' | 'group';
}) {
  return (
    <div
      className="flex flex-col items-center justify-center text-center"
      style={tone === 'period' ? ZERO_PERIOD : ZERO_GROUP}
      data-region={`report-zero-${name}`}
      data-tone={tone}
    >
      <span className="font-display text-line text-ink">{title}</span>
      <span className="font-body text-footer-label text-ink-muted">{hint}</span>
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
 * A group of the working: a rule, a heading, then the rows.
 *
 * T078 reverses Pass C here. Pass C marked a group with a heading and space
 * alone, because §0 banned rules outright; the reference draws its groups with
 * a hairline, and design-plan-003.md §0 retires that ban. The heading stays
 * `--color-ink` where a field label is `--color-ink-muted` — §A.4's finding
 * still holds, and a heading that now has a rule helping it is not a heading
 * that needs less weight.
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
      {/* No gap: the rows are a table now, and the hairline on each row's
        * block-start edge is what separates them. A gap here would open the
        * rule into a floating line with space on both sides of it. */}
      <div className="flex flex-col">{children}</div>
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
    <div className="flex items-baseline justify-between" style={LINE} data-line={name}>
      {/* T082 — `min-w-0` is what stops a long amount from being squeezed by a
        * long label. Without it the flex item refuses to shrink below its
        * content, the figure is pushed past the card's inline edge, and the
        * overflow is silent. The label yields; the figure never does. */}
      <span className="font-body text-line text-ink min-w-0 truncate">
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
          className="text-line-amount shrink-0"
          data-figure={name}
        />
      ) : count !== undefined ? (
        <Ltr
          data-figure={name}
          className="text-line-amount text-ink shrink-0"
        >
          {count}
        </Ltr>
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
 * No axis, no gridline, no scale label, no legend. §0's blanket hairline ban is
 * retired, so that is no longer the argument — the argument is now the brief's
 * dashboard ban, and those four are the vocabulary of one. The row carries its
 * own number, and a row that carries its number does not need an axis to read
 * it off.
 *
 * The bar stays `--color-ink` under the new palette for the reason it was ink
 * under the old one: teal is reserved for the selected payment method and the
 * focus ring, and a bar drawn in the selection colour reads as a selected row.
 * Near-black on the raised plane is also the highest-contrast pairing
 * available, which is what *legible at arm's length on a cheap panel* asks
 * for.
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
    <div className="flex items-center" style={LINE} data-hour={hour}>
      <Ltr
        className="text-footer-label shrink-0"
        style={{ color: 'var(--color-ink-muted)', inlineSize: 'var(--space-8)' }}
      >
        {label}
      </Ltr>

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
        data-figure={`tally-amount-${hour}`}
      />
      <Ltr
        data-figure={`tally-orders-${hour}`}
        className="text-footer-label shrink-0"
        style={{ color: 'var(--color-ink-muted)', inlineSize: 'var(--space-8)' }}
      >
        {orders}
      </Ltr>
    </div>
  );
}
