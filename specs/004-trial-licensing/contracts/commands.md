# Command Contract — Free Trial and Offline Activation

**Feature**: `004-trial-licensing`
**Supplements**: `specs/002-pos-core-operations/contracts/commands.md`, whose
rules bind every command here and are not restated.

Two commands are added. No existing signature changes (FR-044, SC-015).

## Additional rules for this feature

- **Neither command may accept or return key material, an install identity, or a
  machine identity.** The request code is the only derived value that crosses
  IPC, and it is a one-way digest.
- **The frontend never computes entitlement.** `status` arrives decided. An
  interface that recomputed "is the trial spent" from a count and a limit would
  be a second authority disagreeing with the one that guards the commit.
- **Neither command opens a network connection**, and no argument or return
  value is ever transmitted anywhere by the application (FR-036).

## Error kinds

One kind is added to the enum in `src-tauri/src/error.rs` and to `PosErrorKind`
at `src/lib/ipc.ts:145-154`. The existing nine are unchanged.

| Kind | Meaning | Raised by |
|---|---|---|
| `LicenceRequired` | The machine may not sell: the trial is spent or the term has expired | `commit_order` |

It exists so the till can open the licence surface instead of showing the generic
refusal block (FR-011). Matching on Arabic message text to tell a licence block
from an unpaid-order `Conflict` would break the first time the copy is edited.

`activate_licence` raises no new kind. It uses `Validation` for a code that does
not verify, `LockedOut` for the five-attempt lock — reusing the shape
`sign_in` already returns, `seconds_remaining` included — and `Unauthorized` when
the authorizing user is not an active administrator.

## Commands

### Story 1-4 — licensing

| Command | Signature | Requirements |
|---|---|---|
| `get_licence_state` | `() -> LicenceState` | FR-006, FR-007, FR-008, FR-009, FR-014, FR-016, FR-017, FR-030, FR-032, FR-037, FR-039 |
| `activate_licence` | `(code: String, admin_user_id: String, user_id: String) -> LicenceState` | FR-020, FR-021, FR-022, FR-023, FR-024, FR-025, FR-026, FR-027, FR-028, FR-029, FR-034, FR-035 |

### `get_licence_state`

Read-only and idempotent. It is called on startup, after every commit, and after
an activation.

It has three side effects that are not reads, all of them
self-healing rather than state the caller asked for: it advances
`last_seen_date` to today when today is later (FR-039), it clears an expired
`locked_until`, and it re-syncs the anchor when the database is ahead of it.
None of the three can fail in a way that prevents a state from being returned.

Returns `LicenceState` as defined in [data-model.md](../data-model.md).

`status` resolves in this order, first match winning:

| `status` | Condition |
|---|---|
| `expired` | Activated and `effective_today >= expires_on` |
| `expiring` | Activated and 30 or fewer days remain |
| `active` | Activated |
| `trial` | Not activated — whether or not the free orders are spent |

A spent trial is `trial` with `ordersRemaining: 0`, not a fourth status. The
interface needs "may I sell" and "what do I show", and both are answerable from
`status` and `ordersRemaining` together; a `blocked` status would encode the
first into the second and make `trial` mean two different things.

`requestCode` is always present, including while the trial is running, because
FR-008's notice shows it three orders before the block.

`lockedSeconds` is null unless a lock is in force.

### `activate_licence`

Takes the code as the operator typed it. Grouping separators and whitespace are
stripped before verification, so `4821-9077-3164` and `482190773164` are the same
code — an operator reading digits off a phone should not be defeated by a dash.

Order of checks, each refusing before the next is reached:

1. `locked_until` in force → `LockedOut` with `seconds_remaining`
2. `admin_user_id` is not an active administrator → `Unauthorized`
3. The code is not twelve digits after stripping → `Validation`
4. The code matches no supported term → `Validation`, `failed_attempts`
   incremented, and the lock applied on the fifth
5. Otherwise: accepted

On acceptance, in one transaction: `term` increments, `activated_at` is set,
`expires_on` is set to `effective_today` plus the matched term, `term_years` is
recorded, `failed_attempts` resets to zero, `locked_until` and `warned_at` clear,
and a `licence_activations` row is inserted. The anchor is synced after the
transaction commits.

`user_id` is the acting user and `admin_user_id` is the authorizer. They are
separate arguments, and are frequently different people — a cashier operating the
till and an administrator who walked over to authorize. This follows
`void_order(order_id, reason, authorized_by_user_id, user_id)` exactly.

The authorizer is re-verified in Rust with `is_active_admin`
(`src-tauri/src/domain/orders.rs:440`) even though the frontend already called
`authorize_admin`. The frontend's call is the courtesy; this is the control.

**A correct activation code is never returned, logged, or displayed**, and no
value derived from the key is ever returned to the interface (FR-022).

## Changes to `commit_order`

The signature does not change. Two behaviours are added inside `commit_in`
(`src-tauri/src/domain/orders.rs:227-438`):

- **Before any write**, after the shift-open check: if the machine may not sell,
  refuse with `LicenceRequired` (FR-010). Placing it after the shift check keeps
  the existing order of refusals — a closed shift is still reported as a closed
  shift, not as a licence problem.
- **After the `payments` insert and before `transaction.commit()`**: if not
  activated, increment `trial_orders_used` (FR-002). Inside the transaction means
  a rolled-back sale consumes nothing (FR-003).

The anchor is synced after `commit()` returns, best-effort. **A failed anchor
write is logged and ignored and must never fail a sale** — the merge rule makes a
database that is ahead of its anchor a normal, self-correcting state.

## What is deliberately absent

- No command resets, decrements, or sets the counter. FR-005 is satisfied by the
  absence of a route, not by a permission check on one.
- No command returns the install identity, the machine identity, or the key.
- No command deactivates or transfers a licence. Out of Scope in the spec.
- `set_setting` gains no licence key. Licence state is not in `settings`, and
  [data-model.md](../data-model.md) argues why.
