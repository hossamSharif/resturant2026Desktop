# Research — POS Core Operations

**Feature**: `002-pos-core-operations`
**Phase**: 0
**Governing**: Constitution v1.1.0

Four unknowns block Phase 1. Each is resolved below as Decision / Rationale /
Alternatives considered. No `NEEDS CLARIFICATION` remains after this document.

The stack itself is not researched here — Constitution Principle I and
Additional Constraints fix it, and v1.1.0 has just settled the one part that was
genuinely open (`rusqlite` in the Rust layer, domain-level commands, no SQL from
the frontend).

---

## 1. Argon2id parameters for a 4–6 digit PIN

**Governing**: FR-029, FR-031, SC-007, SC-008, Constitution Principle VII

### Decision

Use the `argon2` crate with the `Argon2id` variant, version `0x13`, and OWASP's
low-memory profile:

| Parameter | Value |
|---|---|
| Algorithm | Argon2id |
| Version | 19 (`0x13`) |
| Memory cost `m` | 19 MiB (19456 KiB) |
| Time cost `t` | 2 |
| Parallelism `p` | 1 |
| Salt | 16 bytes from `OsRng`, unique per user |
| Output | 32 bytes |
| Encoding | PHC string in `users.pin_hash`, salt and parameters inline |

Store the full PHC string (`$argon2id$v=19$m=19456,t=2,p=1$<salt>$<hash>`), not a
bare digest. The parameters travel with the hash, so raising the cost later
re-verifies old hashes without a migration and without a flag day.

Verification uses the crate's constant-time comparison. The plaintext PIN exists
only as a function parameter inside one Rust command and is never logged,
returned, or written (SC-008).

### Rationale

19 MiB / t=2 / p=1 is the OWASP Password Storage minimum for Argon2id. On the
target-class hardware it lands in the tens of milliseconds — imperceptible on a
sign-in a cashier performs a handful of times per shift, and cheap enough that
`p=1` does not contend with the UI thread.

**The honest part, recorded here so nobody later mistakes the KDF for the
control.** A 4-digit PIN has 10,000 candidates and a 6-digit PIN has 1,000,000.
At ~50 ms per verification, an attacker holding the database file exhausts the
4-digit space in minutes and the 6-digit space in hours. **No KDF parameter
fixes that** — the keyspace is the problem, and FR-029 fixes the keyspace.

What the hash actually buys is therefore narrow and worth stating plainly:

- It stops a *casual* read of the database file yielding usable PINs. Given
  FR-030a permits PIN collisions and staff turnover is high, a plaintext column
  would leak reusable credentials.
- It makes the *online* path — the only one the interface exposes — hopeless
  when combined with FR-031's per-user lockout. Five attempts then 60 seconds
  caps an attacker at roughly 300 guesses an hour, so even the 4-digit space
  takes over a day of continuous attention at an unattended till.

**The lockout is the real control, not the KDF.** It is therefore enforced in
Rust alongside the verification, never in the frontend, and its counter is
persisted so restarting the application does not clear it.

Lockout state lives on `users` as `failed_attempts` and `locked_until`. A
successful verification zeroes both. This is the one place a `users` row is
updated for a non-administrative reason, and it carries no financial meaning, so
Principle III is untouched.

### Alternatives considered

- **RFC 9106's first recommendation (2 GiB, t=1, p=4)** — rejected. It is sized
  for offline key derivation, not interactive login, and 2 GiB on a till machine
  running a webview is not available.
- **bcrypt / PBKDF2** — rejected. Constitution Principle VII names Argon2id.
  Neither is memory-hard, so neither improves the one thing that is weak here.
- **A global lockout rather than per-user** — rejected outright by FR-031 and
  the spec's *Lockout during service* edge case. One cashier fat-fingering their
  PIN during a rush must not lock the till for everyone.
- **A pepper in addition to the salt** — rejected. On a single-machine
  deployment the pepper would sit in the same binary beside the same database,
  so it adds ceremony and no adversary cost.

---

## 2. Windows raw printing to a USB thermal printer

**Governing**: FR-070, SC-030, User Story 6

### Decision

Two transports behind one Rust trait. USB is the Windows print-spooler raw
passthrough path, via the `windows` crate with the
`Win32_Graphics_Printing` feature, against the **installed queue name** the
operator selects in settings.

The sequence, in order, with every handle released on the failure path:

```
OpenPrinterW(queue_name, &mut handle, None)
StartDocPrinterW(handle, 1, &DOC_INFO_1W { pDocName, pOutputFile: null, pDatatype: "RAW" })
StartPagePrinter(handle)
WritePrinter(handle, bytes.as_ptr(), bytes.len(), &mut written)   // may need looping
EndPagePrinter(handle)
EndDocPrinter(handle)
ClosePrinter(handle)
```

Three details that are easy to get wrong and are pinned here:

- **`pDatatype` must be the wide string `"RAW"`.** Anything else hands the bytes
  to a driver that will try to render them, and ESC/POS is not a page-description
  language. RAW is what makes the spooler a pipe.
- **`StartDocPrinterW` takes a `*const u8` in `windows-rs`**, not a typed
  pointer — the `DOC_INFO_1W` is cast. Level is `1`.
- **`WritePrinter` may write fewer bytes than requested.** Loop until the buffer
  is drained; a receipt is a few kilobytes and a short write on the first call
  is not an error.

All of it is `#[cfg(target_os = "windows")]`. The non-Windows arm compiles to a
transport that returns `PrintError::UnsupportedTransport`, so `cargo test` and
`cargo build` still work off the target platform — which matters, because the
rest of the printing path is unit-tested and must not be hostage to the one
piece that cannot be.

Network is the simpler arm: a `TcpStream` to the configured address on port
9100, with a connect timeout and a write timeout, both short. A till must not
hang on an unplugged printer (FR-076).

```rust
trait PrinterTransport {
    fn send(&self, bytes: &[u8]) -> Result<(), PrintError>;
}
```

Everything above the trait — document rendering, thresholding, raster packing,
the `GS v 0` header, and the drawer kick — is identical for both. Selecting the
transport reads settings at send time, so a change takes effect without a
restart (FR-070).

**This path cannot be verified without hardware.** Record it as such: the trait,
the byte encoding, the header, and the drawer kick all have `cargo test`
coverage against fixtures, but "the physical printer produced correct output" is
a manual check against the client's actual printer, in both connection modes,
per the spec's Dependencies.

### Rationale

Raw passthrough is the only path that reaches a USB thermal printer without
writing a driver. The printer is already installed as a Windows queue; the
spooler handles the USB endpoint, and the application supplies bytes. It also
means the same code reaches a printer shared over Windows printer sharing, which
costs nothing to allow and may save a support call.

Port 9100 for the network arm is the near-universal raw-print convention on
network thermal printers and needs no protocol above TCP.

### Alternatives considered

- **`libusb` / WinUSB direct to the device** — rejected. It requires replacing
  the vendor driver with WinUSB via Zadig on the client's machine, which is an
  installation step nobody at the restaurant can perform or recover from.
- **A generic `escpos` crate owning the transport** — rejected. The crates in
  this space bundle text-mode and codepage handling that Principle IX forbids
  relying on for Arabic, and taking the dependency for a TCP write and a
  `WritePrinter` call is not a trade worth making. The byte layer here is small
  and is exactly what the fixtures test.
- **Printing through the webview's `window.print()`** — rejected. It renders
  through the Windows driver as a page, which loses the exact dot-width control
  FR-068 requires and makes the drawer kick unreachable.

---

## 3. Consistent backup while the application is running

**Governing**: FR-009, FR-009a, FR-009b, FR-010, FR-011, FR-013, SC-002a, SC-003

### Decision

`rusqlite::backup::Backup` (the crate's `backup` feature, wrapping SQLite's
online backup API):

```rust
let backup = Backup::new(&source_conn, &mut dest_conn)?;
backup.run_to_completion(100, Duration::from_millis(50), None)?;
```

Destination filename is `pos-YYYY-MM-DD.db`, keyed on the **calendar date**, so
at most one file per day exists by construction (FR-009b) and a later trigger on
a day that already has one overwrites rather than accumulates.

**The trigger is a check, not a schedule.** There is no scheduler, because
FR-009a's day boundary cannot be a wall-clock instant on a machine that is
routinely off overnight. One function — *does a backup exist for today?* — runs
at three points:

1. application launch,
2. shift close,
3. a timer at the configured nightly time.

Whichever fires first takes the backup; the others find one and return. This is
what makes SC-002a ("every day the application was used ends with exactly one
backup") true on a machine powered off through the nightly time.

Retention (FR-010) is a filename comparison: parse the date out of each
`pos-*.db` in the destination and unlink anything older than 30 days. **This is
the single documented exception to the no-`DELETE` rule** in `data-model.md` §6 —
it removes files, not rows, and `scripts/check-no-delete.mjs` scans SQL, not
filesystem calls, so the two never collide.

**Failure is non-fatal, always.** An absent or unwritable destination returns
`Ok(BackupOutcome::Skipped { reason })`, never an `Err` that propagates into the
launch path (FR-013). A missing USB stick cannot stop the restaurant trading.
The reason surfaces as a dismissible warning in the interface.

### Rationale

The online backup API copies pages under the source's own locking, so it
produces a consistent database without stopping writes. Under WAL — which
Principle I requires — a plain file copy is not merely risky, it is wrong: the
`-wal` and `-shm` companions are separate files, and copying the main database
alone can capture a state that never existed. The backup API resolves the WAL
into the destination and yields one self-contained file, which is also what
makes the restore procedure a single file copy rather than a three-file dance.

`run_to_completion` with a 100-page step and a 50 ms pause yields the source
connection between steps, so a backup taken at launch does not stall the first
screen.

### Alternatives considered

- **`VACUUM INTO 'path'`** — genuinely viable and one statement. Rejected as the
  primary because it takes a longer lock on a large database and offers no
  progress or pacing, and because it compacts, so the backup is not a page-level
  image of what was running. Worth noting as the fallback if the backup API ever
  proves awkward.
- **Filesystem copy of the `.db` + `-wal` + `-shm` triple** — rejected. Not
  atomic across three files, and the failure is silent: the copy opens fine and
  is missing recent transactions.
- **`sqlite3` CLI `.backup`** — rejected. Shipping and shelling out to an
  external binary on an offline single-machine deployment is a moving part with
  no benefit over the in-process API.
- **A cron-style scheduler crate** — rejected, and this is the substantive one.
  A scheduler answers "run at 23:30", but the requirement is "each day gets a
  backup". Those differ precisely on the days the machine is off at 23:30, which
  is the case FR-009a exists to cover.

---

## 4. WebView2 CDP for test layer 2

**Governing**: SC-002, SC-003, Constitution Principle XIV, spec Edge Cases
(interrupted first run)

### Decision

Two Playwright layers, with a hard rule about which gets what.

**Layer 1 — the primary loop.** Playwright against `pnpm dev` on port 1420,
chromium, the existing `1366` and `1920` projects, with IPC mocked. This is
where all interface behaviour is proven, and it is where nearly every new spec
goes. It stays fast and hermetic.

Because `@tauri-apps/api` is not currently a dependency and nothing in `src/`
references `invoke`, this mock has to be built rather than assumed. The boundary
is `src/lib/ipc.ts` — the only module that imports `@tauri-apps/api`, exporting
one typed function per Rust command. It prefers a `window.__POS_IPC__` handler
table when one is present, and `tests/e2e/helpers/mockIpc.ts` installs that table
via `page.addInitScript`, seeded from the retained fixtures (FR-015). An ESLint
`no-restricted-imports` rule keeps every other module out of
`@tauri-apps/api`, in the same spirit as the two existing `token-system` rules.

**Layer 2 — narrow, and deliberately so.** Playwright attached to the *built*
application over WebView2's CDP endpoint. WebView2 is Chromium, so
`chromium.connectOverCDP` works:

```
WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9222
```

set in the environment before launching the bundled executable, then
`chromium.connectOverCDP('http://127.0.0.1:9222')` and take the existing context
rather than creating one — the app owns its window.

Each layer-2 spec launches the app pointed at a **throwaway data directory** via
a `POS_DATA_DIR` environment variable the Rust layer reads in preference to the
platform app-data path. Without that, layer 2 either destroys the developer's
own database or is not repeatable, and it also gives the migration test somewhere
to plant an old-schema fixture.

Layer 2 covers only what a mock cannot prove, and nothing else:

| Case | Why a mock cannot prove it |
|---|---|
| Migrations from an older schema (SC-002) | The assertion is about a real `schema_migrations` table and real applied files |
| First run, and its interrupted-resume case | The state under test is what is on disk after a kill |
| A full sale committing to a real database | FR-058's atomicity is a property of the real transaction |
| Backup and restore round-trip (SC-003) | The artefact is a real file that must reopen |

Layer 2 runs as a separate Playwright project with its own config, excluded from
the default `pnpm test:e2e` run, because it needs `pnpm tauri build` first and
takes minutes rather than seconds.

### Rationale

Principle XIV names layer 1 as the primary UI verification loop and it stays
that way. But feature 001 was frontend-only; this feature has a native layer,
and four claims in the spec are claims *about persistence*. Proving them against
a mock proves the mock.

The split is drawn at "can a mock prove this?" rather than by feature area,
which keeps layer 2 at a handful of specs. A broad layer 2 would be slow, flaky
against a real window, and would duplicate coverage layer 1 already has.

### Alternatives considered

- **Rust integration tests instead of layer 2** — the strongest alternative, and
  partly adopted: migration ordering, transaction rollback, and the
  backup/restore round-trip all get `cargo test` coverage against a temp SQLite
  file regardless. Rejected as a *replacement* because it never exercises the
  webview-to-Rust path, so an IPC serialisation mistake or a command never wired
  into the builder passes every test and fails on the client's machine.
- **`tauri-driver` / WebDriver** — rejected. It targets Edge WebDriver rather
  than CDP, and it would mean a second browser-automation API and a second set
  of helpers alongside the Playwright suite that already exists.
- **Running the whole UI suite against the built app** — rejected, per the
  decision recorded in the plan. Minutes per run against a real window, for
  coverage layer 1 already provides in seconds.
- **Deleting the fixtures once the database exists** — rejected outright by
  FR-015. They are layer 1's seed data, and they are what keeps layer 1 hermetic.

---

## Summary of decisions

| # | Question | Decision |
|---|---|---|
| 1 | Argon2id parameters | Argon2id v19, m=19 MiB, t=2, p=1, 16-byte salt, PHC string. Persisted per-user lockout is the real control, enforced in Rust |
| 2 | USB printing on Windows | Spooler raw passthrough (`OpenPrinterW` → `WritePrinter`, `pDatatype = "RAW"`) via the `windows` crate, behind a two-implementation transport trait with TCP:9100 |
| 3 | Consistent live backup | `rusqlite::backup::Backup`, one file per calendar date, triggered by a "is there one for today?" check at launch / shift close / nightly timer, failing soft |
| 4 | Test layer 2 | Playwright `connectOverCDP` to WebView2 on the built app, throwaway `POS_DATA_DIR`, four cases only. Layer 1 gets a new `src/lib/ipc.ts` boundary and an `addInitScript` mock |

No `NEEDS CLARIFICATION` items remain. Phase 1 is unblocked.
