-- 002_licence.sql — the commercial gate (feature 004).
--
-- Twenty free completed orders, then an activation code that grants a term.
-- See specs/004-trial-licensing/data-model.md for why this is two new tables
-- rather than keys in `settings`: `get_settings` hands every row to the webview
-- and `set_setting` writes by key, and neither shape is acceptable for state
-- the interface must never write.
--
-- Forward-only (Principle XV). 001_initial.sql is not edited.
--
-- `install_id` and `last_seen_date` cannot be produced by SQL, so the single
-- row is inserted by `migrations::seed_licence` inside this same transaction.
-- The row is therefore never observed incomplete, and `install_id` is fixed at
-- migration time rather than generated on first read — a lazily generated one
-- could differ from the identity the registry anchor was signed with.

CREATE TABLE licence (
  id                INTEGER PRIMARY KEY CHECK (id = 1),
  install_id        TEXT    NOT NULL,
  term              INTEGER NOT NULL DEFAULT 0 CHECK (term >= 0),
  trial_orders_used INTEGER NOT NULL DEFAULT 0 CHECK (trial_orders_used >= 0),
  activated_at      TEXT,
  expires_on        TEXT,
  term_years        INTEGER,
  last_seen_date    TEXT    NOT NULL,
  failed_attempts   INTEGER NOT NULL DEFAULT 0 CHECK (failed_attempts >= 0),
  locked_until      TEXT,
  warned_at         TEXT
);

-- Insert-only, like `payments`. The vendor's answer to "when did this shop last
-- renew, and who authorised it" has to survive everything, including a dispute.
--
-- `admin_user_id` is what makes Principle VII's "every mutation records the
-- acting user" true for the one mutation in this feature that changes what the
-- shop is entitled to.
CREATE TABLE licence_activations (
  id            TEXT    PRIMARY KEY,
  activated_at  TEXT    NOT NULL,
  term          INTEGER NOT NULL,
  term_years    INTEGER NOT NULL,
  expires_on    TEXT    NOT NULL,
  admin_user_id TEXT    NOT NULL REFERENCES users(id)
);

CREATE INDEX licence_activations_at ON licence_activations(activated_at);
