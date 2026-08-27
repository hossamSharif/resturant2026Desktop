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

#### The cross-cutting specs and the screen registry (T229–T234)

FR-093 … FR-100 are requirements about **every** screen, not about one. Written
per-screen they would be seven assertions repeated thirty times, and the
thirty-first screen would be added to four of the seven. So the screens are
enumerated once, in **`tests/e2e/helpers/screens.ts`**, and six specs iterate that
one list:

| Spec | Pins |
|------|------|
| `viewport-fit-002.spec.ts` | No horizontal scroll, nothing crossing the inline edge, nothing scrollable sideways (FR-097, SC-027) |
| `touch-targets-002.spec.ts` | The three touch floors read from their tokens, and **no numeric input outside the keypad** (FR-096, SC-028) |
| `text-labels.spec.ts` | Zero icon-only controls — `aria-label` alone does not count, because FR-098 is about the panel (FR-098, SC-029) |
| `western-digits-002.spec.ts` | Western digits, LTR figures, and **zero decimal separators** in any figure or on any pad (FR-095, FR-093b, SC-012a) |
| `focus-and-motion-002.spec.ts` | A ring on everything reached by Tab, nothing animating at rest or under `reduce`, and no layout shift after a screen is ready (FR-099) |
| `rtl-logical.spec.ts` | The rendered counterpart to the `no-physical-direction` lint rule — nothing runs LTR but the figures, no physical inset in an inline style, and the frame's start edge is the RTL start edge (Principle X, FR-011) |

**Adding a screen means adding one entry to `screens.ts`.** All six specs pick it
up, and the count guard at the foot of `viewport-fit-002.spec.ts` fails if an
entry is ever dropped — otherwise a broken navigation step would make all six
specs quietly assert nothing.

Each entry drives the real controls to reach its screen, for the same reason
`helpers/seed.ts` taps real cards: a registry that mounted a component directly
would let a screen pass all six checks in a state the application never puts it
in. That matters most for the interruption screens — `payout`, `admin-auth`,
`commit-refused`, `shift-close-handover` — where the surrounding frame is the
thing under test.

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

#### Where it lives (T212)

It exists twice, because the two test layers cannot share a fixture — layer 1
runs in a browser against the mocked command surface and layer 2 runs against a
real SQLite file. What they share is the **arithmetic**, written out as a table
in both:

| Layer | File | Entry points |
|---|---|---|
| 1 (Playwright) | `tests/fixtures/seedDay.ts` | `seedDay()`, `closeFixtureShift()`, `seedAllVoided()`, `FIXTURE_FIGURES` |
| 2 (`cargo test`) | `src-tauri/src/domain/reports.rs` | `seeded_day()` in the test module |

The day: six orders on one shift with a 2,000 float — three cash, two bank
across two accounts, one of them discounted 10% and another by a flat 2,000 —
plus a 1,500 payout and **one voided cash order worth 5,000 that contributes to
nothing**. It reconciles to:

```text
cash sales      25,400      gross          37,000
payout           1,500      discounts       2,600
expected cash   25,900      net            34,400
bank الخرطوم     8,000      active orders        5
bank أم درمان    1,000      average ticket   6,880
                            voids                1
```

**Every figure above is hand-calculated**, and both files quote it rather than
deriving it. That is the whole point of SC-023: a spec that computes its
expectation with the same arithmetic the application uses passes whatever the
application does.

Two properties worth knowing before editing either copy:

- **`FIXTURE_DAY` is today's local date, computed — not a constant.** The reports
  default to `اليوم`, so a hardcoded date would make the layer 1 figures correct
  on one day and wrong on every day after it. The Rust copy pins a date because
  it passes its range explicitly.
- **`seedAllVoided()` is the harder zero state** (SC-025): every money figure
  reads zero and the void count does not, which is the case a screen showing
  only zeros would report wrongly.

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

## Offline verification — T237, FR-100, SC-030

FR-100: every capability works with **no network at all**, the printer's network
transport on the local network excepted. Not "degrades gracefully" — works. There
is no cloud in this product, no telemetry, and no font CDN, and the machine this
runs on sits in a restaurant in Khartoum where the connection is not a given.

> **Amended by feature 004.** This paragraph used to read "no licence check".
> There is one now — but it makes no network call, which is why it could be built
> at all. The machine displays a request code, a person carries it to the vendor
> on their own phone, and the code that comes back is verified by recomputation
> against a key compiled into the binary. FR-100 and SC-030 are untouched: see
> `specs/004-trial-licensing/research.md` R1.

This splits into a static half, which is verified, and a physical half, which is
not.

### The static half — VERIFIED 2026-08-17

An audit of the whole source tree for anything that can open a socket or fetch a
remote asset. Re-run these four commands after any change that adds a dependency:

```powershell
# 1. Rust: every network API in the tree.
rg "TcpStream|UdpSocket|TcpListener|to_socket_addrs|reqwest|hyper|ureq" src-tauri/src/

# 2. Frontend: every network API in the tree.
rg "fetch\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon" src/

# 3. Any absolute URL that is not the dev server.
rg "https?://" src/ --glob '!*.png' | rg -v "localhost|127\.0\.0\.1"

# 4. Any remotely-hosted stylesheet, font, or script.
rg "@import url|fonts\.googleapis|cdn\." src/ index.html
```

Results at the time of writing:

| # | What | Result |
|---|------|--------|
| 1 | Rust network APIs | **One site only** — `src-tauri/src/print/transport/network.rs`, `TcpStream` to the configured printer on port 9100. This *is* FR-100's documented exception, and it is on the local network |
| 2 | Frontend network APIs | **None.** The frontend reaches the outside world only through `src/lib/ipc.ts`, which is Tauri IPC to the same process |
| 3 | Absolute URLs | **None** outside the dev server |
| 4 | Remote assets | **None.** Both font families are `.woff2` files under `src/assets/fonts/`, referenced by relative `url()`. `index.html` inlines its favicon as `data:` specifically so the document requests nothing |

So there is no code path that *can* reach the internet. That is a stronger
statement than "it worked when we tried it offline", and it is the half that a
future change can regress — which is why the commands are written down rather
than the conclusion alone.

### The physical half — NOT YET VERIFIED

**Status: NOT YET VERIFIED.** The static audit above proves no code requests the
network. It cannot prove the absence of an OS-level or WebView2-level stall — a
DNS lookup on a `file://` origin, a certificate revocation check, a Windows
connectivity probe blocking a first paint. Those are only observable on the
machine, disconnected.

Procedure. Disable **every** adapter — Wi-Fi, Ethernet, and any tethered phone —
then confirm `ping 8.8.8.8` fails before starting. Then run the seven stories in
order and tick each row.

| # | Capability | Story | Pass condition | ☐ |
|---|-----------|-------|----------------|---|
| 1 | Cold start | US1 | The application launches and reaches sign-in in **under ten seconds** (SC-001). No stall on a first paint |
| 2 | First run | US1 | The wizard completes and the database is created |
| 3 | Backup | US1 | `run_backup` writes today's file to the configured path, and the settings screen lists it |
| 4 | Menu administration | US2 | A category, an item with an image, and a bank account can each be created and edited |
| 5 | Sign in and roles | US3 | Both roles sign in; a cashier cannot reach an administrative destination |
| 6 | Shift and drawer | US4 | A shift opens with a float, a payout records, and the shift closes with a counted variance |
| 7 | Selling, both methods | US5 | A cash sale with change and a bank sale against an account both commit; a void records |
| 8 | Printing | US6 | A receipt and a kitchen ticket print over **USB**, with no network present at all |
| 9 | Printing, network transport | US6 | With the printer on a **local switch and no gateway or internet**, the same two documents print. This is the exception FR-100 allows, and it must work in isolation from the internet, not merely alongside it |
| 10 | Reports | US7 | All three reports render correct figures for the day just traded |
| 11 | Restore | FR-012 | The procedure above completes, using a backup written while offline |

**Record the result by replacing the status line above with the date and the
machine tested.** An unticked box is an open item, not an assumption.

## Restore rehearsal sign-off — T239, SC-003, Principle XV

**Status: NOT YET REHEARSED against a real backup.**

Principle XV is explicit that a restore procedure which has never been run is not
a procedure, and SC-003 makes the rehearsal a condition of handover rather than a
nice-to-have. What exists today is the written procedure above and its automated
foundation:

- `backup.rs` `cargo test` — the online backup API produces a complete,
  self-contained file with the WAL resolved into it; retention drops files older
  than thirty days and touches nothing that is not a backup; a blocked path is
  reported as `Unavailable` and never fails a startup.
- `tests/e2e/us1-settings.spec.ts` — the backup path is configurable and the
  banner appears when it is unwritable.

Neither of those is a restore. The rehearsal is the one below, and it must be run
by a person, on the client's machine, before handover:

1. Trade a full day on the machine — open a shift, sell across both payment
   methods, take a payout, void one order, close the shift. Print and **keep** the
   shift report; it is the document the restore is checked against.
2. Let the next start write the backup, or force one from settings. Confirm the
   file exists and note its size.
3. Trade **more** sales after the backup, and note the last order number. These
   are the sales the restore is expected to lose — up to one day, as documented.
4. Follow *The restore procedure* above, step by step, from the written text
   rather than from memory. Where the text is wrong or a step is missing, **fix
   the text** and start the rehearsal again from step 1.
5. Verify against the printed report from step 1: the shift report for that shift
   matches it figure for figure, and the order numbers from step 3 are absent.
6. Confirm the till trades again — open a shift and commit one sale.

| Field | Value |
|-------|-------|
| Rehearsed on (date) | |
| Machine / OS | |
| Backup file restored | |
| Sales knowingly lost (order numbers) | |
| Corrections made to the written procedure | |
| Signed off by | |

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
