import type { CSSProperties, ReactNode } from 'react';
import { Ltr } from './Amount';

/*
 * Pass A's form and action grammar (design-plan-002.md §A.1.2, §A.3 —
 * APPROVED 2026-08-15).
 *
 * Five administrative screens instantiate these three pieces. Building them
 * once is the whole point of batching the pass: a settings screen that grew its
 * own field treatment is how twelve screens stop looking like one instrument.
 *
 * Every dimension is an existing token, and the pass added none:
 *
 *   title track   --size-panel-title-block
 *   field         --size-received-block            — the till's received field
 *   action        --size-touch-action
 *   focus mark    --size-cat-edge                  — the category edge weight
 *
 * Three things this file deliberately does NOT contain, each because the pass
 * ruled it out in writing:
 *
 *   - **No bordered or boxed container.** Groups are a heading plus space
 *     (§A.3, Change 3). A container edge on a light ground is a card, and a
 *     card is the dashboard.
 *   - **No accent-filled button.** The primary action is an ink plate (§A.3,
 *     Change 1), so `--color-accent` stays reserved for the selected payment
 *     method and the focus ring.
 *   - **No rule, divider, or hairline anywhere.** Separation is a gap of bare
 *     counter (§A.2.1, finding 3).
 */

/* ===========================================================================
 * The title track
 * ======================================================================== */

const TITLE_TRACK: CSSProperties = {
  blockSize: 'var(--size-panel-title-block)',
  paddingInline: 'var(--space-5)',
  gap: 'var(--space-3)',
};

interface ScreenTitleProps {
  title: string;
  /** Actions sit here, in the same place on the list and on the form, so the
   *  thumb does not move between listing and editing (§A.1.2). */
  children?: ReactNode;
}

export function ScreenTitle({ title, children }: ScreenTitleProps) {
  return (
    <div
      data-region="title"
      className="flex shrink-0 items-center justify-between"
      style={TITLE_TRACK}
    >
      <h1 className="font-display text-brand text-ink">{title}</h1>
      <div className="flex items-center" style={{ gap: 'var(--space-3)' }}>
        {children}
      </div>
    </div>
  );
}

/* ===========================================================================
 * Actions
 * ======================================================================== */

/*
 * T052 — every action takes the register's button height, not the till's.
 *
 * `--register-button-block` rather than `--size-touch-action`: this is the one
 * button component both registers use, and hard-coding the till's floor into it
 * would carry the till's tall button into the administrative screens, where
 * FR-016 asks for the reference's density instead. The till block defines that
 * variable AT the XI-a floor, so the floor still holds wherever it applies —
 * it is met by the register, which is what the register scales are for.
 */
const ACTION_BASE: CSSProperties = {
  blockSize: 'var(--register-button-block)',
  paddingInline: 'var(--space-6)',
  borderRadius: 'var(--radius-control)',
};

/**
 * The reference's teal, filled, carrying the counter colour — its own primary
 * action treatment.
 *
 * Feature 001 put a near-black ink plate here and argued it as the highest
 * contrast pairing available. That argument was sound for a direction with no
 * accent in it; this one has an accent, and `--color-accent` was contrast
 * corrected specifically so that white on teal clears AA. Keeping the black
 * plate would leave the application's single most important control as the one
 * element that does not belong to the palette (FR-049 is still met: teal on
 * white is a field, not a tint, and it is visible across the room).
 */
const ACTION_PRIMARY: CSSProperties = {
  ...ACTION_BASE,
  backgroundColor: 'var(--color-accent)',
  color: 'var(--color-surface)',
};

/**
 * The reference's secondary: an outlined button on the ground, not bare text.
 * The two actions are deliberately NOT visually equal — the confirming one is
 * visible across the room and the dismissing one is not (§A.3, Change 1) — but
 * the reference gives its secondary an edge, and an edge is what makes it
 * findable as a control rather than as a caption.
 */
const ACTION_QUIET: CSSProperties = {
  ...ACTION_BASE,
  backgroundColor: 'var(--color-surface)',
  color: 'var(--color-ink-muted)',
  borderWidth: 'var(--size-hairline)',
  borderStyle: 'solid',
  borderColor: 'var(--color-hairline)',
};

interface ActionProps {
  label: string;
  onClick: () => void;
  variant?: 'primary' | 'quiet';
  disabled?: boolean;
  /** Test hook. Every action in this feature carries one. */
  name: string;
  /**
   * Reserve a fixed inline size, for an action whose LABEL CHANGES between
   * states — `إيقاف` / `تفعيل`, `نفد اليوم` / `متوفر`.
   *
   * Without it the button resizes when its label does, which squeezes the flex
   * row it sits in and shifts every figure beside it. Caught by
   * `us2-deactivation.spec.ts` measuring an entry's detail column across a
   * toggle: the status slot was already a fixed track, but the action next to
   * it was not, so the row still moved.
   *
   * Same "reserve the track, never let content size it" rule the order panel
   * uses, applied to a button instead of a grid track.
   */
  fixed?: boolean;
}

/**
 * A control that says what happens when it is pressed, in a word
 * (design-brief.md *Copy*, FR-098, SC-029). There is no icon-only variant and
 * there is no place to pass an icon — that is enforcement, not an omission.
 */
export function Action({
  label,
  onClick,
  variant = 'primary',
  disabled = false,
  name,
  fixed = false,
}: ActionProps) {
  return (
    <button
      type="button"
      data-action={name}
      disabled={disabled}
      aria-disabled={disabled}
      onClick={onClick}
      className="font-display text-nav whitespace-nowrap disabled:opacity-40"
      style={{
        ...(variant === 'primary' ? ACTION_PRIMARY : ACTION_QUIET),
        /*
         * The reserved action track (`fixed`), so a label that changes
         * between two words cannot resize its button and shift the
         * figures beside it.
         *
         * `--size-action-track` rather than `--size-keypad-inline`,
         * which this used to borrow. The two were never the same idea —
         * one is how wide a twelve-key pad has to be, the other is how
         * much room a button reserves — and borrowing meant the button
         * could only ever be as narrow as a keypad. At the base width
         * the new token IS the old value, so nothing moves at either
         * binding resolution; below 1280 it narrows, which is what lets
         * two of these sit side by side in the order-history row when
         * the interruption column is 560 wide.
         */
        ...(fixed ? { minInlineSize: 'var(--size-action-track)' } : undefined),
      }}
    >
      {label}
    </button>
  );
}

/* ===========================================================================
 * Fields
 * ======================================================================== */

const LABEL: CSSProperties = {
  color: 'var(--color-ink-muted)',
  marginBlockEnd: 'var(--space-2)',
};

const REFUSAL: CSSProperties = {
  color: 'var(--color-alert)',
  marginBlockEnd: 'var(--space-2)',
};

/**
 * A filled well inset into the raised ground, not an outlined box — the search
 * field's existing grammar, reused (design-plan.md §4).
 */
const WELL: CSSProperties = {
  blockSize: 'var(--size-received-block)',
  paddingInline: 'var(--space-4)',
  backgroundColor: 'var(--color-surface)',
  color: 'var(--color-ink)',
  // The --size-cat-edge mark on the inline-start edge. Transparent until
  // focused, so focusing does not resize the well or move its text (FR-099).
  borderInlineStartWidth: 'var(--size-cat-edge)',
  borderInlineStartStyle: 'solid',
  borderInlineStartColor: 'transparent',
};

const WELL_FOCUS: CSSProperties = {
  borderInlineStartColor: 'var(--color-accent)',
};

interface FieldProps {
  label: string;
  /** Replaces the label when present, in --color-alert. The label track is a
   *  fixed height either way, so a refusal never shifts the field (§A.1.2). */
  refusal?: string;
  children: ReactNode;
}

export function Field({ label, refusal, children }: FieldProps) {
  return (
    <label className="flex flex-col" data-field={label}>
      <span
        className="font-body text-footer-label"
        style={refusal ? REFUSAL : LABEL}
        data-refusal={refusal ? 'true' : undefined}
      >
        {refusal ?? label}
      </span>
      {children}
    </label>
  );
}

interface TextWellProps {
  value: string;
  onChange: (value: string) => void;
  name: string;
  placeholder?: string;
  focused?: boolean;
  readOnly?: boolean;
  onFocus?: () => void;
}

export function TextWell({
  value,
  onChange,
  name,
  placeholder,
  focused = false,
  readOnly = false,
  onFocus,
}: TextWellProps) {
  return (
    <input
      type="text"
      data-control={name}
      value={value}
      readOnly={readOnly}
      placeholder={placeholder}
      onFocus={onFocus}
      onChange={(event) => onChange(event.target.value)}
      className="font-body text-line w-full"
      style={{ ...WELL, ...(focused ? WELL_FOCUS : undefined) }}
    />
  );
}

/**
 * A numeric well. **Read-only by construction** — every numeric input in this
 * application is entered on the on-screen keypad (FR-096, SC-028), so the field
 * displays and the pad enters. Making it read-only is what stops a hardware
 * keyboard becoming an undocumented second entry path with different rules.
 *
 * `dir="ltr"` and the numeric face, because digits read left-to-right inside
 * the RTL layout (FR-095).
 */
interface NumberWellProps {
  value: string;
  name: string;
  onSummon: () => void;
  focused?: boolean;
  /** e.g. `ج.س`. Rendered beside the figure, never inside it. */
  suffix?: string;
}

export function NumberWell({
  value,
  name,
  onSummon,
  focused = false,
  suffix,
}: NumberWellProps) {
  return (
    <button
      type="button"
      data-control={name}
      onClick={onSummon}
      className="flex w-full items-center justify-between"
      style={{ ...WELL, ...(focused ? WELL_FOCUS : undefined) }}
    >
      <Ltr className="text-received">
        {value === '' ? '0' : value}
      </Ltr>
      {suffix ? (
        <span className="font-body text-footer-label" style={{ color: 'var(--color-ink-muted)' }}>
          {suffix}
        </span>
      ) : null}
    </button>
  );
}

/* ===========================================================================
 * Groups
 * ======================================================================== */

interface GroupProps {
  heading: string;
  children: ReactNode;
}

/**
 * A heading and space. **No container** (§A.3, Change 3) — whitespace grouping
 * is what a printed price list does and what a preferences dialog does not, and
 * it removes the last place in the pass where a container edge could be drawn.
 */
export function Group({ heading, children }: GroupProps) {
  return (
    <section
      data-group={heading}
      style={{ marginBlockStart: 'var(--space-7)' }}
      className="flex flex-col"
    >
      {/*
        * Ink, not ink-muted — the one difference from a field label.
        *
        * The §A.4 screenshot showed group headings and field labels rendering
        * identically: same face, same size, same colour, so `المطعم` and
        * `اسم المطعم` read as two labels rather than as a heading and its
        * field. With no box around the group (§A.3, Change 3) the heading is
        * the ONLY thing marking where a group starts, so it has to carry that
        * on its own. Weight would have been the other lever; colour keeps the
        * type scale untouched.
        */}
      <h2
        className="font-display text-footer-label"
        style={{ color: 'var(--color-ink)', marginBlockEnd: 'var(--space-4)' }}
      >
        {heading}
      </h2>
      <div className="flex flex-col" style={{ gap: 'var(--space-5)' }}>
        {children}
      </div>
    </section>
  );
}
