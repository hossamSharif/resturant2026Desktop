# Quickstart — POS Core Operations

**Feature**: `002-pos-core-operations`

Feature 001 was frontend-only and verified against the dev server. This feature
has a native layer, so there is now a second thing to build, a third test
command, and a restore procedure that must be rehearsed before handover.

## Prerequisites

- Node 20+ and **pnpm** (fixed by the constitution; `npm` and `yarn` are not
  used).
- Rust toolchain and the Tauri v2 prerequisites. Unlike feature 001, the Rust
  layer is now load-bearing — `cargo build` is a real gate, not a scaffold
  check.
- **Windows** for the USB print path and for test layer 2. The rest builds and
  tests anywhere; the Windows-only transport compiles to an
  `UnsupportedTransport` stub elsewhere so `cargo test` still runs.
- A physical thermal printer of the client's model to verify Story 6, **in both
  connection modes** (spec Dependencies). Nothing else in the feature needs
  hardware.

```powershell
pnpm install
```

## Run

```powershell
pnpm dev                # Vite on http://localhost:1420 — no database, IPC mocked
pnpm tauri dev          # the real application, real SQLite, real Rust commands
```

**`pnpm dev` is still the primary loop.** It is where the interface is built and
where nearly every test runs. `pnpm tauri dev` is for the four things a mock
cannot prove (see *Test layer 2*).

### Where the data lives

The application data directory holds the SQLite file, the item images, and the
logo. Override it for a throwaway run:

```powershell
$env:POS_DATA_DIR = "C:\temp\pos-scratch"; pnpm tauri dev
```

Layer 2 tests set this per spec. Without it they would destroy your own
database and would not be repeatable.

### First run

With no database, launch presents the first-run wizard: restaurant name, then
the first administrator and their PIN. **There is no seeded account and no
default PIN** (FR-005), and no recovery path other than another administrator
resetting it (FR-027). Losing the only administrator PIN means restoring from a
backup.

The wizard writes the restaurant name, the administrator, and
`first_run_complete` in one transaction, so killing it half-way resumes cleanly
rather than leaving a configured restaurant with nobody who can administer it
(FR-006).

## Tests

```powershell
pnpm test               # Vitest — pure logic
pnpm test:e2e           # Playwright layer 1 — dev server, IPC mocked, both viewports
pnpm test:e2e:app       # Playwright layer 2 — the built app over WebView2 CDP
cargo test --manifest-path src-tauri/Cargo.toml
```

### Layer 1 — the primary loop

Playwright against `pnpm dev`, chromium only, the two existing viewport projects
(1366×768 and 1920×1080). Playwright's `webServer` starts the dev server itself;
do not start it separately.

This is where **all** interface behaviour is proven: navigation, role visibility
(SC-009, SC-009a), RTL and Western digits (FR-095), touch operability (SC-028),
no icon-only controls (SC-029), zero states (SC-025), viewport fit (SC-027),
focus and reduced motion (FR-099).

IPC is mocked by `tests/e2e/helpers/mockIpc.ts`, which installs a
`window.__POS_IPC__` handler table via `page.addInitScript`, seeded from
`src/fixtures/`. **The fixtures are retained, not deleted** (FR-015) — they are
what keeps this layer hermetic.

Existing conventions carry over unchanged: `data-*` attribute selectors, test
names ending in the requirement id they pin, and the helpers in
`tests/e2e/helpers/seed.ts`.

### Layer 2 — narrow by design

```powershell
pnpm tauri build        # required first; layer 2 drives the built binary
pnpm test:e2e:app
```

Playwright attaches to WebView2's CDP endpoint on the built application:

```
WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9222
```

then `chromium.connectOverCDP('http://127.0.0.1:9222')`. Each spec launches the
app with its own `POS_DATA_DIR`.

It covers **only** what a mock cannot prove, and adding to it is a decision, not
a default:

- migrations from an older schema (SC-002)
- first run, and its interrupted-resume case
- a full sale committing to a real database (FR-058)
- backup and restore round-trip (SC-003)

It is excluded from `pnpm test:e2e` because it needs a release build first and
takes minutes rather than seconds.

### Rust

```powershell
cargo test --manifest-path src-tauri/Cargo.toml
```

Covers Argon2id hash and verify plus the persisted per-user lockout (FR-031,
SC-007); ESC/POS byte encoding against a fixture; the `GS v 0` raster header and
the drawer kick; migration ordering and idempotency; the backup/restore
round-trip; and the transaction rollback proving **SC-018** — an interrupted
commit leaves no partial order and consumes no order number.

### Vitest

The order reducer, discount resolution with half-up rounding to whole pounds
(FR-050), expected-cash arithmetic (FR-043), and `formatSDG`. Written **before**
their implementations (Principle XIV, Development Workflow gate 1).

### The seeded fixture day

Three success criteria are easy to skip and each needs a real dataset:

- **SC-011** — expected cash against hand-calculated figures across a shift with
  sales, payouts, and a void.
- **SC-014** — order numbers unique and resetting, across 100 consecutive sales
  spanning a simulated midnight.
- **SC-023** — all three reports reconciled against hand-calculated figures for
  a day with cash sales, bank sales across two accounts, discounts, payouts, and
  a void.

Build the fixture day **once** and drive all three from it. It doubles as the
demonstration dataset for the client.

## The check scripts

```powershell
pnpm check:tokens       # no hex, px, or rem outside src/styles/theme.css
pnpm check:no-delete    # no DELETE FROM anywhere in src-tauri
```

Both are wired into `pnpm build`, which is what makes SC-026 and SC-006
verifiable claims rather than intentions.

`check:tokens` fails? The fix is to **add a token to `theme.css`** and reference
it. It is never to add an allowlist entry — the allowlist is empty by design.

`check:no-delete` fails? The fix is a deactivation flag. FR-025 and SC-006
require zero deletions, and every table that can be "removed from" has
`is_active`. **The one documented exception is backup retention** (FR-010),
which removes files via `std::fs`, not rows via SQL, and so does not trip a
script that scans SQL text.

ESLint carries three rules: no Tailwind arbitrary values, no physical-direction
utilities or properties, and no importing `@tauri-apps/api` outside
`src/lib/ipc.ts`.

## Build — the gate before any task is complete

```powershell
pnpm build      # check:tokens && check:no-delete && eslint && tsc -b && vite build
cargo build --manifest-path src-tauri/Cargo.toml
```

Both must pass (Principle XIV, Development Workflow gate 4).

## Where things live

```
src/lib/ipc.ts             the ONLY importer of @tauri-apps/api. One typed function per command.
src/lib/money.ts           formatSDG — the only money formatter.
src/lib/orderReducer.ts    order + payment state.
src/lib/receipt/           canvas render, threshold, raster pack. Preview and print, one renderer.
src/styles/theme.css       every token, defined once (@theme).
src/fixtures/              retained as layer 1's mock (FR-015).

src-tauri/migrations/      NNN_name.sql, forward-only, never edited once applied.
src-tauri/src/db/          connection, migration runner, backup.
src-tauri/src/domain/      one module per command group. Every transaction lives here.
src-tauri/src/print/       escpos.rs + transport/{network,usb}.rs behind one trait.
src-tauri/src/auth.rs      Argon2id, lockout.

scripts/check-tokens.mjs   FR-007 enforcement.
scripts/check-no-delete.mjs SC-006 enforcement.
tests/e2e/                 layer 1 specs + helpers/mockIpc.ts.
tests/e2e-app/             layer 2 specs.
tests/unit/                Vitest.
```

## The restore procedure — FR-012

**This must be rehearsed against a real backup before client handover** (SC-003,
Principle XV). A restore procedure that has never been run is not a procedure.

Backups are written to the configured `backup_path` as `pos-YYYY-MM-DD.db`, one
per calendar day, retained 30 days. Each is a **complete, self-contained
database** — the online backup API resolves the WAL into it, so there are no
`-wal` or `-shm` companions to carry along.

To restore:

1. **Close the application completely.** Restoring under a live connection
   corrupts both the source and the copy. Confirm the process has exited.
2. Locate the application data directory (`POS_DATA_DIR` if set, otherwise the
   platform app-data path shown on the settings screen).
3. **Rename the existing database rather than overwriting it** — e.g. to
   `pos.db.before-restore`. If the restore turns out to be from the wrong day,
   this is the only way back.
4. Copy the chosen `pos-YYYY-MM-DD.db` into place as `pos.db`.
5. Delete any stale `pos.db-wal` and `pos.db-shm` left by the old database.
   They belong to the file you just moved aside and will not match the restored
   one.
6. **Item images are not in the backup.** They are files in the app data
   directory (Principle XII). If the whole directory was lost, images must be
   restored from a filesystem backup; the database will hold filenames that
   resolve to nothing, and every affected item falls back to its designed
   category-coloured tile — which is a first-class state, so the till stays
   usable (FR-021).
7. Launch. `run_migrations` brings an older backup forward to the current schema
   automatically (FR-001, FR-003).
8. **Verify before trading**: sign in, open the shift report for the last closed
   shift, and confirm the figures match what was handed to the owner that day.

Everything committed before the backup is present. Everything committed after it
is gone — the backup is daily, so the exposure is up to one day of sales.

## Printer hardware verification — T204, SC-019, SC-020

**Status: NOT YET VERIFIED.** No physical printer of the client's model has been
available. Everything below is automated and green; the four checks in the table
are the ones that *cannot* be automated, because they are claims about ink on
paper and about a drawer opening.

What the automated suites already establish, so this session is short:

- `tests/unit/raster.test.ts` — bit order, and `ceil(width / 8) * height` bytes.
- `escpos.rs` `cargo test` — the `GS v 0` header, the raster body, and the
  `ESC p` drawer kick, against a byte fixture.
- `tests/e2e/us6-long-receipt.spec.ts` — a forty-one line receipt renders and
  packs in full at both dot widths, without clipping (FR-080).
- `tests/e2e/us6-printer-unreachable.spec.ts` — the sale survives a dead
  printer (SC-021).

So what is left is the physical layer, in **both connection modes** (spec
Dependencies). Run each row once over network and once over USB.

| # | Check | Requirement | Pass condition | Network | USB |
|---|-------|-------------|----------------|---------|-----|
| 1 | Arabic shaping on the customer receipt | FR-069, SC-019 | Letters **joined**, correct initial/medial/final forms, no isolated-letter "broken" text and no boxes. Compare against the on-screen preview of the same order — they must be the same document | ☐ | ☐ |
| 2 | Kitchen ticket order number | FR-073, SC-020 | Readable at arm's length across a kitchen; item names and quantities present, **no prices anywhere** | ☐ | ☐ |
| 3 | Drawer kick | FR-074 | Drawer opens on a **cash** sale and does **not** open on a bank sale | ☐ | ☐ |
| 4 | Paper width setting | FR-068 | Set `paper_dot_width` to the other value in settings; the same document prints correctly at the new width with no layout change and no restart | ☐ | ☐ |

Procedure:

1. Settings → printer: set the transport and address, then **Test print**
   (`test_printer`) before selling anything. A failure here is a configuration
   problem, not a code one.
2. Open a shift, sell a cash order of at least ten distinct items, and take
   check 1, check 2 and check 3 off that single sale.
3. Sell a bank order and confirm the drawer stays shut.
4. Change `paper_dot_width`, reprint the first order from order history
   (FR-078 — this writes no financial row), and take check 4 off that.
5. Unplug the printer mid-service and sell again: the banner appears, the till
   keeps selling, and a retry after reconnecting prints the outstanding jobs
   (FR-076, FR-077).

**Record the result by replacing the status line above with the date, the
printer model, and the two connection modes tested.** An unticked box is an
open item, not an assumption.

## Four rules that are easy to break by accident

1. **Never format an amount in a component.** Call `<Amount minor={…} />`.
   `formatSDG` is the only formatter (Principle II).
2. **Never write a physical direction.** `margin-inline-start`, not
   `margin-left`. The layout is RTL from the root; a physical property surfaces
   as a mirrored bug nobody can reproduce.
3. **Never import `@tauri-apps/api` outside `src/lib/ipc.ts`.** One boundary,
   one mock point, one place the command contract is stated. ESLint enforces it.
4. **Never send SQL across IPC.** Constitution v1.1.0 Principle I: the frontend
   calls domain-level commands, and every transaction opens and closes inside a
   single Rust command. There is no `execute` command and adding one is a
   violation, not a shortcut.

## The design gates

`design-plan-002.md` carries **three** hard stops, one per batched design pass —
administrative list-and-form, modal and interruption, and report presentation.
No component code for a pass's screens may be written until that pass's status
line reads APPROVED (Principle XIII, FR-094 … FR-099).

Check the status table at the top of that document before starting any UI task.
