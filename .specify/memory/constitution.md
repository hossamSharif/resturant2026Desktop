<!--
SYNC IMPACT REPORT
==================
Version change: 1.1.0 → 1.2.0
Rationale: MINOR, as directed by the amendment request. Two articles are
replaced. Article XI splits one sizing rule into two registers — the till
register restates v1.1.0's rules verbatim, so nothing already built under XI is
invalidated; the admin register is added guidance. Article XIII keeps the
`frontend-design` two-pass requirement and the quality floor, and changes the
second pass's criterion from genericness to reference divergence, tightening
verification into a written comparison. No principle is removed, and no
compliant existing artifact becomes non-compliant.

Driver: feature 003, the reference-led redesign. It is presentation-only and
adds no capability, so Article XVI's exclusions are untouched.

Modified principles:
  XI.  Touch-First Interface → XI. Two Interface Registers
       (till register XI-a preserves the prior rules; admin register XI-b added;
        text-label rule and 1366×768 / 1920×1080 fit made explicit for both)
  XIII. Design Quality → XIII. Design Fidelity
       (critique criterion changed from genericness to reference divergence;
        written itemised comparison replaces screenshot critique as the
        completion bar; hardcoded-value prohibition made explicit)

Unchanged: Articles I–X, XII, XIV–XVI, including Article XVI's exclusions, and
the Additional Constraints, Development Workflow, and Governance sections apart
from the gate wording noted below.

Added sections: none
Removed sections: none

Templates requiring updates:
  ✅ .specify/templates/plan-template.md   — XI gate split per register;
                                             XIII gate reworded to fidelity
  ✅ .specify/templates/tasks-template.md  — XIII pre/post task wording; the
                                             touch-target audit task scoped to
                                             the till register
  ✅ .specify/templates/spec-template.md   — reviewed; no change required
                                             (technology-agnostic by design)
  ✅ design-brief.md (repo root)           — already carries the reference and
                                             the written-comparison rule
  ✅ CLAUDE.md                             — Principle XIII reference remains
                                             accurate under the new title

Follow-up TODOs: none.

--------------------------------------------------------------------------
PRIOR REPORT — v1.1.0
==================
Version change: 1.0.0 → 1.1.0
Rationale: MINOR. Principle I's data access mechanism is redefined from
`tauri-plugin-sql` to `rusqlite` inside the Rust layer, and a new rule is added
requiring the frontend to call domain-level commands rather than issue SQL. No
principle is removed and nothing already built is invalidated — feature 001 has
no database — so this is materially expanded guidance, not a breaking change.

Driver: feature 002 (`specs/002-pos-core-operations`). FR-058 requires the
order, its lines, its discount, and its payment to commit in one atomic
transaction, with FR-059 assigning the order number inside that same
transaction. Orchestrating a multi-statement transaction from JavaScript across
the IPC boundary means a crashed or reloaded webview can strand an open
transaction. FR-029's Argon2id hashing belongs in Rust regardless. Raising this
as an amendment rather than deviating silently is what the Governance section
requires.

Modified principles:
  I. Deployment Shape — SQLite access mechanism redefined; new rule added that
     the frontend calls domain-level Tauri commands and never issues SQL

Modified sections:
  Additional Constraints — Storage line updated to match Principle I

Added sections: none
Removed sections: none

Templates requiring updates:
  ✅ .specify/templates/plan-template.md   — Gate I wording extended
  ✅ .specify/templates/tasks-template.md  — reviewed; no change required
  ✅ .specify/templates/spec-template.md   — reviewed; no change required
                                             (technology-agnostic by design)

Follow-up TODOs: none.

--------------------------------------------------------------------------
PRIOR REPORT — v1.0.0
==================
Version change: TEMPLATE (unversioned) → 1.0.0
Rationale: Initial ratification. Template placeholders replaced with the 16
concrete principles supplied in docs/consistution.md. MAJOR bump to 1.0.0 is
the standard initial-adoption baseline, not a breaking change.

Modified principles:
  [PRINCIPLE_1_NAME] → I. Deployment Shape
  [PRINCIPLE_2_NAME] → II. Money
  [PRINCIPLE_3_NAME] → III. Sales Records Are Append-Only
  [PRINCIPLE_4_NAME] → IV. Price and Name Snapshots
  [PRINCIPLE_5_NAME] → V. Payments
  (new)              → VI. Shifts
  (new)              → VII. Users and Authorization
  (new)              → VIII. Discounts
  (new)              → IX. Printing
  (new)              → X. Arabic and RTL
  (new)              → XI. Touch-First Interface
  (new)              → XII. Images
  (new)              → XIII. Design Quality
  (new)              → XIV. Testing
  (new)              → XV. Data Safety
  (new)              → XVI. Out of Scope for v1

Added sections:
  - Core Principles (16 principles, up from the template's 5 slots)
  - Additional Constraints (technology stack, non-negotiable)
  - Development Workflow (quality gates per task)
  - Governance

Removed sections: none (all template placeholder sections were filled)

Templates requiring updates:
  ✅ .specify/templates/plan-template.md   — Constitution Check gates filled in
  ✅ .specify/templates/tasks-template.md  — principle-driven task types added
  ✅ .specify/templates/spec-template.md   — reviewed; no change required
                                             (technology-agnostic by design)
  ⚠  design-brief.md (repo root)          — referenced by Principle XIII,
                                             not yet present in the repo
  ⚠  CLAUDE.md                             — currently defers to "the current
                                             plan"; consider pointing it at this
                                             constitution

Follow-up TODOs: none. All bracket tokens resolved.
-->

# Restaurant POS Constitution

Non-negotiable principles. Every `/speckit-plan`, `/speckit-tasks`, and
`/speckit-implement` run is checked against this document. A plan that violates
any principle here is rejected and rewritten, not negotiated.

## Core Principles

### I. Deployment Shape

- Single cashier terminal. One machine, one process, one database file.
- Tauri v2 desktop app. React + TypeScript frontend, Rust native layer.
- Target: Windows 10/11 64-bit. WebView2 is the runtime webview.
- SQLite via **`rusqlite` inside the Rust layer**, WAL mode,
  `synchronous = FULL`. The connection is owned by Rust and is never exposed to
  the webview.
- The frontend MUST call **domain-level Tauri commands** — `commit_order`,
  `open_shift`, `close_shift`, `void_order`, `record_payout`,
  `authorize_admin`, and their peers. It MUST NOT issue SQL, and no command
  taking an arbitrary SQL string MUST exist. Every transaction opens and closes
  inside a single Rust command.
- The app MUST function with no network connection, permanently. No feature may
  depend on internet access. No telemetry, no remote calls.

**Rationale**: The deployment target is a single till in a venue with unreliable
connectivity. Any dependency on a network is a dependency on the till failing.

A multi-statement transaction driven from JavaScript across the IPC boundary can
be stranded open by a crashed or reloaded webview, which is unacceptable for a
sales ledger. Keeping the transaction boundary inside one Rust call makes atomic
commit structural rather than a discipline the frontend has to maintain, and it
puts PIN hashing on the side of the boundary where it belongs.

### II. Money

- All monetary values are stored as **integers in minor units**. Never float,
  never decimal-as-string. A price of 1,500 SDG is stored `1500`.
- Formatting to a display string happens only at the presentation boundary,
  never in the data layer.
- Every arithmetic operation on money happens in integer space. Percent
  discounts round half-up to the nearest minor unit, and the rounded result is
  what is stored.

**Rationale**: Floating-point money produces reconciliation variances that
cannot be explained to a client. Integer minor units make every total exactly
reproducible.

### III. Sales Records Are Append-Only

- Rows in `orders`, `order_items`, and `payments` are never UPDATEd to change
  financial meaning, and never DELETEd.
- A void or refund is a new row referencing the original.
- Every void records `voided_by_user_id`, `voided_at`, and a reason.
- Reports exclude voided rows by filtering, never by deletion.

**Rationale**: The sales ledger is the audit trail. A destroyed row is a
destroyed audit trail.

### IV. Price and Name Snapshots

- `order_items` stores `item_id` **plus** `name_at_sale`, `unit_price_at_sale`,
  and `category_name_at_sale`.
- Reports and receipts read the snapshot columns. Joining to `items` for a name
  or price in any financial context is a defect.
- Changing a menu price MUST never alter a historical invoice.

### V. Payments

- `payments` is a separate table with a many-to-one relation to `orders`. Even
  though v1 records one payment per order, the schema MUST allow several from
  day one.
- `method` is `'cash'` or `'bank'`. A bank payment requires a `bank_account_id`
  and a `reference_no`.
- Payments are confirmed at the moment of entry. There is no pending state in
  v1. A `verified_at` nullable column exists in the schema, unused, so
  verification can be added later without a migration.
- Cash and bank totals are tracked and reported as separate figures everywhere.
  They are never summed into a single "revenue" number without both components
  also being shown.

### VI. Shifts

- Every order belongs to exactly one shift. An order cannot be created when no
  shift is open.
- A shift records an opening float, a closing counted cash amount, the opening
  and closing user, and timestamps.
- Expected cash = opening float + cash sales − cash refunds − payouts.
  Variance = counted − expected.
- **Bank payments never enter the cash drawer reconciliation.**
- A shift cannot be closed while any order on it is unpaid.
- Two shifts cannot be open simultaneously on the terminal.

### VII. Users and Authorization

- Authentication is a 4–6 digit PIN, hashed with Argon2id. PINs are never stored
  or logged in plaintext.
- PIN entry is rate-limited: 5 failed attempts locks the user for 60 seconds.
- Two roles: `admin` and `cashier`. Admin manages users, items, categories, bank
  accounts, and settings, and sees all reports. Cashier operates the till and
  sees only their own shift report.
- Every financial mutation records the acting `user_id`.

### VIII. Discounts

- Order-level only in v1. No line-level discounts.
- Stored as `discount_type` ('percent' | 'amount'), `discount_value`, and the
  resolved `discount_amount` in minor units.
- A discount exceeding the configured threshold requires an admin PIN entered at
  the point of application. The cashier cannot self-authorize.
- Every discount records `discount_applied_by_user_id`.
- Reports show gross sales, total discounts, and net sales as three distinct
  lines.

### IX. Printing

- One canvas renderer is the single source of truth for both the on-screen
  preview and the printed output. The preview displays the same bitmap that will
  be sent to the printer, scaled up. Divergence between preview and print is
  structurally impossible.
- Receipts render to an offscreen canvas at the printer's exact dot width (576
  for 80mm, 384 for 58mm — a setting, not a constant), threshold to 1-bit
  monochrome, and transmit as ESC/POS raster (`GS v 0`) from the Rust layer.
- Arabic text is rendered by the browser text engine to the canvas. ESC/POS text
  mode and printer codepages are never relied upon for Arabic.
- **Printing is decoupled from the sale.** The order and its payment are
  committed to the database first. The print job is queued after commit. A
  printer failure surfaces a retry banner and never rolls back, blocks, or
  delays a transaction.
- Preview is never mandatory in the payment flow. It is reachable from order
  history, alongside reprint.

### X. Arabic and RTL

- Arabic is the primary language. RTL is the default direction, set on the
  document root.
- CSS uses logical properties exclusively: `margin-inline-start`,
  `padding-inline-end`, `inset-inline`. Physical `left`/`right` properties are a
  defect.
- Numeric values, currency amounts, times, and reference numbers render LTR
  within the RTL layout.
- The Arabic font is bundled with the app, never inherited from the operating
  system.

### XI. Two Interface Registers

Every screen belongs to exactly one register. The registers share identical
colour, radius, shadow, and type tokens. They differ only in size and density.

**XI-a. Till register** — the till screen, payment, order history, shift open
and close, payout, PIN entry, and every modal reached during service.

- Item cards: minimum 90px on the shorter side.
- Primary action buttons: minimum 60px height.
- An on-screen numeric keypad is available for every numeric input. Physical
  keyboard presence is never assumed.
- The change-due figure is the largest text on the payment screen.
- The reference's density is explicitly NOT applied here.

**XI-b. Admin register** — category, item, user, and bank account management,
settings, and the three reports.

- The reference's density applies directly. Compact cards, ~40px buttons, and
  dense tables are permitted.
- Mouse and keyboard MAY be assumed.

A screen in doubt is a till screen.

Unchanged for both registers: every interactive control carries a text label,
icon-only controls are a defect, and every screen holds without clipping at
1366×768 and 1920×1080.

**Rationale**: A touch till and a mouse-driven administrative screen cannot
share a density. One sizing rule applied to the whole application either
starves the till of touch targets or bloats the admin screens past the
reference.

### XII. Images

- Item images are stored as files in the app data directory. The database stores
  a filename only. Blobs and base64 in SQLite are a defect.
- Images are resized on upload to max 400×400 and encoded as WebP.
- Every item grid tile MUST be fully legible and usable with no image. The
  fallback is a category-coloured tile with the item name set large, designed as
  a first-class state — not a broken-image placeholder.

### XIII. Design Fidelity

- `design-brief.md` in the repository root is binding. It carries a visual
  reference, and **fidelity to that reference is the standard**.
- Any task creating or reshaping UI **MUST** load the `frontend-design` skill
  before writing code. Its two-pass process applies with the second pass
  changed: critique for **divergence from the reference**, not for genericness.
  Generic is no longer a defect; differing from the reference is.
- Tokens are defined once and referenced. No screen introduces a hardcoded
  colour, font size, radius, shadow, or spacing value.
- Verification is a **written comparison**: capture the screen, place it beside
  the reference, and list the specific differences in radius, shadow, spacing,
  type weight, and colour. A UI task is not complete while that list is
  non-empty. "Looks good" is not a verification.
- Quality floor, unchanged: visible keyboard focus, `prefers-reduced-motion`
  respected, no layout shift on data load.

**Rationale**: Feature 003 supplies a reference, so the agent no longer invents
a visual direction. Inventing one when a reference exists produces drift, and
drift is not detectable by a subjective critique — only by an itemised
comparison.

### XIV. Testing

- Playwright runs against the Vite dev server with Tauri `invoke` mocked. This is
  the primary UI verification loop. Project matrix: `chromium` only — it matches
  WebView2 on the target machine.
- Every UI task ends with the agent taking a Playwright screenshot and critiquing
  it against the design brief before reporting the task done.
- Money arithmetic, shift reconciliation, and the order state machine have unit
  tests. These are written before the implementation.
- Rust commands have `cargo test` coverage for the printing byte encoding and the
  database layer.
- `pnpm build` and `cargo build` MUST both pass before any task is marked
  complete.

### XV. Data Safety

- Nightly SQLite backup via the online backup API to a second directory,
  retaining 30 days.
- The backup path is configurable so it can point at removable media.
- A restore procedure is documented and verified before client handover.
- Schema migrations are versioned files, applied on startup, forward-only.

### XVI. Out of Scope for v1

Explicitly excluded. A plan that includes any of these is rejected: tables and
floor plan, customer accounts, inventory depletion, kitchen display screen,
multi-terminal or LAN access, cloud sync, loyalty, online ordering, supplier or
purchasing records, split payments in the UI (schema only), line-level
discounts, payment verification workflow.

## Additional Constraints

The stack is fixed by Principle I and is not a per-feature decision:

- **Runtime**: Tauri v2 on Windows 10/11 64-bit, WebView2 webview.
- **Frontend**: React + TypeScript, Vite, Tailwind (tokens only — see XIII).
- **Native**: Rust, for printing (ESC/POS), database access, and file I/O.
- **Storage**: SQLite via `rusqlite` in the Rust layer, WAL mode,
  `synchronous = FULL`. Domain-level commands only across IPC; no SQL from the
  frontend.
- **Package manager**: pnpm.
- **Tests**: Playwright (chromium), Vitest for TS units, `cargo test` for Rust.

A plan proposing a different framework, database, or package manager is rejected
unless this constitution is amended first.

## Development Workflow

Every task carries these gates. A task is not complete until all applicable
gates pass:

1. **Pre-implementation**: unit tests exist and fail for money arithmetic, shift
   reconciliation, and order state machine work (XIV).
2. **Pre-implementation, UI tasks**: `frontend-design` skill loaded, token plan
   produced, critiqued, and revised (XIII).
3. **Post-implementation, UI tasks**: Playwright screenshot taken and critiqued
   against `design-brief.md` (XIV).
4. **Post-implementation, always**: `pnpm build` and `cargo build` both pass
   (XIV).
5. **Schema changes**: delivered as a new forward-only versioned migration file,
   never as an edit to an applied migration (XV).

## Governance

This constitution supersedes all other practices, plans, and conventions in this
repository. Where a plan, spec, task list, or existing code conflicts with it,
this document wins and the other artifact is corrected.

**Compliance review**: `/speckit-plan` MUST evaluate its Constitution Check gate
against every principle above before Phase 0 research and again after Phase 1
design. `/speckit-tasks` MUST carry the Development Workflow gates into the
generated task list. `/speckit-implement` MUST NOT mark a task complete with a
failing gate.

**Complexity justification**: a deviation is permitted only when recorded in the
plan's Complexity Tracking table with the principle violated, the concrete need,
and why the compliant alternative was rejected. An empty justification is a
rejection.

**Amendment procedure**: amendments are made by editing this file via
`/speckit-constitution`, never by side agreement in a plan or task. Each
amendment records a version bump and a Sync Impact Report, and propagates to
`.specify/templates/*` in the same change.

**Versioning policy**: semantic versioning of governance.
MAJOR — a principle is removed or redefined in a backward-incompatible way.
MINOR — a principle or section is added, or guidance is materially expanded.
PATCH — clarifications, wording, and typo fixes with no change in meaning.

**Version**: 1.2.0 | **Ratified**: 2026-08-14 | **Last Amended**: 2026-08-18
