# Data Model — Free Trial and Offline Activation

**Feature**: `004-trial-licensing`
**Phase**: 1
**Governing**: Constitution v1.2.0, Principles I, III, VII, XV

## The one structural decision: two new tables, not new `settings` keys

`settings` is physically a key/value store and its own header says "a new
capability adds a key, never a table"
(`src-tauri/src/domain/settings.rs:1-8`). This feature is the exception, for two
concrete reasons.

`get_settings` returns **every row** to the webview (`settings.rs:114-117`). A
licence counter stored there is a licence counter the interface can read and
display — harmless — but also one that appears in every settings fetch and in
every screenshot of the settings screen. More importantly, `set_setting` is a
write-by-key command whose only guard is the `WRITABLE` allow-list
(`settings.rs:39-48`). Licence state must be writable by exactly two code paths
in Rust and by nothing else, which is a different shape from an allow-list.

Second, `licence_activations` is an append-only history. `settings` has no shape
for a history and no `DELETE` path by design; forcing a history into it would
mean encoding rows into a JSON string, which is exactly the kind of structure
Principle III exists to prevent.

## Conventions

Unchanged from feature 002. Timestamps are local ISO-8601 `TEXT`, dates are
`YYYY-MM-DD` `TEXT`, booleans are `INTEGER CHECK (x IN (0,1))`, and
`PRAGMA foreign_keys = ON`. There is no money in this feature.

## The three decisions the requirements force

**1. The licence is a single row, enforced by the schema.** A machine has one
commercial state. `id INTEGER PRIMARY KEY CHECK (id = 1)` makes a second row
impossible rather than merely unexpected, so no read has to decide which row is
authoritative and no `ORDER BY` is load-bearing.

**2. `term` is a counter, not a date range.** FR-026 requires that an activation
code cannot be replayed to extend a licence twice, and FR-034 requires a renewal
to present a different request code. Both fall out of a monotonically increasing
integer folded into the request derivation. A date range would satisfy neither
without a separate nonce.

**3. `last_seen_date` is stored, not derived.** FR-039 requires that a system
clock reading earlier than the latest date observed is disregarded. That is only
possible if the latest date observed is written down. It advances on every
launch and every commit and never moves backwards.

## Tables

### `licence` — FR-001, FR-002, FR-017, FR-024, FR-028, FR-039, Principle I

| Column | Type | Notes |
|---|---|---|
| `id` | INTEGER PK | `CHECK (id = 1)` — exactly one row |
| `install_id` | TEXT NOT NULL | UUID v4, generated once at migration time |
| `term` | INTEGER NOT NULL | Starts at 0, increments on each accepted activation |
| `trial_orders_used` | INTEGER NOT NULL | `CHECK (trial_orders_used >= 0)`, capped in Rust at the limit |
| `activated_at` | TEXT | Local ISO-8601, NULL while on trial |
| `expires_on` | TEXT | `YYYY-MM-DD`, NULL while on trial |
| `term_years` | INTEGER | The term the accepted code carried, NULL while on trial |
| `last_seen_date` | TEXT NOT NULL | `YYYY-MM-DD` high-water mark |
| `failed_attempts` | INTEGER NOT NULL | Reset to 0 on any accepted code |
| `locked_until` | TEXT | Local ISO-8601, NULL when not locked |
| `warned_at` | TEXT | Local ISO-8601 of the one-time notice; NULL until shown |

```sql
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
```

`install_id` and `last_seen_date` cannot be produced by SQL. The migration
inserts the row with sentinel values and the migration runner immediately seeds
both in Rust, inside the same transaction, so the row is never observed
incomplete. This is the one place a migration is completed by code rather than
by its own DDL, and it is why the seeding lives in `migrations.rs` rather than in
a lazy accessor: a lazily-seeded `install_id` would be generated on first read,
which on a restored backup could differ from the one the anchor was signed with.

`trial_orders_used` is not clamped by a `CHECK` against the limit of twenty,
because the limit is a policy value the vendor may revisit and a `CHECK` would
make an existing database refuse a future build. Rust holds the limit.

`warned_at` exists so FR-008's notice appears once and not once per launch. It
is cleared on activation so a renewal's trial — if the vendor ever grants one —
warns again.

**No row is ever deleted from this table.** The `check:no-delete` build gate
covers it for free.

### `licence_activations` — FR-029, Principle III, Principle VII

| Column | Type | Notes |
|---|---|---|
| `id` | TEXT PK | UUID v4 |
| `activated_at` | TEXT NOT NULL | Local ISO-8601 |
| `term` | INTEGER NOT NULL | The term number this activation created |
| `term_years` | INTEGER NOT NULL | The length the code carried |
| `expires_on` | TEXT NOT NULL | `YYYY-MM-DD` |
| `admin_user_id` | TEXT NOT NULL | FK → `users(id)` — who authorized it |

```sql
CREATE TABLE licence_activations (
  id            TEXT    PRIMARY KEY,
  activated_at  TEXT    NOT NULL,
  term          INTEGER NOT NULL,
  term_years    INTEGER NOT NULL,
  expires_on    TEXT    NOT NULL,
  admin_user_id TEXT    NOT NULL REFERENCES users(id)
);

CREATE INDEX licence_activations_at ON licence_activations(activated_at);
```

**Insert-only.** Nothing updates or deletes a row here, for the same reason
nothing updates a payment: it is the record of a commercial event, and the
vendor's answer to "when did this shop last renew, and who authorized it" has to
survive everything including a dispute. `admin_user_id` is what makes
Principle VII's "every mutation records the acting user" true for the one
mutation in this feature that changes what the shop is entitled to.

It carries no `install_id`. A row here is only meaningful in the database it
lives in, and duplicating the install identity into every row would invite a
reader to treat this table as portable, which it is not.

## The anchor — FR-037, FR-038

Not a table. A single value under `HKCU\Software\com.resturant2026.till`,
carrying `install_id`, `term`, `trial_orders_used`, `expires_on`, and
`sig = HMAC-SHA256(KEY, install_id || term || trial_orders_used || expires_on)`.

It is a **partial copy**, not a second source of truth. It holds the four fields
that decide whether the machine may sell and nothing else — no activation
history, no failed-attempt count, no warning flag. Those are recoverable or
unimportant; entitlement is neither.

**Merge rule**, applied on every read of licence state:

| Condition | Effective state |
|---|---|
| Anchor absent or signature invalid | Database alone |
| Anchor `install_id` differs from the database's | Database alone (a restored backup from another machine) |
| Anchor `term` > database `term` | Anchor |
| Terms equal, anchor `trial_orders_used` greater | Database, with the anchor's higher count |
| Otherwise | Database |

The rule is one-directional on purpose: the anchor can only ever make a machine
*less* entitled to a free order and *more* entitled to a term it has paid for. It
can never grant free orders back, which is the direction an attacker would want.

An invalid signature is **disregarded silently** (FR-038). It is never surfaced
as an error and never locks the application — see research.md R4.

## Entity relationships

```
licence (exactly one row)
   │
   └── licence_activations (0..n)   one per accepted code, insert-only
                │
                └── users(id)       the authorizing administrator

anchor (registry, outside the database)
   └── partial signed copy of licence; merged on read, synced after commit
```

No table in this feature has a relationship to `orders`, `order_items`,
`payments`, or `shifts`. The counter is a count, not a set of references — which
is what keeps Principle III's append-only sales records entirely out of this
feature's reach, and what makes FR-004 (a void does not return a free order)
true by construction rather than by a rule someone must remember.

## Mapping to the spec's Key Entities

| Spec entity | Where it lives |
|---|---|
| Licence | `licence`, the single row |
| Activation record | `licence_activations`, one row per accepted code |
| Anchor | `HKCU\Software\com.resturant2026.till`, signed |
| Request code | Derived on demand from `install_id` + `MachineGuid` + `term`; never stored |
| Activation code | Never stored, never displayed, never transmitted |

The last two rows are the point of the design. Neither code exists at rest
anywhere on the machine.

## Frontend runtime shape

One DTO crosses IPC. It carries no identity, no key material, and no counter the
interface could write back.

```ts
interface LicenceState {
  status: 'trial' | 'active' | 'expiring' | 'expired';
  trialOrdersUsed: number;
  trialOrdersLimit: number;
  ordersRemaining: number;
  requestCode: string;            // "4821-9077-3164"
  expiresOn: string | null;       // YYYY-MM-DD
  daysRemaining: number | null;
  lockedSeconds: number | null;
  shouldWarn: boolean;
}
```

`status` is computed in Rust rather than derived in the interface from the
counter and the date. Two places computing entitlement is two places that can
disagree, and the one that matters is the one guarding the commit.
