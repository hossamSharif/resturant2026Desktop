-- ===========================================================================
-- 001_initial — the complete schema (data-model.md)
--
-- THIS FILE IS APPLIED. IT IS NEVER EDITED AGAIN. (FR-002, Principle XV)
--
-- A correction is a new file, `002_*.sql`. Editing this one after it has been
-- applied anywhere means two machines running the same recorded version with
-- different schemas, and nothing in the system can detect that. SC-002 is the
-- assertion that this rule holds.
--
-- Every table the feature needs is created here rather than story by story.
-- That is the one deliberate exception to the incremental rule, for two
-- reasons recorded in data-model.md: Principles II–V describe row shapes that
-- cannot be retrofitted, and there is no production data, so the cost that
-- normally justifies incremental schema is zero.
--
-- Conventions, applied without exception below:
--   money      INTEGER minor units. One minor unit is ONE WHOLE POUND
--              (FR-093a). Never REAL, never a decimal string.
--   timestamps TEXT, LOCAL ISO-8601 'YYYY-MM-DDTHH:MM:SS' (decision 5).
--   dates      TEXT 'YYYY-MM-DD'.
--   booleans   INTEGER constrained to (0, 1).
--   removal    is_active = 0. There is no DELETE anywhere (FR-025, SC-006),
--              and scripts/check-no-delete.mjs fails the build on one.
-- ===========================================================================


-- ---------------------------------------------------------------------------
-- schema_migrations — FR-001, FR-003
--
-- `IF NOT EXISTS` because of a genuine chicken-and-egg: the runner has to read
-- this table to decide whether to apply this file. It creates the table with
-- the identical statement before reading, so both paths are idempotent and
-- this file still describes the whole schema rather than all-but-one-table.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS schema_migrations (
  version    INTEGER PRIMARY KEY,
  name       TEXT NOT NULL,
  applied_at TEXT NOT NULL
);


-- ---------------------------------------------------------------------------
-- settings — FR-007, FR-008
--
-- Key-value. A new capability adds a key, never a table. `value` is nullable:
-- an unset setting is a NULL value, not a missing row, so `get_settings`
-- returns a complete map and no screen has to distinguish "never configured"
-- from "does not exist".
-- ---------------------------------------------------------------------------
CREATE TABLE settings (
  key   TEXT PRIMARY KEY,
  value TEXT
);

-- Seeded with a default wherever a sensible one exists.
INSERT INTO settings (key, value) VALUES
  -- Set by the first-run wizard (FR-004). NULL until then.
  ('restaurant_name',          NULL),
  -- Filename only, never bytes (Principle XII).
  ('logo_filename',            NULL),
  -- FR-051: a discount at or below this needs no administrator PIN.
  -- Seeded at 0 deliberately — the conservative direction for a control. Every
  -- discount is authorized until an administrator decides otherwise, rather
  -- than an invented threshold quietly permitting unauthorized ones on day one.
  ('discount_threshold_minor', '0'),
  -- 576 dots = 80 mm, 384 = 58 mm (FR-068). 80 mm is the common thermal roll.
  ('paper_dot_width',          '576'),
  -- 'network' | 'usb' (FR-070). Read at send time, so a change needs no restart.
  ('printer_connection',       'network'),
  -- host:port for network, installed queue name for usb.
  ('printer_address',          NULL),
  -- NULL falls back to a `backups` directory beside the database. The operator
  -- points this at removable media from the settings screen.
  ('backup_path',              NULL),
  -- One of the three FR-009a trigger points. The other two are launch and
  -- shift close, which is what covers a machine powered off at this hour.
  ('backup_nightly_time',      '23:30'),
  -- FR-006 keys on this. Written in the SAME transaction that inserts the
  -- first administrator, so an interrupted wizard cannot leave a configured
  -- restaurant with nobody able to administer it.
  ('first_run_complete',       '0');


-- ---------------------------------------------------------------------------
-- categories — FR-016, FR-017
--
-- No colour column. The ramp is keyed by category id in src/styles/theme.css
-- and resolved through src/lib/categoryStyle.ts; a colour here would be a
-- second source of truth and a direct FR-094 violation.
-- ---------------------------------------------------------------------------
CREATE TABLE categories (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  display_order INTEGER NOT NULL,
  is_active     INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1))
);

CREATE INDEX categories_order ON categories(display_order);


-- ---------------------------------------------------------------------------
-- items — FR-018, FR-019, FR-020, FR-022, FR-026
--
-- No size, variant, or modifier column and no child table (FR-026, confirmed
-- 2026-08-15). A small and a large are two rows.
--
-- `is_available` and `is_active` are two different things and both are needed:
--   is_available = 0  sold out today. Dimmed and untappable on the till (FR-022).
--   is_active    = 0  removed from the menu. Off the till entirely (FR-025).
-- ---------------------------------------------------------------------------
CREATE TABLE items (
  id             TEXT PRIMARY KEY,
  name           TEXT NOT NULL,
  price_minor    INTEGER NOT NULL CHECK (price_minor >= 0),
  category_id    TEXT NOT NULL REFERENCES categories(id),
  -- Filename of a WebP <= 400x400 in the data directory. NEVER image bytes
  -- (Principle XII, SC-005). NULL is a first-class designed state — roughly a
  -- third of the menu, rendered as the category-coloured plate (FR-021).
  image_filename TEXT,
  is_available   INTEGER NOT NULL DEFAULT 1 CHECK (is_available IN (0, 1)),
  is_active      INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1))
);

CREATE INDEX items_category ON items(category_id);


-- ---------------------------------------------------------------------------
-- bank_accounts — FR-023, FR-024
--
-- A deactivated account stops being selectable at payment time but still
-- resolves on historical payments and in reports covering periods when it was
-- active. That is exactly why the account is a row and `payments` holds an FK
-- rather than a copied string.
-- ---------------------------------------------------------------------------
CREATE TABLE bank_accounts (
  id                 TEXT PRIMARY KEY,
  display_name       TEXT NOT NULL,
  account_identifier TEXT NOT NULL,
  is_active          INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1))
);


-- ---------------------------------------------------------------------------
-- users — FR-027 … FR-031, FR-036
--
-- No uniqueness on the PIN, by FR-030a. Identity is chosen before the PIN is
-- entered, so a collision is harmless and refusing one would be a defect.
--
-- FR-036 (the last active administrator can be neither deactivated nor
-- demoted) is enforced in `save_user` and `set_user_active`, not here.
-- Expressing "at least one row matching a predicate" in SQLite means a
-- trigger, and a trigger cannot produce the error message naming WHY that
-- FR-098 requires.
-- ---------------------------------------------------------------------------
CREATE TABLE users (
  id              TEXT PRIMARY KEY,
  name            TEXT NOT NULL,
  role            TEXT NOT NULL CHECK (role IN ('admin', 'cashier')),
  -- Argon2id PHC string, parameters inline (research.md §1). Never plaintext,
  -- never a bare digest (SC-008).
  pin_hash        TEXT NOT NULL,
  -- The lockout is the real control, not the KDF (research.md §1). Persisted
  -- HERE rather than in memory so restarting the application does not clear
  -- it, and per user so one cashier's fat-fingered PIN cannot lock the till
  -- for everyone (FR-031).
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  locked_until    TEXT,
  is_active       INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1))
);

CREATE INDEX users_active ON users(is_active);


-- ---------------------------------------------------------------------------
-- shifts — FR-038, FR-039, FR-043, FR-044
--
-- Expected cash and variance are NOT columns. Principle VI defines them as a
-- formula over `v_active_orders`, and a stored copy is a figure that can
-- disagree with its inputs. `shift_report` computes them every time.
-- ---------------------------------------------------------------------------
CREATE TABLE shifts (
  id                  TEXT PRIMARY KEY,
  opening_float_minor INTEGER NOT NULL CHECK (opening_float_minor >= 0),
  opened_by_user_id   TEXT NOT NULL REFERENCES users(id),
  opened_at           TEXT NOT NULL,
  counted_cash_minor  INTEGER,
  closed_by_user_id   TEXT REFERENCES users(id),
  closed_at           TEXT
);

-- FR-039 as a DATABASE CONSTRAINT, not an application check (decision 4).
-- An application check has a window between reading and writing; this does
-- not, and it holds even against a command that forgot to look.
--
-- ⚠️ THE INDEXED EXPRESSION IS LOAD-BEARING. The obvious formulation —
--
--     CREATE UNIQUE INDEX one_open_shift ON shifts(closed_at)
--       WHERE closed_at IS NULL;
--
-- — reads correctly and enforces NOTHING. SQLite treats NULLs as DISTINCT in a
-- unique index, so every row in that partial index holds NULL, no two of them
-- ever collide, and a second open shift is admitted silently.
--
-- Indexing `closed_at IS NULL` instead gives every row in the partial index the
-- same value, 1, so the second insert collides. Caught by the `cargo test` in
-- db/migrations.rs, which is the only reason it was not shipped.
CREATE UNIQUE INDEX one_open_shift
  ON shifts((closed_at IS NULL))
  WHERE closed_at IS NULL;


-- ---------------------------------------------------------------------------
-- payouts — FR-042
-- ---------------------------------------------------------------------------
CREATE TABLE payouts (
  id           TEXT PRIMARY KEY,
  shift_id     TEXT NOT NULL REFERENCES shifts(id),
  amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
  reason       TEXT NOT NULL,
  -- FR-037: every financial row names its acting user.
  user_id      TEXT NOT NULL REFERENCES users(id),
  created_at   TEXT NOT NULL
);

CREATE INDEX payouts_shift ON payouts(shift_id);


-- ---------------------------------------------------------------------------
-- orders — FR-041, FR-050 … FR-053, FR-058, FR-059
--
-- ** NO status COLUMN ** (decision 3). FR-065 forbids updating an order record
-- to change its financial meaning, and writing status = 'voided' onto the row
-- is exactly that, however natural it looks. Voids are their own table and
-- `v_active_orders` excludes them.
--
-- `order_number` is NOT AUTOINCREMENT (decision 2). Any sequence that advances
-- outside the transaction violates FR-058 by construction, because a rollback
-- does not give the number back. It is assigned inside the commit transaction
-- with SELECT COALESCE(MAX(order_number), 0) + 1 … WHERE business_date = ?,
-- and UNIQUE(business_date, order_number) below turns a race that cannot
-- happen on one connection into a hard error rather than a silent duplicate.
--
-- `business_date` is stored EXPLICITLY, not derived from `created_at`.
-- Deriving it would reintroduce the timezone question decision 5 exists to
-- avoid, and would make the midnight-crossing case depend on string slicing.
-- A shift is not a day and a day is not a shift; both groupings are stored.
-- ---------------------------------------------------------------------------
CREATE TABLE orders (
  id                             TEXT PRIMARY KEY,
  order_number                   INTEGER NOT NULL,
  business_date                  TEXT NOT NULL,
  shift_id                       TEXT NOT NULL REFERENCES shifts(id),
  subtotal_minor                 INTEGER NOT NULL CHECK (subtotal_minor >= 0),
  discount_type                  TEXT CHECK (discount_type IN ('percent', 'amount')),
  -- As entered: percent points, or minor units. Kept alongside the resolved
  -- amount so a receipt can say "10%" rather than only the pounds it came to.
  discount_value                 INTEGER,
  -- RESOLVED and half-up rounded to the whole pound (FR-050 under FR-093a).
  discount_amount_minor          INTEGER NOT NULL DEFAULT 0
                                   CHECK (discount_amount_minor >= 0),
  -- FR-052: who authorized an over-threshold discount. NULL when none was needed.
  discount_authorized_by_user_id TEXT REFERENCES users(id),
  -- FR-053. A discount is never applied past zero.
  total_minor                    INTEGER NOT NULL CHECK (total_minor >= 0),
  user_id                        TEXT NOT NULL REFERENCES users(id),
  created_at                     TEXT NOT NULL,

  -- FR-059: numbering resets on calendar date and is unique within it.
  UNIQUE (business_date, order_number),

  -- A discount amount implies a type and vice versa. Half a discount recorded
  -- is a receipt that cannot be reproduced.
  CHECK ((discount_type IS NULL) = (discount_value IS NULL))
);

CREATE INDEX orders_shift         ON orders(shift_id);
CREATE INDEX orders_business_date ON orders(business_date);


-- ---------------------------------------------------------------------------
-- order_items — FR-060, FR-061, FR-062, Principle IV
--
-- The three snapshot columns are the whole point of this table's shape.
-- JOINING TO `items` FOR A NAME OR A PRICE IN ANY FINANCIAL CONTEXT IS A
-- DEFECT. Receipts, order history, reprints, and all three reports read the
-- snapshots. That is what makes SC-015 true (changing a menu price changes
-- zero figures on a committed order) and what lets `print_jobs` store a
-- reference rather than a bitmap (SC-022).
--
-- `item_id` survives ONLY so the product report can group by item across
-- renames. The quantities it produces are not money.
-- ---------------------------------------------------------------------------
CREATE TABLE order_items (
  id                       TEXT PRIMARY KEY,
  order_id                 TEXT NOT NULL REFERENCES orders(id),
  item_id                  TEXT NOT NULL REFERENCES items(id),
  name_at_sale             TEXT NOT NULL,
  unit_price_at_sale_minor INTEGER NOT NULL CHECK (unit_price_at_sale_minor >= 0),
  category_name_at_sale    TEXT NOT NULL,
  qty                      INTEGER NOT NULL CHECK (qty > 0),
  line_total_minor         INTEGER NOT NULL CHECK (line_total_minor >= 0)
);

CREATE INDEX order_items_order ON order_items(order_id);
CREATE INDEX order_items_item  ON order_items(item_id);


-- ---------------------------------------------------------------------------
-- payments — FR-054, FR-055, FR-056, Principle V
--
-- MANY-TO-ONE to orders, with no uniqueness on order_id. The interface records
-- exactly one payment per order, but the table permits several from day one —
-- Principle V is explicit that this must not wait for split payments to be
-- wanted, because retrofitting it means rewriting every report.
--
-- `received_minor` is what the cashier keyed. Change due is
-- received_minor − orders.total_minor, computed for display and NEVER stored:
-- storing it would be a third number that can disagree with the other two.
-- The drawer figure is `amount_minor`, derived from the order total.
-- ---------------------------------------------------------------------------
CREATE TABLE payments (
  id              TEXT PRIMARY KEY,
  order_id        TEXT NOT NULL REFERENCES orders(id),
  method          TEXT NOT NULL CHECK (method IN ('cash', 'bank')),
  amount_minor    INTEGER NOT NULL CHECK (amount_minor >= 0),
  bank_account_id TEXT REFERENCES bank_accounts(id),
  reference_no    TEXT,
  received_minor  INTEGER,
  -- FR-056: present so a verification workflow needs no migration, and
  -- UNUSED in v1. No interface path sets it (Principle XVI).
  verified_at     TEXT,
  created_at      TEXT NOT NULL,

  -- FR-054 expressed where it cannot be bypassed: a bank payment names both
  -- an account and a reference, or it does not exist.
  CHECK (method = 'cash'
         OR (bank_account_id IS NOT NULL AND reference_no IS NOT NULL)),

  -- A cash payment has no bank account or reference to carry.
  CHECK (method = 'bank'
         OR (bank_account_id IS NULL AND reference_no IS NULL))
);

CREATE INDEX payments_order   ON payments(order_id);
CREATE INDEX payments_account ON payments(bank_account_id);


-- ---------------------------------------------------------------------------
-- voids — FR-064, FR-065, FR-066, Principle III
--
-- Purely additive. No row in `orders`, `order_items`, or `payments` is ever
-- updated or deleted (SC-017).
--
-- UNIQUE(order_id) IS FR-066 — "MUST NOT be voidable a second time" — enforced
-- by the schema rather than by a check the void command has to remember. The
-- "void of an already voided order" edge case is then a constraint violation
-- the command turns into a plain refusal, with the original void untouched.
-- ---------------------------------------------------------------------------
CREATE TABLE voids (
  id                 TEXT PRIMARY KEY,
  order_id           TEXT NOT NULL UNIQUE REFERENCES orders(id),
  reason             TEXT NOT NULL,
  -- Always an administrator, obtained from `authorize_admin`. A cashier
  -- cannot self-authorize (FR-064).
  voided_by_user_id  TEXT NOT NULL REFERENCES users(id),
  voided_at          TEXT NOT NULL
);


-- ---------------------------------------------------------------------------
-- print_jobs — FR-075, FR-077, FR-078
--
-- THE QUEUE IS A TABLE, NOT MEMORY, because FR-077 requires queued jobs to
-- survive a prolonged outage — which includes an application restart.
--
-- A ROW STORES A REFERENCE, NOT A BITMAP. Because `order_items` snapshots
-- name, price, and category on every line, re-rendering an old order
-- reproduces the identical document, which is precisely what SC-022 demands.
-- Storing bitmaps would put image blobs in the database against Principle XII
-- and double-store data already present.
--
-- `state` is a mutable column and that is NOT a Principle III violation: a
-- print job is not a sales record and carries no financial meaning. FR-076 is
-- the binding rule — a printer failure changes `print_jobs`, and nothing else.
-- ---------------------------------------------------------------------------
CREATE TABLE print_jobs (
  id         TEXT PRIMARY KEY,
  kind       TEXT NOT NULL CHECK (kind IN ('receipt', 'kitchen', 'shift_report')),
  order_id   TEXT REFERENCES orders(id),
  shift_id   TEXT REFERENCES shifts(id),
  state      TEXT NOT NULL CHECK (state IN ('queued', 'sent', 'failed', 'discarded')),
  attempts   INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  last_error TEXT,
  created_at TEXT NOT NULL,

  -- A receipt and a kitchen ticket name an order; a shift report names a
  -- shift. A job naming neither cannot be re-rendered and is unprintable.
  CHECK ((kind = 'shift_report' AND shift_id IS NOT NULL AND order_id IS NULL)
      OR (kind IN ('receipt', 'kitchen') AND order_id IS NOT NULL AND shift_id IS NULL))
);

CREATE INDEX print_jobs_state ON print_jobs(state);


-- ---------------------------------------------------------------------------
-- v_active_orders — decision 3, FR-086, SC-017, SC-024
--
-- The one rule that makes deriving void status pay off:
--
--   EVERY TOTAL AND EVERY REPORT READS v_active_orders, NEVER orders.
--
-- This turns FR-066, SC-017, and SC-024 from a filter each query has to
-- remember into a structural property. A report written a year from now is
-- correct by default.
--
-- Exactly two things read `orders` directly, and both are documented:
--   - `void_order`, which must see an order in order to void it;
--   - `list_shift_orders` (FR-063), which must show voided orders MARKED AS
--     VOIDED rather than hide them.
-- ---------------------------------------------------------------------------
CREATE VIEW v_active_orders AS
SELECT o.*
FROM orders o
WHERE NOT EXISTS (SELECT 1 FROM voids v WHERE v.order_id = o.id);
