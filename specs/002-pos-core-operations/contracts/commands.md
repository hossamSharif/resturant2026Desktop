# Contract — the IPC Surface

**Feature**: `002-pos-core-operations`
**Phase**: 1
**Governing**: Constitution v1.1.0 Principle I

This document is the contract between the React frontend and the Rust native
layer. It is the **whole** surface: if a capability is not a command listed
here, the frontend cannot reach it.

---

## Rules that bind every command

1. **Domain-level only.** Commands are named for what the business does —
   `commit_order`, `open_shift`, `void_order` — not for what the database does.
   **No command takes an SQL string.** There is no `execute`, no `query`, no
   escape hatch. Adding one is a Principle I violation, not a shortcut.
2. **One transaction per command, opened and closed inside it.** The frontend
   never holds a transaction across an `invoke`. This is the whole reason for
   the v1.1.0 amendment: a reloaded webview cannot strand what it cannot hold.
3. **Money crosses as `i64` minor units** and is serialised as a JSON number.
   One minor unit is one whole pound (FR-093a). Formatting happens only in
   `<Amount>`.
4. **Errors are a typed enum**, serialised as `{ kind, message }`. `kind` is
   what the interface branches on; `message` is Arabic and displayable
   (FR-098 — errors state what went wrong and what to do). A command never
   returns a bare string error.
5. **Every mutating command takes the acting `user_id`** (FR-037, SC-010).
   Where authorization is required it takes the authorizer separately, so the
   two are never conflated.
6. **The frontend reaches all of this through exactly one module**,
   `src/lib/ipc.ts` — the only importer of `@tauri-apps/api`, held by an ESLint
   `no-restricted-imports` rule. Every type below is declared there and nowhere
   else.

### Error kinds

| `kind` | Meaning |
|---|---|
| `NotFound` | The referenced row does not exist |
| `Conflict` | A uniqueness or state rule was broken (second open shift, double void) |
| `Unauthorized` | PIN wrong, or the actor's role does not permit this |
| `LockedOut` | Per-user lockout in force; carries `seconds_remaining` |
| `Validation` | Input failed a rule (discount above total, PIN wrong length) |
| `IntegrityFailure` | Data is in a state that should be impossible (FR-045) |
| `PrinterUnreachable` | Transport failed; the sale is unaffected |
| `BackupUnavailable` | Destination missing or unwritable; non-fatal (FR-013) |
| `Internal` | Anything else. Logged, never with a PIN in it |

---

## Story 1 — Persistence, settings, backup

| Command | Signature | Requirements |
|---|---|---|
| `run_migrations` | `() -> MigrationReport { applied: Vec<u32>, current_version: u32 }` | FR-001, FR-002, FR-003, SC-002 |
| `get_first_run_state` | `() -> FirstRunState { complete: bool, restaurant_name: Option<String> }` | FR-004, FR-006 |
| `complete_first_run` | `(restaurant_name: String, admin_name: String, pin: String) -> User` | FR-004, FR-005, FR-006 |
| `get_settings` | `() -> HashMap<String, Option<String>>` | FR-007, FR-008 |
| `set_setting` | `(key: String, value: Option<String>, user_id: String) -> ()` | FR-008 |
| `run_backup` | `(force: bool) -> BackupOutcome` | FR-009, FR-009a, FR-009b, FR-011 |
| `list_backups` | `() -> Vec<BackupFile { date: String, path: String, bytes: u64 }>` | FR-011, FR-012 |
| `get_data_directory` | `() -> String` | FR-012 — **added during implementation, see below** |

> **`get_data_directory` is an addition to this contract, recorded rather than
> smuggled in.** Step 2 of the restore procedure (`quickstart.md`, FR-012) asks
> the operator to locate the application data directory, and the settings
> screen is where it says it will be shown — but no command returned it, so the
> capability was specified with no way to reach it. A procedure that opens with
> "locate a directory we never told you about" is not a procedure.
>
> The alternative considered and rejected was folding the path into
> `get_settings` under a synthetic key. That would have kept the command count
> at 37, at the cost of a value that is not a setting appearing in the settings
> map — a quieter change that a later reader would have had to reverse-engineer.
> The surface is now **38 commands**.

`run_migrations` is called once at startup, before anything else. It is
idempotent: a second call applies nothing and returns an empty `applied`.

`complete_first_run` writes the restaurant name, the first administrator, and
`first_run_complete = 1` **in one transaction**. That is what makes the
interrupted-first-run edge case safe — there is no interleaving that yields a
configured restaurant with no administrator (FR-006).

`run_backup` returns `BackupOutcome::Taken { path } | Skipped { reason } |
Unavailable { reason }`. **It never returns `Err` on an unwritable
destination** (FR-013): a missing USB stick surfaces a warning and the
application carries on. `force: false` is the day-boundary check — "is there one
for today?" — called at launch, at shift close, and on the nightly timer.
`force: true` is the administrator's manual button.

---

## Story 2 — Menu and money destinations

| Command | Signature | Requirements |
|---|---|---|
| `list_categories` | `(include_inactive: bool) -> Vec<Category>` | FR-016, FR-017 |
| `save_category` | `(category: CategoryInput, user_id: String) -> Category` | FR-016 |
| `reorder_categories` | `(ordered_ids: Vec<String>, user_id: String) -> ()` | FR-017 |
| `set_category_active` | `(id: String, active: bool, user_id: String) -> Category` | FR-025 |
| `list_items` | `(include_inactive: bool) -> Vec<Item>` | FR-014, FR-018 |
| `save_item` | `(item: ItemInput, user_id: String) -> Item` | FR-018, FR-019 |
| `set_item_active` | `(id: String, active: bool, user_id: String) -> Item` | FR-025 |
| `set_item_available` | `(id: String, available: bool, user_id: String) -> Item` | FR-022 |
| `store_image` | `(bytes: Vec<u8>, purpose: ImagePurpose) -> String` | FR-020, SC-005 |
| `list_bank_accounts` | `(include_inactive: bool) -> Vec<BankAccount>` | FR-023, FR-024 |
| `save_bank_account` | `(account: BankAccountInput, user_id: String) -> BankAccount` | FR-023 |
| `set_bank_account_active` | `(id: String, active: bool, user_id: String) -> BankAccount` | FR-024, FR-025 |

`save_*` commands are upserts: a `None` id inserts, a `Some(id)` updates. There
is no `delete_*` anywhere in this contract — FR-025 and SC-006 mean removal is
`set_*_active(false)`, and the absence of the verb from the surface is the
enforcement.

`store_image` resizes to at most 400×400, encodes WebP, writes to the app data
directory, and returns **the filename only** (Principle XII). It rejects
oversized and unsupported input rather than storing it raw (spec edge case).
`ImagePurpose` is `Item | Logo` — the logo goes through the same path and the
same rules, per the spec's assumption.

`list_items(include_inactive: false)` is what the till screen calls, replacing
the fixture import in `ItemGrid.tsx` and `CategoryRail.tsx` (FR-014). The
fixtures are **retained** as layer 1's mock (FR-015).

---

## Story 3 — People and access

| Command | Signature | Requirements |
|---|---|---|
| `list_active_users` | `() -> Vec<UserTile { id, name, role }>` | FR-030 |
| `list_users` | `(include_inactive: bool) -> Vec<User>` | FR-027 |
| `save_user` | `(user: UserInput, user_id: String) -> User` | FR-027, FR-028, FR-036 |
| `reset_pin` | `(target_user_id: String, new_pin: String, user_id: String) -> ()` | FR-027, FR-029 |
| `set_user_active` | `(id: String, active: bool, user_id: String) -> User` | FR-025, FR-036 |
| `sign_in` | `(user_id: String, pin: String) -> Session { user_id, name, role }` | FR-030, FR-031 |
| `authorize_admin` | `(admin_user_id: String, pin: String) -> AuthorizedBy { user_id }` | FR-051, FR-064 |

**`list_active_users` returns no hash and no lockout state.** It feeds the
sign-in tiles, and FR-030 fixes the order: pick your name, *then* enter your
PIN. A PIN is never used to search for or select a user (FR-030a).

`sign_in` returns `Unauthorized` on a wrong PIN and `LockedOut { seconds_remaining }`
once five consecutive failures have accrued (FR-031, SC-007). The counter and
the deadline are **persisted on `users`**, so restarting the application does
not clear a lockout, and the lockout is **per user** — another cashier signs in
immediately during the 60 seconds.

`authorize_admin` is the single primitive behind both FR-051 (over-threshold
discount) and FR-064 (void). It verifies that the named user is an active
administrator and that the PIN matches, and returns their id for recording. It
is subject to the same lockout as `sign_in`.

> **This command has exactly one frontend caller**: the shared administrator
> authorization prompt component. Two call sites for one primitive is how the
> discount flow and the void flow drift apart, and FR-030 fixes the prompt's
> shape (name first, then PIN) for both.

`save_user` and `set_user_active` both enforce FR-036: the last active
administrator can be neither deactivated nor demoted to cashier. The refusal is
`Validation` with an Arabic message naming why.

**Role enforcement is server-side.** `Unauthorized` is returned by every
administrative command when the acting user is a cashier. The interface also
hides those routes (FR-035, SC-009), but hiding is the courtesy and the command
check is the control — FR-035 says a restricted section must not be reachable
"by any alternative route", and the IPC surface is an alternative route.

---

## Story 4 — Shifts and the cash drawer

| Command | Signature | Requirements |
|---|---|---|
| `get_open_shift` | `() -> Option<Shift>` | FR-040 |
| `open_shift` | `(opening_float_minor: i64, user_id: String) -> Shift` | FR-038, FR-039 |
| `close_shift` | `(shift_id: String, counted_cash_minor: i64, user_id: String) -> ShiftClosure` | FR-044, FR-045 |
| `record_payout` | `(shift_id: String, amount_minor: i64, reason: String, user_id: String) -> Payout` | FR-042 |

`open_shift` returns `Conflict` if one is already open. The refusal comes from
the partial unique index, not from a prior `SELECT` — there is no window between
the check and the insert (data-model decision 4).

`close_shift` returns
`ShiftClosure { expected_minor, counted_minor, variance_minor, bank_by_account, void_count }`.
Expected cash is computed inside the command from `v_active_orders`
(`opening_float + cash_sales − cash_refunds − payouts`), never read from a
stored column — Principle VI defines it as a formula, and a stored copy is a
figure that can disagree with its inputs.

It returns `IntegrityFailure { order_numbers }` when any order on the shift has
no payment (FR-045). This is a corruption guard, not a workflow: FR-058 commits
every order together with its payment and FR-045a forbids held orders, so this
can only fire on a database that has been damaged. The message identifies the
offending orders.

`close_shift` also triggers `run_backup(force: false)` — the second of the three
FR-009a opportunities.

Bank payments are absent from every figure `close_shift` computes except
`bank_by_account`, which is reported alongside and never summed into the drawer
(FR-046, FR-047, SC-012).

---

## Story 5 — Selling

| Command | Signature | Requirements |
|---|---|---|
| `commit_order` | `(order: OrderCommit, user_id: String) -> CommittedOrder` | FR-058, FR-059, FR-060 |
| `list_shift_orders` | `(shift_id: String) -> Vec<OrderSummary>` | FR-063 |
| `get_order` | `(order_id: String) -> OrderDetail` | FR-061, FR-078 |
| `void_order` | `(order_id: String, reason: String, authorized_by_user_id: String, user_id: String) -> Void` | FR-064, FR-065, FR-066 |

### `commit_order` — the command the feature turns on

```
OrderCommit {
  shift_id: String,
  lines: Vec<OrderLineInput {
    item_id, name_at_sale, unit_price_at_sale_minor,
    category_name_at_sale, qty
  }>,
  discount: Option<DiscountInput {
    kind: 'percent' | 'amount',
    value: i64,
    authorized_by_user_id: Option<String>
  }>,
  payment: PaymentInput {
    method: 'cash' | 'bank',
    bank_account_id: Option<String>,
    reference_no: Option<String>,
    received_minor: Option<i64>
  }
}

CommittedOrder { order_id, order_number, business_date, total_minor }
```

**The entire sale is one call and one transaction** (FR-058). Inside it, in
order:

1. Verify the shift is open and is the one named.
2. Resolve the discount — percent rounds half-up to the nearest whole pound
   (FR-050) — and refuse if it would take the total below zero (FR-053).
3. Refuse if the resolved discount exceeds the threshold and
   `authorized_by_user_id` is absent (FR-051, SC-016). **The threshold is
   re-checked here**, not trusted from the frontend, or the authorization is
   advisory.
4. Refuse a cash payment whose `received_minor` is below the total (FR-057).
5. Assign the order number:
   `SELECT COALESCE(MAX(order_number), 0) + 1 FROM orders WHERE business_date = ?`
   (FR-059).
6. Insert the order, its lines with their snapshots, and its payment.
7. Commit.

Any failure rolls the whole thing back: **no partial order, and no order number
consumed** (SC-018). The number is not reserved anywhere outside the
transaction, which is why it cannot leak on failure.

The caller supplies the snapshot values rather than the command reading them
from `items`, so the receipt reflects exactly what was on screen when the
cashier tapped — the price cannot shift between building and settling.

**Printing is not part of this.** `commit_order` returns, and only then does the
frontend call `enqueue_print_job` (FR-075, Principle IX).

`list_shift_orders` returns `OrderSummary { order_number, total_minor, method,
is_voided }`, reading `orders` joined to `voids` — this is one of only two
readers of `orders` rather than `v_active_orders`, because FR-063 requires
voided orders to be *shown as voided*, not hidden.

`void_order` inserts into `voids` and touches nothing else (FR-065). A second
void hits `UNIQUE(order_id)` and returns `Conflict` — the original stands
(FR-066). It requires an `authorized_by_user_id` obtained from
`authorize_admin`; a cashier cannot self-authorize (FR-064, scenario 13).

---

## Story 6 — Printing

| Command | Signature | Requirements |
|---|---|---|
| `enqueue_print_job` | `(kind: JobKind, order_id: Option<String>, shift_id: Option<String>) -> PrintJob` | FR-075, FR-077 |
| `send_print_job` | `(job_id: String, raster: PrintRaster, kick_drawer: bool) -> PrintJob` | FR-068, FR-070, FR-074 |
| `list_print_jobs` | `(states: Vec<String>) -> Vec<PrintJob>` | FR-077 |
| `discard_print_job` | `(job_id: String) -> PrintJob` | FR-077 |
| `test_printer` | `() -> ()` | FR-070 |

### Where the pixels are made, and why

FR-067 makes one renderer the source of both preview and print, and FR-069 puts
Arabic shaping in that renderer. **So the canvas lives in the webview**, which is
where the text engine that shapes Arabic already is.

The division of labour:

**TypeScript** (`src/lib/receipt/`) renders the document to an offscreen canvas
at the configured dot width (576 for 80 mm, 384 for 58 mm — a setting, not a
constant), applies the one-bit threshold, and packs rows into the ESC/POS raster
bit order — MSB first, 8 horizontal pixels per byte, `ceil(width / 8)` bytes per
row, 1 = black.

**Rust** prepends the header and transmits. Nothing more:

```
GS v 0  m  xL xH  yL yH  [data]
0x1D 0x76 0x30  0x00  xL xH  yL yH
```
where `xL/xH` is bytes-per-row little-endian and `yL/yH` is the row count.

```
PrintRaster { bytes: Vec<u8>, width_dots: u32, height_dots: u32 }
```

`bytes` arrives as a `Uint8Array`. Rust validates that
`bytes.len() == ceil(width_dots / 8) * height_dots` and returns `Validation` if
not — a mismatch here prints garbage metres of paper, so it is checked.

This keeps the Rust layer **transport-only and unit-testable against a byte
fixture**, and keeps the pixel work in the language where the canvas already is.

> Rejected: shipping a base64 PNG to Rust and decoding it there. That puts an
> image decoder in the native layer for no gain, and the Arabic shaping would
> still have had to happen in the webview first.

**Preview displays the same canvas, scaled, before thresholding is applied for
transmission.** Same renderer, same instance. SC-019 is therefore structural
rather than something the two paths have to be kept agreeing on. Preview is
reachable from order history and is never a step in the payment flow (FR-078,
FR-079).

A receipt longer than the paper simply produces a taller canvas; the raster
carries its own height and thermal paper is continuous (FR-080).

### Transports

One trait, two implementations, selected from settings at send time so a change
takes effect without a restart (FR-070):

```rust
trait PrinterTransport {
    fn send(&self, bytes: &[u8]) -> Result<(), PrintError>;
}
```

- **Network** — `TcpStream` to the configured address on port 9100, with short
  connect and write timeouts. A till must not hang on an unplugged printer.
- **USB** — Windows spooler raw passthrough against the installed queue name
  (`OpenPrinterW` → `StartDocPrinterW` with `pDatatype = "RAW"` → `WritePrinter`
  → `EndDocPrinter` → `ClosePrinter`), per `research.md` §2.

Document rendering, thresholding, packing, the `GS v 0` header, and the drawer
kick are **identical above the trait**. Only the transport differs.

`kick_drawer: true` appends `ESC p m t1 t2` (`0x1B 0x70 0x00 0x19 0xFA`) after
the raster. Set for a cash payment only (FR-074).

### Failure

`send_print_job` returning `PrinterUnreachable` sets the job to `failed` with
`last_error`, and **changes nothing else** (FR-076). The order and its payment
were committed by a different command that has already returned. The interface
shows a non-blocking retry banner; the till stays fully usable (SC-021).

Retry re-renders from the stored order — the snapshots make it byte-identical —
and creates **no new financial record** (FR-078, SC-022). This is why
`print_jobs` holds a reference and not a bitmap.

---

## Story 7 — Reports

| Command | Signature | Requirements |
|---|---|---|
| `shift_report` | `(shift_id: String, user_id: String) -> ShiftReport` | FR-081, FR-090a |
| `daily_sales_report` | `(from: String, to: String, user_id: String) -> DailySalesReport` | FR-083, FR-085 |
| `product_report` | `(from: String, to: String, user_id: String) -> ProductReport` | FR-084, FR-085 |
| `list_shifts` | `(from: String, to: String, user_id: String) -> Vec<ShiftSummary>` | FR-085, FR-090a |

**All four are read-only** (FR-089). None writes a row, and none is permitted
to — a report command that mutates is a defect.

**All four read `v_active_orders`**, so voided orders contribute zero to every
figure without any command remembering to filter (FR-086, SC-017, SC-024). The
one exception is `ShiftReport.void_count`, which reads `voids` directly because
FR-086 requires the count to still be reported.

```
ShiftReport {
  opened_at, closed_at, opened_by, closed_by,
  opening_float_minor, cash_sales_minor, payouts_minor,
  expected_cash_minor, counted_cash_minor, variance_minor,
  bank_by_account: Vec<{ account_id, display_name, amount_minor }>,
  gross_minor, discount_total_minor, net_minor,
  discounts: Vec<{ order_number, amount_minor, authorized_by }>,
  void_count, voids: Vec<{ order_number, reason, voided_by }>
}
```

`gross`, `discounts`, `net` are three distinct figures on every report, never
two of three (FR-087). Cash and each bank account stay separately identifiable
and are never summed into a lone revenue number without both components shown
(FR-047, FR-088, SC-012).

**Scope is enforced in the command, not just the interface** (FR-090a, SC-009a).
`shift_report` returns `Unauthorized` when the caller is a cashier and
`shift_id` is neither their open shift nor the shift they just closed in this
session. `list_shifts`, `daily_sales_report`, and `product_report` return
`Unauthorized` to a cashier outright. A cashier is offered no shift picker and
no date selection — but the check lives in Rust, because the absence of a picker
is not a control.

`product_report` groups by `item_id` and by `category_name_at_sale`, with an
hourly breakdown keyed on the **local** hour of `orders.created_at`
(data-model decision 5). Its quantities are not money.

An empty period returns zeroed figures and empty vectors — **not an error**. The
zero state is a designed screen (FR-091, SC-025), and a report over a shift
where everything was voided reads all zeros with a non-zero `void_count`.

No export command exists, in v1 or in this contract (FR-092).

---

## Startup sequence

The order matters, and it is fixed here so it is not re-derived per screen:

1. `run_migrations`
2. `run_backup(force: false)` — the first FR-009a opportunity. Non-fatal.
3. `get_first_run_state` → wizard if incomplete (FR-004, FR-006)
4. `get_settings`
5. `list_active_users` → sign-in (FR-030)
6. `get_open_shift` → till, or the open-shift prompt (FR-040)

Step 2 must not be able to block step 3. `run_backup` returning `Unavailable` is
a warning the interface shows later; it never throws into the launch path
(FR-013).

---

## Command count and coverage

**38 commands** — 37 as planned, plus `get_data_directory`, added during Story 1
implementation and recorded in the Story 1 section above with its reasoning.
Every functional requirement that needs the native layer maps to one of them;
the rest (FR-093 … FR-099) are interface obligations carried by
`design-plan-002.md` and the layer 1 test suite.

Three requirements have no command by design:
- **FR-012** (restore procedure) is a documented manual procedure in
  `quickstart.md`, not an application feature. Restoring while the application
  is running would mean replacing the file under a live connection.
- **FR-092** (no export) is satisfied by absence.
- **FR-100** (offline) is satisfied by absence — no command opens a socket
  except the network printer transport, on the local network (SC-030).
