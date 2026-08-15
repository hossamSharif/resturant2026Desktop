 

---

## Constitution amendment required before planning

Constitution Principle I names `tauri-plugin-sql` as the data access
mechanism. **That is the wrong tool for this feature and the plan must
say so.**

FR-058 requires the order, its lines, its discount, and its payment to
commit in one atomic transaction, with FR-059 assigning the order number
inside that same transaction. Orchestrating a multi-statement
transaction from JavaScript across the IPC boundary means a crashed or
reloaded webview can leave a transaction open. FR-029 additionally
requires Argon2id hashing, which belongs in Rust regardless.

Plan for **`rusqlite` inside the Rust layer**, with the frontend calling
domain-level commands — `commit_order`, `open_shift`, `close_shift`,
`void_order`, `record_payout`, `authorize_admin` — never raw SQL. Every
transaction opens and closes inside a single Rust command. Raise this as
a constitution amendment to v1.1.0 rather than deviating silently.

## Schema: build it all in migration 001

Do not add tables story by story. Constitution Principles II through V
describe schema shapes that cannot be retrofitted, and there is no
production data to migrate. Design the complete schema once, in the
first migration, and let later stories fill tables that already exist.

Migrations are versioned `.sql` files applied in order by a Rust
runner recording applied versions in a `schema_migrations` table
(FR-001 through FR-003). Already-applied files are never edited.

### Six schema decisions the requirements force

**1. Orders carry `business_date` as well as `shift_id`.** FR-059 resets
numbering on calendar date; FR-041 binds an order to a shift; the
midnight-crossing edge case has one shift spanning two dates. These are
two different groupings and both must be stored. Report grouping and
number assignment key on `business_date`; shift totals key on
`shift_id`.

**2. Order numbers are not an autoincrement.** FR-058 forbids a failed
commit consuming a number, which rules out any sequence that advances
outside the transaction. Assign with
`SELECT COALESCE(MAX(order_number), 0) + 1 FROM orders WHERE business_date = ?`
inside the commit transaction, and back it with
`UNIQUE(business_date, order_number)` so a violation is a hard error
rather than a silent duplicate.

**3. Order status is derived, not stored.** FR-065 forbids updating any
order record to change financial meaning, and writing `status='voided'`
onto the order row is exactly that. Voids go in their own table
referencing the order. Expose a view — `v_active_orders` — that excludes
orders with a void row, and have every report and total read the view.
This makes FR-066, SC-017, and SC-024 structural rather than a filter
every query has to remember.

**4. One open shift is a database constraint.** FR-039 is enforced with
a partial unique index, not an application check:
`CREATE UNIQUE INDEX one_open_shift ON shifts(closed_at) WHERE closed_at IS NULL`.

**5. Timestamps are local ISO-8601 text, not UTC.** FR-084's hourly
breakdown groups by local hour, and this application runs on one machine
in one zone with no DST. Storing UTC buys nothing and introduces a
conversion bug in every report. Store local time, and store
`business_date` explicitly rather than deriving it from a timestamp.

**6. No `DELETE` statement exists in application SQL.** FR-025 and
SC-006 require zero deletions. Add a check script that fails the build
on `DELETE FROM` anywhere in `src-tauri`, with the single documented
exception of backup file retention (FR-010), which removes files, not
rows.

## Print job persistence

FR-077 requires queued jobs to survive a prolonged outage, which means
the queue is a table, not memory — it must survive an application
restart.

**Store the job as a reference, not a bitmap.** A row carries kind
(receipt, kitchen ticket, shift report), its source order or shift, and
its state. It does not carry the rendered image. Because FR-060 stores
name, price, and category snapshots on every line, re-rendering an old
order reproduces the identical document — which is precisely what SC-022
demands. Storing bitmaps would put image blobs in the database, against
Principle XII, and would double-store data already present.

## The IPC boundary for printing

FR-067 makes one renderer the source of both preview and print, and
FR-069 puts Arabic shaping in that renderer. So the canvas lives in the
webview, where the text engine is.

**Threshold and bit-pack in TypeScript; send bytes to Rust.** The
frontend renders to canvas at the configured dot width, applies the
one-bit threshold, packs rows into the ESC/POS raster bit order, and
passes a `Uint8Array` over IPC. Rust prepends the `GS v 0` header and
transmits, and nothing more.

This keeps the Rust layer transport-only and unit-testable against a
byte fixture, and keeps the pixel work in the language where the canvas
already is. The alternative — shipping a base64 PNG to Rust and decoding
it there — puts an image decoder in the native layer for no gain.

Preview displays the same canvas scaled, before thresholding is applied
for transmission. Same renderer, same instance, satisfying SC-019
structurally.

## Printer transports

FR-070 requires both, behind one path. A Rust trait with two
implementations:

- **Network** — a TCP socket to the configured address on port 9100.
- **USB** — Windows raw passthrough via `OpenPrinter` / `StartDocPrinter`
  / `WritePrinter` against the installed queue name. This is a Windows
  API path, so it needs a real printer to verify.

Only the transport differs. Document rendering, thresholding, packing,
and the drawer kick (FR-074) are identical above the trait.

Both must be selectable from settings and switchable without restart.

## Backup

FR-009a's day-boundary trigger has no scheduler. Implement as a check —
"does a backup exist for today?" — run at three points: application
launch, shift close, and a timer at the configured nightly time. First
one to find none takes it; the others find one and do nothing.

Use SQLite's online backup API for a consistent copy while running
(FR-009). Name files by calendar date so at most one exists per day
(FR-009b) and the retention sweep is a filename comparison (FR-010).

An unwritable destination surfaces a warning and returns cleanly
(FR-013). It must never throw into the launch path — a missing USB stick
cannot stop the restaurant trading.

## Two shared components carry disproportionate weight

**The administrator authorization prompt.** FR-051 (discount above
threshold) and FR-064 (void) both need it, and FR-030 fixes its shape:
name first, then PIN. One component, called from both flows, returning
the authorizing user id for recording under FR-052. Building this twice
is how the two flows drift apart.

**The numeric keypad.** FR-032, FR-096, and FR-093b apply it to PIN
entry, opening float, counted cash, payout amount, received amount, and
discount value. It already exists from feature 001's payment area.
Extract it, and give it a digits-only mode with no decimal key —
FR-093b and SC-012a mean no money input anywhere in the application ever
offers a decimal separator, because one minor unit is one whole pound.

## Design process: batch the passes

Principle XIII applies to every new screen, and this feature adds
roughly a dozen. Twelve separate two-pass design cycles is not a good
use of the process.

Group them into three passes, each producing a pattern that its screens
then instantiate:

1. **Administrative list-and-form** — categories, items, users, bank
   accounts, settings. One list pattern, one form pattern.
2. **Modal and interruption** — authorization prompt, shift open, shift
   close, payout, void reason, print retry banner.
3. **Report presentation** — the three reports, including the zero state
   FR-091 and SC-025 require.

Each pass follows the full process: plan, written genericness critique
against `design-brief.md`, revision with stated reasons, then build.
Screens inherit their pattern rather than being designed individually.

## Testing

Feature 001 was frontend-only. This feature has a native layer, and the
target machine runs Windows, so a second test layer is now available and
necessary.

**Layer 1 — Playwright against the dev server, `invoke` mocked.**
All interface behaviour: navigation, role visibility (SC-009, SC-009a),
RTL and Western digits (FR-095), touch operability (SC-028), no icon-only
controls (SC-029), zero-state rendering (SC-025), 1366×768 and 1920×1080
(SC-027), visible focus and reduced motion (FR-099).

**Layer 2 — Playwright driving the built application over WebView2's
CDP endpoint.** WebView2 is Chromium-based, so on Windows this works.
Reserve it for what a mock cannot prove: real SQLite persistence, the
migration path from an older schema (SC-002), first-run and its
interrupted-resume case, and a full sale committing to a real database.

**Rust tests** for: Argon2id hash and verify plus per-user lockout
(FR-031, SC-007), ESC/POS byte encoding against a fixture, the raster
header and drawer kick, backup and restore round-trip (SC-003),
migration ordering and idempotency, and the transaction rollback proving
SC-018 — an interrupted commit leaves no partial order and consumes no
order number.

**Vitest** for pure logic: the order reducer, discount resolution with
half-up rounding to whole pounds (FR-050), and expected-cash arithmetic
(FR-043).

Three success criteria need explicit tests that are easy to skip:

- **SC-011** — expected cash against hand-calculated figures across a
  shift with sales, payouts, and a void.
- **SC-014** — order numbers unique and resetting, across 100
  consecutive sales spanning a simulated midnight.
- **SC-023** — all three reports reconciled against hand-calculated
  figures for a fixture day containing cash sales, bank sales across two
  accounts, discounts, payouts, and a void.

Build a seeded fixture day once and use it for all three. It doubles as
the demonstration dataset for the client.

## Carried forward from feature 001

Token system, `formatSDG`, the `<Amount>` component, the RTL frame, the
ESLint rules banning arbitrary values and physical direction utilities,
and the hardcoded-value check script. Every screen added here is subject
to all of them (FR-094, SC-026).

`formatSDG` does not change. FR-093a fixes one minor unit as one whole
pound, so the existing formatter is already correct.

The fixture layer is retained as layer 1's mock, not deleted (FR-015).

## Implementation sequencing

Task groups must map one-to-one onto the seven user stories, in
priority order, each ending at a demonstrable application state. The
exception is migration 001, which creates the full schema during story 1.

## Deliverable shape

- `research.md` — Argon2id parameters, the Windows USB raw-print API
  path, the SQLite online backup API, and WebView2 CDP setup for layer 2.
- `data-model.md` — the full schema with every constraint, index, and
  view named above, plus the derived-status rationale.
- `contracts/` — the Rust command signatures forming the IPC surface.
- `design-plan-002.md` — the three batched design passes with their
  critiques and revisions.
- `quickstart.md` — running dev, both test layers, the check scripts,
  and the documented restore procedure FR-012 requires.