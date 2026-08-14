# Constitution — Restaurant POS

Non-negotiable principles. Every `/speckit.plan`, `/speckit.tasks`, and
`/speckit.implement` run is checked against this document. A plan that
violates any principle here is rejected and rewritten, not negotiated.

---

## I. Deployment shape

- Single cashier terminal. One machine, one process, one database file.
- Tauri v2 desktop app. React + TypeScript frontend, Rust native layer.
- Target: Windows 10/11 64-bit. WebView2 is the runtime webview.
- SQLite via `tauri-plugin-sql` (sqlite feature), WAL mode,
  `synchronous = FULL`.
- The app must function with no network connection, permanently. No
  feature may depend on internet access. No telemetry, no remote calls.

## II. Money

- All monetary values are stored as **integers in minor units**. Never
  float, never decimal-as-string. A price of 1,500 SDG is stored `1500`.
- Formatting to a display string happens only at the presentation
  boundary, never in the data layer.
- Every arithmetic operation on money happens in integer space. Percent
  discounts round half-up to the nearest minor unit, and the rounded
  result is what is stored.

## III. Sales records are append-only

- Rows in `orders`, `order_items`, and `payments` are never UPDATEd to
  change financial meaning, and never DELETEd.
- A void or refund is a new row referencing the original.
- Every void records `voided_by_user_id`, `voided_at`, and a reason.
- Reports exclude voided rows by filtering, never by deletion.

## IV. Price and name snapshots

- `order_items` stores `item_id` **plus** `name_at_sale`,
  `unit_price_at_sale`, and `category_name_at_sale`.
- Reports and receipts read the snapshot columns. Joining to `items` for
  a name or price in any financial context is a defect.
- Changing a menu price must never alter a historical invoice.

## V. Payments

- `payments` is a separate table with a many-to-one relation to `orders`.
  Even though v1 records one payment per order, the schema must allow
  several from day one.
- `method` is `'cash'` or `'bank'`. A bank payment requires a
  `bank_account_id` and a `reference_no`.
- Payments are confirmed at the moment of entry. There is no pending
  state in v1. A `verified_at` nullable column exists in the schema,
  unused, so verification can be added later without a migration.
- Cash and bank totals are tracked and reported as separate figures
  everywhere. They are never summed into a single "revenue" number
  without both components also being shown.

## VI. Shifts

- Every order belongs to exactly one shift. An order cannot be created
  when no shift is open.
- A shift records an opening float, a closing counted cash amount, the
  opening and closing user, and timestamps.
- Expected cash = opening float + cash sales − cash refunds − payouts.
  Variance = counted − expected.
- **Bank payments never enter the cash drawer reconciliation.**
- A shift cannot be closed while any order on it is unpaid.
- Two shifts cannot be open simultaneously on the terminal.

## VII. Users and authorization

- Authentication is a 4–6 digit PIN, hashed with Argon2id. PINs are
  never stored or logged in plaintext.
- PIN entry is rate-limited: 5 failed attempts locks the user for 60
  seconds.
- Two roles: `admin` and `cashier`. Admin manages users, items,
  categories, bank accounts, and settings, and sees all reports. Cashier
  operates the till and sees only their own shift report.
- Every financial mutation records the acting `user_id`.

## VIII. Discounts

- Order-level only in v1. No line-level discounts.
- Stored as `discount_type` ('percent' | 'amount'), `discount_value`,
  and the resolved `discount_amount` in minor units.
- A discount exceeding the configured threshold requires an admin PIN
  entered at the point of application. The cashier cannot self-authorize.
- Every discount records `discount_applied_by_user_id`.
- Reports show gross sales, total discounts, and net sales as three
  distinct lines.

## IX. Printing

- One canvas renderer is the single source of truth for both the
  on-screen preview and the printed output. The preview displays the
  same bitmap that will be sent to the printer, scaled up. Divergence
  between preview and print is structurally impossible.
- Receipts render to an offscreen canvas at the printer's exact dot
  width (576 for 80mm, 384 for 58mm — a setting, not a constant),
  threshold to 1-bit monochrome, and transmit as ESC/POS raster
  (`GS v 0`) from the Rust layer.
- Arabic text is rendered by the browser text engine to the canvas.
  ESC/POS text mode and printer codepages are never relied upon for
  Arabic.
- **Printing is decoupled from the sale.** The order and its payment are
  committed to the database first. The print job is queued after commit.
  A printer failure surfaces a retry banner and never rolls back,
  blocks, or delays a transaction.
- Preview is never mandatory in the payment flow. It is reachable from
  order history, alongside reprint.

## X. Arabic and RTL

- Arabic is the primary language. RTL is the default direction, set on
  the document root.
- CSS uses logical properties exclusively: `margin-inline-start`,
  `padding-inline-end`, `inset-inline`. Physical `left`/`right`
  properties are a defect.
- Numeric values, currency amounts, times, and reference numbers render
  LTR within the RTL layout.
- The Arabic font is bundled with the app, never inherited from the
  operating system.

## XI. Touch-first interface

- Item cards: minimum 90px on the shorter side. Primary action buttons:
  minimum 60px height. The 44px web guideline is insufficient here.
- An on-screen numeric keypad is available for every numeric input.
  Physical keyboard presence is never assumed.
- The change-due figure is the largest text on the payment screen.

## XII. Images

- Item images are stored as files in the app data directory. The
  database stores a filename only. Blobs and base64 in SQLite are a
  defect.
- Images are resized on upload to max 400×400 and encoded as WebP.
- Every item grid tile must be fully legible and usable with no image.
  The fallback is a category-coloured tile with the item name set large,
  designed as a first-class state — not a broken-image placeholder.

## XIII. Design quality

- Any task that creates or reshapes UI **must** load the
  `frontend-design` skill before writing code, and must follow its
  two-pass process: produce a token plan (palette, type, layout,
  signature), critique it against the brief for genericness, revise,
  then build to the revised plan.
- `design-brief.md` in the repo root is the binding brief. Colour and
  type decisions derive from the agreed token plan, not from ad-hoc
  choices during implementation.
- Tailwind's default palette and default type scale are not the design.
  Tokens are defined once and referenced.
- Quality floor, always: visible keyboard focus, `prefers-reduced-motion`
  respected, no layout shift on data load.

## XIV. Testing

- Playwright runs against the Vite dev server with Tauri `invoke` mocked.
  This is the primary UI verification loop. Project matrix: `chromium`
  only — it matches WebView2 on the target machine.
- Every UI task ends with the agent taking a Playwright screenshot and
  critiquing it against the design brief before reporting the task done.
- Money arithmetic, shift reconciliation, and the order state machine
  have unit tests. These are written before the implementation.
- Rust commands have `cargo test` coverage for the printing byte
  encoding and the database layer.
- `pnpm build` and `cargo build` must both pass before any task is
  marked complete.

## XV. Data safety

- Nightly SQLite backup via the online backup API to a second directory,
  retaining 30 days.
- The backup path is configurable so it can point at removable media.
- A restore procedure is documented and verified before client handover.
- Schema migrations are versioned files, applied on startup, forward-only.

## XVI. Out of scope for v1

Explicitly excluded. A plan that includes any of these is rejected:
tables and floor plan, customer accounts, inventory depletion, kitchen
display screen, multi-terminal or LAN access, cloud sync, loyalty,
online ordering, supplier or purchasing records, split payments in the
UI (schema only), line-level discounts, payment verification workflow.