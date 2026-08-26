# Story 6 comparison — reports

**Feature**: `003-visual-redesign` | **Story**: US6 (P6) | **Register**: admin (XI-b)
**Written**: 2026-08-19
**Reference**: `design/reference/manage.png`
**Requirement**: FR-034, FR-034a (frozen list), FR-016, FR-031, FR-031b, Constitution XI-b.

## What was captured

`tests/e2e/story-6-capture.spec.ts`, at both viewport projects, over ten screens
taken **from the registry** (FR-033): `daily-sales-report`,
`daily-sales-report-zero`, `product-report`, `product-report-zero`,
`shift-picker`, `shift-report`, `shift-report-all-voided`, `day-picker`,
`order-history`, `reprint`.

Two of those were **found by a coverage check rather than by reading the task**,
and both were holes rather than additions:

`product-report-zero` is **new to the registry** and was added by this story.
Daily sales already had a zero entry and the shift report had its all-voided one;
the product report's was the gap. A zero state that no registry entry reaches is
a zero state that viewport fit, touch targets, text labels, Western digits, focus
and RTL never check — which is exactly the hole CLAUDE.md's registry rule exists
to close, and it was open.

`reprint` was **registered but captured by no story at all** — the only screen in
the registry with no FR-034 comparison behind it. It fell between two stories: it
reads as feature 002's printing work rather than as a report, so neither Story 4
nor Story 5 claimed it and this story had no reason to look for it. It is
captured here on the merits too, being a read-only view of a stored order
reachable from `order-history` and nowhere else (FR-079) — the same kind of
surface as the reports beside it.

**The check that found both was a set difference between the registry and the
union of the five capture sets**, not a reading of the screens. Neither hole was
visible from any individual story, which is the argument for running that
difference rather than trusting five separately-correct lists.

## The figures did not move, and that is the load-bearing claim

`tests/e2e/baseline-equality.spec.ts` (T083) asserts **exact string equality**
between every `[data-figure]` these reports render today and
`baseline/report-figures.json`, captured on the pre-redesign build and committed
before the first token landed. Three periods × three reports, seventeen figures
on the richest one. All pass.

This is the only assertion in the feature that can tell a correct redesign from a
broken one, because everything else changed on purpose. It also fixes the shape
of the zero states: the `empty` and `all-voided` baselines record eight and
seventeen figures that must still be on screen, so a zero state that replaced the
working column with an illustration would fail it. **`toEqual` on the whole
record, not key-by-key**, so a figure that disappeared fails as loudly as one that
changed.

### The one tolerance, stated plainly

The `empty` period is reached by pressing `أمس`, and the range control writes the
day into the sentence — `لم تُسجَّل مبيعات في أمس، الاثنين 17 أغسطس`. The
baseline holds the capture day's yesterday, so that one string differs on every
day after the capture for a reason with nothing to do with the redesign.

The day **name** is normalised out of both sides by the same rule, using
`describeDay` itself rather than a second copy of the weekday and month lists.
Everything else — amounts, counts, the marker, the separators, the rest of every
sentence, and the presence of every key — is compared verbatim. A rewritten
zero-state sentence still fails.

`describeDay` moved from `DateRangeSelect.tsx` to `src/lib/day.ts` to make that
possible from Node, re-exported from its old path so no call site changed. It is
a pure string function; `src/lib` is where it belonged.

**The baseline was not re-captured.** It cannot be: `baseline-capture.spec.ts`
skips unless `CAPTURE_BASELINE=1`, and re-capturing to make an equality assertion
pass converts it into a tautology.

## Adopted from the reference

- **The report is a card.** `--color-surface-raised`, `--radius-card`,
  `--shadow-soft`, and `--color-hairline` at `--size-hairline` — the shadow and
  hairline as one device, never apart (contract §1.4). The ground stays
  `--color-surface`.
- **The working is a dense table.** Rows separated by a hairline on the
  block-start edge, at `var(--register-control-pad)` rhythm. A reader comparing
  eleven figures down a column tracks them across a rule; space alone at this row
  height leaves the eye without a guide.
- **Group headings as caption bands** — a rule across the measure, the heading
  under it, and the first row's own rule closing it off.
- **The picker row** takes the same rounded-card-with-hairline treatment
  `EntryList` took at T074, keeping the teal inline-start edge as the live mark.
- **The order-history row** likewise, and its `ملغي` mark moves from
  `--color-ink-muted` to `--color-alert`.

## What T078 deliberately reverses

Feature 002's Pass C banned every rule, border, divider, and hairline in this
file (§0), marking groups with a heading and space alone. That ban belonged to
feature 001's **invented** direction — the enamelled counter: zero radius, no
shadows, no hairlines. `design-plan-003.md` §0 retires that direction outright on
Constitution XIII's rationale, and the reference's own language is rounded cards,
one soft shadow with a hairline, and a near-white ground.

So this file now draws what Pass C banned. The reversal is the point, and it is
recorded here rather than left to look like a regression. The four Pass C
findings that **survive** — one answer then the working, the column not widening,
no line summing cash and bank, and the single column surviving the one-bit
printed reduction — survive because they are about what a report is for, not
about what feature 001 thought things should look like.

## FR-005 held, mechanically

Gross, discounts, and net are three distinct lines on both reports that carry
them; cash and each bank account are separate lines with nothing summing them.
`us7-daily-and-product.spec.ts` and `us7-shift-report.spec.ts` assert both
directly and pass unchanged — including *cash and bank are never merged into one
figure* (SC-012, FR-088).

## The zero states (T081)

They are **additions, never replacements**, for the reason above: the working
stays and reads honest zeros, and every place that previously held a bare grey
sentence now holds a designed block — a title and the next useful action, the
same two-line shape `ItemGrid`'s empty state uses (SC-020).

**Two tones, and the second one came out of the capture.** The first build tinted
every zero block mint. The T084 capture came back with two mint slabs on the
empty daily sales report and two more on the empty product report, and the effect
was that the report's actual answer — the `0` at `--text-total` — was the
quietest thing on a screen shouting twice about being empty. Four panels saying
"nothing here" is a designed zero state repeated until it is wallpaper.

The tint is now spent once, on the one block answering *is this period empty*.
Group-level blocks are drawn on the raised plane with a hairline. Both captures
were retaken.

`us5-order-history-void.spec.ts`'s zero-state assertion was **updated to the new
value** (FR-032, SC-010) — not deleted, not skipped — and is stronger than it
was: it names the block by region and checks both lines where it previously
checked one string anywhere in the stack.

## Story 6 scenario 3 — voided rows

T080's phrasing, *"keeping voided rows excluded by filtering"*, reads naively as
an instruction to filter voided orders out of the order-history screen. **That
reading is wrong and was not followed.** It would break FR-063 — history shows
voided orders marked, never hidden — and fail `us5-order-history-void.spec.ts`,
which asserts a voided entry is present, carries `data-voided="true"`, and reads
`ملغي`. Feature 003 is a restyle (FR-027) and SC-018 holds feature 002's criteria.

The clause is about the **reports**, which is where US6 scenario 3 puts it: all
three read `v_active_orders`, so a voided order is excluded by the view before any
screen sees it. That is why `orderCount` is zero on an all-voided day, why the
same zero state serves both cases, and why no filtering happens in any report
screen. The exclusion stays a filter and never becomes a subtraction. The
reasoning is recorded in `OrderHistoryScreen.tsx` beside the code.

## Differences, itemised

### Classified against `exclusions.md`

| # | Difference | ID |
|---|---|---|
| 1 | Arabic throughout, aligned to the inline axis | **X-2d** |
| 2 | Every figure, count, time and order number runs LTR inside the sanctioned primitive | **X-2e** |
| 3 | Sidebar at the inline-start edge, report card inline-end of it | **X-2a**, **X-2c** |
| 4 | Report card at the inline-start edge of the content region rather than the reference's left | **X-2c** |
| 5 | No global "search menu, orders and more" — the header search is inert on report screens | **X-1i** |

### Differences NOT covered by any exclusion

`exclusions.md` was **not** amended (FR-034a). It is byte-identical to its Phase 1
commit.

| # | Difference | Why | Disposal |
|---|---|---|---|
| 6 | **The reference has no report screen at all.** `manage.png` is a catalogue manager; neither reference image shows a report, a figure column, or a tally. | There is nothing to compare these screens against directly. What is compared is the **language**: card, radius, hairline, shadow, tint, type scale and register density all come from the reference and are checked against it. | This is the largest structural gap in the story and it is stated rather than papered over. The reports adopt the reference's *vocabulary* and invent their *layout*, because Pass C's layout was decided by FR-082's one-bit printed form, which no reference can overrule. |
| 7 | The report column does not widen past twice the panel measure, where the reference's content fills its region | §C.1.2 rule 7, re-derived and still true: a label at one edge of a 1920 screen and its figure at the other is unreadable. The cap uses an existing token rather than adding one. | Recorded. `us7-shift-report.spec.ts` asserts it. |
| 8 | The hourly breakdown is a tally of numerals with an ink bar, not a chart | The brief bans dashboard vocabulary; an axis, gridline, scale label and legend are that vocabulary. The row carries its own number, so the bar is annotation rather than data. | Recorded. Unchanged from Pass C — the T078 restyle gave the tally the table's row rhythm and touched nothing else about it. |
| 9 | No date-range picker in the reference to compare `day-picker` against | The reference has no period concept. The picker is a list of days rather than a calendar grid (§C.3 Change 3). | Recorded. |
| 10 | Order-history action buttons reserve a 288px track (`--size-keypad-inline`), which reads wide beside a short row | Pre-existing from feature 002 — a reserved track so a label change does not shift the amount beside it. It is **not** a change this story made. | Recorded, not fixed. Narrowing it is a sizing decision on a token shared with the keypad, which is outside a restyle of the reports (FR-027) and would need its own extraction evidence (FR-008). |
| 11 | The tally bar is `--color-ink` rather than the teal accent | Teal is reserved for the selected payment method and the focus ring; a bar in the selection colour reads as a selected row. | Recorded. |
| 12 | `reprint` renders the receipt as a one-bit raster on a white slab, which matches nothing in the reference | It is a **preview of a printed document**, so it is the printer's rendering rather than the interface's — it is the identical canvas the print path packs from (SC-019), and styling it to the reference would make the preview stop predicting the paper. Only the slab around it takes the card language. | Recorded. This is the one surface in the feature where NOT adopting the reference is the requirement. |

## Unclassified differences

**Zero.** Every difference above is either classified against a frozen exclusion
ID or recorded with its reason and disposal.
