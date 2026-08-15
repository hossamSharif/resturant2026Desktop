# Data Model — POS Core Operations

**Feature**: `002-pos-core-operations`
**Phase**: 1
**Governing**: Constitution v1.1.0, Principles II, III, IV, V, VI, VII, VIII, XII, XV

---

## The one structural decision: build the whole schema in migration 001

Every table below is created by a single migration,
`src-tauri/migrations/001_initial.sql`, during User Story 1. Later stories fill
tables that already exist; they do not add them.

This is deliberate and it is the exception to the story-by-story rule the plan
otherwise follows. Two reasons:

1. **Principles II through V describe shapes that cannot be retrofitted.**
   `order_items` carrying snapshots, `payments` being many-to-one, voids being a
   separate table — each of these is a decision about the shape of a row that
   already exists by the time you would want to change it.
2. **There is no production data.** The cost that normally justifies incremental
   schema — migrating live rows — is zero here. Adding `voids` in Story 5 buys
   nothing and risks Story 1 quietly making an assumption Story 5 has to undo.

Migration mechanics (FR-001, FR-002, FR-003, Principle XV):

- Files are `NNN_name.sql`, embedded with `include_str!`, applied in ascending
  numeric order inside one transaction each.
- A Rust runner records each applied version in `schema_migrations` and applies
  only files whose version is absent.
- **An applied migration is never edited.** A correction is a new file. This is
  what SC-002 asserts.

---

## Conventions

- **Money** is `INTEGER NOT NULL`, in minor units. Per FR-093a one minor unit is
  **one whole Sudanese Pound**, so a stored `250` is 250 SDG. Never a REAL,
  never a decimal string (Principle II).
  > See the plan's *Deviation 1*: feature 001 shipped `money.ts` treating the
  > minor unit as a piastre (`MINOR_UNITS_PER_POUND = 100`). That is corrected in
  > Story 1 **before** any price is persisted, or the database stores piastres
  > while every requirement reasons in pounds.
- **Timestamps** are `TEXT NOT NULL` holding **local** ISO-8601
  (`YYYY-MM-DDTHH:MM:SS`). See §5 below for why not UTC.
- **Dates** are `TEXT NOT NULL` holding `YYYY-MM-DD`.
- **Booleans** are `INTEGER NOT NULL` constrained to `(0, 1)`.
- **Active flags** are `is_active INTEGER NOT NULL DEFAULT 1`. Removal is
  deactivation; nothing is ever hard deleted (FR-025, SC-006).
- **`PRAGMA foreign_keys = ON`** is set on every connection. Rust owns the
  connection, so this is set once at open and cannot be forgotten by a caller.

---

## The six decisions the requirements force

These are not preferences. Each one is a requirement that has only one
structurally honest expression, and each is easy to get wrong in a way that only
shows up in a reconciliation months later.

### 1. Orders carry `business_date` as well as `shift_id`

FR-059 resets numbering on calendar date. FR-041 binds an order to a shift. The
*Midnight crossing during a shift* edge case has one shift spanning two dates.

These are **two different groupings** and both must be stored:

- Order-number assignment and report grouping key on `business_date`.
- Shift totals and reconciliation key on `shift_id`.

Deriving one from the other is wrong in both directions: a shift is not a day,
and a day is not a shift.

### 2. Order numbers are not `AUTOINCREMENT`

FR-058 forbids a failed commit consuming a number. Any sequence that advances
outside the transaction — `AUTOINCREMENT`, a counter row updated first, SQLite's
`sqlite_sequence` — violates that by construction, because a rollback does not
give the number back.

Assign inside the commit transaction:

```sql
SELECT COALESCE(MAX(order_number), 0) + 1 FROM orders WHERE business_date = ?;
```

backed by `UNIQUE(business_date, order_number)`. Under Principle I the whole
transaction lives inside one Rust command on one connection on a single-terminal
deployment, so this cannot race in practice — and the unique constraint means
that if it somehow did, the result is a hard error rather than a silent
duplicate. That is SC-014 and SC-018.

### 3. Order status is derived, not stored

FR-065 forbids updating any order record to change financial meaning. Writing
`status = 'voided'` onto the order row **is exactly that**, however natural it
looks.

Voids go in their own table referencing the order. A view excludes them:

```sql
CREATE VIEW v_active_orders AS
SELECT o.* FROM orders o
WHERE NOT EXISTS (SELECT 1 FROM voids v WHERE v.order_id = o.id);
```

**Every total and every report reads `v_active_orders`, never `orders`.** This
turns FR-066, SC-017, and SC-024 from a filter each query has to remember into a
structural property. A new report written a year from now is correct by default.

The consequence for the interface: an order's status is computed
(`voided` if a `voids` row exists, else `settled`), not selected from a column.
FR-063's history list joins `voids` to display it.

### 4. One open shift is a database constraint

FR-039 says at most one shift is open. Enforce it with a partial unique index,
not an application check:

```sql
CREATE UNIQUE INDEX one_open_shift
  ON shifts((closed_at IS NULL))
  WHERE closed_at IS NULL;
```

An application check has a window between reading and writing. The index does
not, and it holds even against a bug in a command that forgot to check.

> **⚠️ Corrected 2026-08-15 during implementation. The indexed expression is
> load-bearing and the obvious version of this statement enforces nothing.**
>
> This document originally specified:
>
> ```sql
> CREATE UNIQUE INDEX one_open_shift ON shifts(closed_at) WHERE closed_at IS NULL;
> ```
>
> **SQLite treats NULLs as distinct in a unique index.** Every row in that
> partial index holds `NULL` in the indexed column, no two NULLs ever collide,
> and a second open shift is admitted silently. The index existed, looked
> right, and did nothing — which is worse than no index, because decision 4's
> entire argument is that the database is enforcing this rather than a command.
>
> Indexing `closed_at IS NULL` gives every row in the partial set the same
> value, `1`, so the second insert collides as intended.
>
> Found by the `cargo test` in `db/migrations.rs` asserting the refusal
> directly, rather than by reading the SQL — where it had already survived
> being written, reviewed, and documented.
>
> **On Principle XV** (an applied migration is never edited): `001_initial.sql`
> was edited in place rather than corrected by a `002`. It had never been
> applied to any persistent database — no `pnpm tauri dev` run had occurred and
> every test builds a fresh in-memory database — so there was no recorded
> version anywhere that this could disagree with. The rule protects against two
> machines running the same version with different schemas; with zero
> installations, that risk did not exist. **Once this feature ships to the
> client's machine, a correction of this kind must be a `002`.**

### 5. Timestamps are local ISO-8601 text, not UTC

FR-084's hourly breakdown groups by **local** hour. The application runs on one
machine, in one zone, with no DST. Storing UTC would buy nothing and would
introduce a conversion at every report boundary — which is a conversion that can
be forgotten in exactly one query and produce figures that are subtly wrong.

`business_date` is stored **explicitly** rather than derived from a timestamp.
Deriving it would reintroduce the timezone question the decision above exists to
avoid, and it would make the midnight-crossing case depend on string slicing.

### 6. No `DELETE` statement exists in application SQL

FR-025 and SC-006 require zero deletions. This is asserted by a check script,
not by review:

`scripts/check-no-delete.mjs` fails the build on `DELETE FROM` anywhere under
`src-tauri/`, and is wired into `pnpm build` beside `check:tokens`.

**One documented exception**: backup retention (FR-010) removes *files*, not
rows. The script scans `.sql` and `.rs` for SQL text; a `std::fs::remove_file`
call is not SQL and does not trip it. The exception is recorded here so that a
future reader does not "fix" the script into catching it.

---

## Tables

### `schema_migrations` — FR-001, FR-003

| Column | Type | Notes |
|---|---|---|
| `version` | INTEGER PK | The `NNN` from the filename |
| `name` | TEXT NOT NULL | Filename, for diagnosis |
| `applied_at` | TEXT NOT NULL | Local ISO-8601 |

### `settings` — FR-007, FR-008

Key-value, one row per setting. A new capability adds a key, never a table.

| Column | Type | Notes |
|---|---|---|
| `key` | TEXT PK | |
| `value` | TEXT | Nullable — an unset setting is a NULL value, not a missing row |

Keys seeded by migration 001 with defaults where a sensible one exists:
`restaurant_name`, `logo_filename`, `discount_threshold_minor`,
`paper_dot_width` (576 for 80 mm, 384 for 58 mm), `printer_connection`
(`network` | `usb`), `printer_address` (host:port or queue name),
`backup_path`, `backup_nightly_time`, `first_run_complete`.

`first_run_complete` is what FR-006 keys on. It is set **in the same
transaction** that inserts the first administrator, so an interrupted wizard
cannot leave a configured restaurant with zero administrators.

### `categories` — FR-016, FR-017

| Column | Type | Notes |
|---|---|---|
| `id` | TEXT PK | Slug matching feature 001's `CategoryId` where it carries over |
| `name` | TEXT NOT NULL | Arabic |
| `display_order` | INTEGER NOT NULL | Explicit; drives the till's category band |
| `is_active` | INTEGER NOT NULL DEFAULT 1 | |

`INDEX categories_order ON categories(display_order)`.

The category ramp in `theme.css` is keyed by category **name**, never index
(feature 001's `contracts/tokens.md`). A category created by an administrator
outside the eight seeded ids needs a ramp entry or a documented default —
flagged for the Story 2 design pass, not decided here.

### `items` — FR-018, FR-019, FR-020, FR-022, FR-026

| Column | Type | Notes |
|---|---|---|
| `id` | TEXT PK | |
| `name` | TEXT NOT NULL | Arabic |
| `price_minor` | INTEGER NOT NULL | `CHECK (price_minor >= 0)` |
| `category_id` | TEXT NOT NULL | FK → `categories(id)` |
| `image_filename` | TEXT | Nullable. **Filename only** (Principle XII) |
| `is_available` | INTEGER NOT NULL DEFAULT 1 | FR-022 — dimmed, not tappable |
| `is_active` | INTEGER NOT NULL DEFAULT 1 | FR-025 — deactivation, never delete |

`INDEX items_category ON items(category_id)`.

No size, variant, or modifier columns and no child table (FR-026, confirmed
2026-08-15). A small and a large are two rows.

Images are WebP files ≤ 400×400 in the app data directory. Zero image bytes in
the database (SC-005). The same rule governs the settings logo.

### `bank_accounts` — FR-023, FR-024

| Column | Type | Notes |
|---|---|---|
| `id` | TEXT PK | |
| `display_name` | TEXT NOT NULL | |
| `account_identifier` | TEXT NOT NULL | |
| `is_active` | INTEGER NOT NULL DEFAULT 1 | |

Only active accounts are selectable at payment time. A deactivated account still
resolves on historical payments and in reports covering periods when it was
active — which is exactly why the account is a row and the payment holds an FK,
not a copied string.

### `users` — FR-027 … FR-031, FR-036

| Column | Type | Notes |
|---|---|---|
| `id` | TEXT PK | |
| `name` | TEXT NOT NULL | Shown as a tile on the sign-in screen |
| `role` | TEXT NOT NULL | `CHECK (role IN ('admin','cashier'))` |
| `pin_hash` | TEXT NOT NULL | Argon2id PHC string. Never plaintext (SC-008) |
| `failed_attempts` | INTEGER NOT NULL DEFAULT 0 | |
| `locked_until` | TEXT | Nullable local ISO-8601 |
| `is_active` | INTEGER NOT NULL DEFAULT 1 | |

No uniqueness on the PIN, by FR-030a. Identity is chosen before the PIN is
entered, so a collision is harmless and refusing one would be a defect.

FR-036 (the last active administrator cannot be deactivated or demoted) is
enforced in the `save_user` command, not in SQL — expressing "at least one row
matching a predicate" as a constraint in SQLite means a trigger, and a trigger
that raises on the last admin is harder to give a good error message than a
guard in the command that already knows the caller's intent.

### `shifts` — FR-038, FR-039, FR-043, FR-044

| Column | Type | Notes |
|---|---|---|
| `id` | TEXT PK | |
| `opening_float_minor` | INTEGER NOT NULL | |
| `opened_by_user_id` | TEXT NOT NULL | FK → `users(id)` |
| `opened_at` | TEXT NOT NULL | |
| `counted_cash_minor` | INTEGER | NULL until close |
| `closed_by_user_id` | TEXT | FK → `users(id)`, NULL until close |
| `closed_at` | TEXT | NULL while open |

`CREATE UNIQUE INDEX one_open_shift ON shifts(closed_at) WHERE closed_at IS NULL;`
(decision 4).

**Expected cash and variance are derived, never stored** — Principle VI defines
them as a formula, and storing a derived figure invites it to disagree with its
inputs. Computed by the `shift_report` command:

```
expected = opening_float + cash_sales − cash_refunds − payouts
variance = counted − expected
```

`cash_refunds` is structurally zero in v1 (refunds are not an interface
capability; a void is the only way an order stops counting), but the term is
carried because the constitution defines it and SC-011 states it.

`cash_sales` sums `payments.amount_minor` where `method = 'cash'` **for orders
in `v_active_orders`**. Bank payments never enter it (FR-046, SC-012).

### `payouts` — FR-042

| Column | Type | Notes |
|---|---|---|
| `id` | TEXT PK | |
| `shift_id` | TEXT NOT NULL | FK → `shifts(id)` |
| `amount_minor` | INTEGER NOT NULL | `CHECK (amount_minor > 0)` |
| `reason` | TEXT NOT NULL | |
| `user_id` | TEXT NOT NULL | FK → `users(id)` — FR-037 |
| `created_at` | TEXT NOT NULL | |

`INDEX payouts_shift ON payouts(shift_id)`.

### `orders` — FR-041, FR-050 … FR-053, FR-058, FR-059

| Column | Type | Notes |
|---|---|---|
| `id` | TEXT PK | |
| `order_number` | INTEGER NOT NULL | Assigned in-transaction (decision 2) |
| `business_date` | TEXT NOT NULL | `YYYY-MM-DD` (decision 1) |
| `shift_id` | TEXT NOT NULL | FK → `shifts(id)` — FR-041 |
| `subtotal_minor` | INTEGER NOT NULL | Sum of line totals |
| `discount_type` | TEXT | `CHECK (discount_type IN ('percent','amount'))`, NULL if none |
| `discount_value` | INTEGER | As entered: percent points, or minor units |
| `discount_amount_minor` | INTEGER NOT NULL DEFAULT 0 | **Resolved**, half-up rounded |
| `discount_authorized_by_user_id` | TEXT | FK → `users(id)`. Set when over threshold — FR-052 |
| `total_minor` | INTEGER NOT NULL | `CHECK (total_minor >= 0)` — FR-053 |
| `user_id` | TEXT NOT NULL | FK → `users(id)` — FR-037 |
| `created_at` | TEXT NOT NULL | |

```sql
UNIQUE (business_date, order_number)
```
plus `INDEX orders_shift ON orders(shift_id)` and
`INDEX orders_business_date ON orders(business_date)`.

**No `status` column** (decision 3).

`subtotal_minor`, `discount_amount_minor`, and `total_minor` are all stored even
though the first and last are derivable, because FR-087 requires gross,
discounts, and net as three distinct reported lines and a report must not
re-derive a figure the receipt already printed. Consistency is guaranteed by
their being written once, together, inside the commit transaction — they are a
snapshot of an arithmetic result, in the same spirit as Principle IV.

Percent discounts round **half-up to the nearest whole pound** (FR-050 under
FR-093a) and the rounded result is what `discount_amount_minor` holds.

### `order_items` — FR-060, FR-061, FR-062, Principle IV

| Column | Type | Notes |
|---|---|---|
| `id` | TEXT PK | |
| `order_id` | TEXT NOT NULL | FK → `orders(id)` |
| `item_id` | TEXT NOT NULL | FK → `items(id)` — reference, for the product report |
| `name_at_sale` | TEXT NOT NULL | **Snapshot** |
| `unit_price_at_sale_minor` | INTEGER NOT NULL | **Snapshot** |
| `category_name_at_sale` | TEXT NOT NULL | **Snapshot** |
| `qty` | INTEGER NOT NULL | `CHECK (qty > 0)` |
| `line_total_minor` | INTEGER NOT NULL | |

`INDEX order_items_order ON order_items(order_id)`.

**Joining to `items` for a name or a price in any financial context is a
defect** (Principle IV). Receipts, order history, reprints, and all three
reports read the snapshot columns. That is what makes SC-015 and SC-022 true,
and it is also what lets `print_jobs` store a reference rather than a bitmap.

`item_id` survives only so the product report can group by item across renames.
The quantity figures it produces are not money.

### `payments` — FR-054, FR-055, FR-056, Principle V

| Column | Type | Notes |
|---|---|---|
| `id` | TEXT PK | |
| `order_id` | TEXT NOT NULL | FK → `orders(id)`. **Many-to-one** |
| `method` | TEXT NOT NULL | `CHECK (method IN ('cash','bank'))` |
| `amount_minor` | INTEGER NOT NULL | |
| `bank_account_id` | TEXT | FK → `bank_accounts(id)` |
| `reference_no` | TEXT | |
| `received_minor` | INTEGER | Cash only. Informational — see below |
| `verified_at` | TEXT | **Unused in v1**, present so verification needs no migration |
| `created_at` | TEXT NOT NULL | |

```sql
CHECK (method = 'cash' OR (bank_account_id IS NOT NULL AND reference_no IS NOT NULL))
```

That check is FR-054 expressed where it cannot be bypassed. The interface
records exactly one payment per order, but the table permits several from day
one — Principle V is explicit that this must not wait for split payments to be
wanted.

`received_minor` is what the cashier keyed; change due is
`received_minor − orders.total_minor`, computed for display. **The drawer figure
is `amount_minor`, derived from the order total, not from what was received** —
per the spec's assumption that change due is informational. Storing change would
be storing a third number that can disagree with the other two.

`verified_at` stays NULL. No interface path sets it (FR-056).

### `voids` — FR-064, FR-065, FR-066, Principle III

| Column | Type | Notes |
|---|---|---|
| `id` | TEXT PK | |
| `order_id` | TEXT NOT NULL **UNIQUE** | FK → `orders(id)` |
| `reason` | TEXT NOT NULL | |
| `voided_by_user_id` | TEXT NOT NULL | FK → `users(id)`. Always an admin |
| `voided_at` | TEXT NOT NULL | |

`UNIQUE(order_id)` is FR-066's "MUST NOT be voidable a second time", enforced by
the schema rather than by a check the void command has to remember. The
*Void of an already voided order* edge case is then a constraint violation the
command turns into a plain refusal, and the original void stands untouched.

The void is purely additive. No row in `orders`, `order_items`, or `payments` is
updated or deleted (Principle III, SC-017).

### `print_jobs` — FR-075, FR-077, FR-078

| Column | Type | Notes |
|---|---|---|
| `id` | TEXT PK | |
| `kind` | TEXT NOT NULL | `CHECK (kind IN ('receipt','kitchen','shift_report'))` |
| `order_id` | TEXT | FK → `orders(id)`. NULL for a shift report |
| `shift_id` | TEXT | FK → `shifts(id)`. NULL for receipt and kitchen ticket |
| `state` | TEXT NOT NULL | `CHECK (state IN ('queued','sent','failed','discarded'))` |
| `attempts` | INTEGER NOT NULL DEFAULT 0 | |
| `last_error` | TEXT | Nullable |
| `created_at` | TEXT NOT NULL | |

`INDEX print_jobs_state ON print_jobs(state)`.

**The queue is a table, not memory**, because FR-077 requires queued jobs to
survive a prolonged outage — which includes an application restart.

**A row stores a reference, not a bitmap.** It names its kind and its source; it
does not carry the rendered image. Because FR-060 snapshots name, price, and
category on every line, re-rendering an old order reproduces the identical
document — which is precisely what SC-022 demands. Storing bitmaps would put
image blobs in the database against Principle XII, and would double-store data
already present.

`state` is a mutable column, and that is not a Principle III violation: a print
job is not a sales record and carries no financial meaning. FR-076 is the
binding rule — a printer failure changes `print_jobs`, and nothing else.

---

## Views

```sql
CREATE VIEW v_active_orders AS
SELECT o.* FROM orders o
WHERE NOT EXISTS (SELECT 1 FROM voids v WHERE v.order_id = o.id);
```

The one rule that makes decision 3 pay off: **`shift_report`,
`daily_sales_report`, `product_report`, and every drawer figure read
`v_active_orders`.** Only two things read `orders` directly — the void command,
which must see an order in order to void it, and order history (FR-063), which
must show voided orders *marked as voided* rather than hide them.

A second view is deliberately **not** created for report aggregates. Report SQL
lives in the report commands where it can be read alongside the figures it
produces, and SC-023 pins it against hand-calculated numbers.

---

## Entity relationships

```
settings                                    (standalone key-value)

categories 1──* items
                  │
                  * (item_id, reference only — never joined for money)
                  │
users 1──* shifts 1──* payouts
        │           │
        │           1──* orders 1──* order_items
        │                   │    1──* payments *──1 bank_accounts
        │                   │    0..1 voids
        │                   └── business_date  (independent of shift_id)
        └──* (user_id on every financial row — FR-037)

print_jobs *──0..1 orders
           *──0..1 shifts
```

---

## Mapping to the spec's Key Entities

| Spec entity | Table |
|---|---|
| Setting | `settings` |
| Category | `categories` |
| Item | `items` |
| Bank Account | `bank_accounts` |
| User | `users` |
| Shift | `shifts` (expected cash and variance derived, not stored) |
| Payout | `payouts` |
| Order | `orders` (status derived from `voids`, not stored) |
| Order Line | `order_items` |
| Payment | `payments` |
| Void | `voids` |
| Print Job | `print_jobs` |
| Backup | **No table.** A file named `pos-YYYY-MM-DD.db` at the configured path. The filesystem is the record, so there is nothing to keep in sync |

---

## Frontend runtime shapes

Feature 001's `src/fixtures/types.ts` shapes survive and are widened, not
replaced — the fixtures stay as layer 1's seed data (FR-015).

- `CategoryId` becomes a plain `string`, since categories are now
  administrator-created rather than a fixed union of eight. The category ramp
  lookup in `src/lib/categoryStyle.ts` needs a fallback for an unmapped id.
- `Item` gains `isAvailable` and `isActive`.
- `OrderLine` in `src/lib/orderReducer.ts` already copies `name` and
  `unitPriceMinor` at add time, so it maps onto `order_items` directly. It gains
  `categoryNameAtSale` to complete Principle IV's triple.
- All DTOs crossing IPC are defined in `src/lib/ipc.ts` against
  `contracts/commands.md`, and nowhere else.

Money stays `number` in minor units throughout, with `formatSDG` the only
formatter and `<Amount>` the only renderer (Principle II) — after the Story 1
correction described at the top of this document.
