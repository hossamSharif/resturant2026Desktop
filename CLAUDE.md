<!-- SPECKIT START -->
For additional context about technologies to be used, project structure,
shell commands, and other important information, read the current plan:
`specs/002-pos-core-operations/plan.md`

Supporting artifacts for the active feature:

- `specs/002-pos-core-operations/research.md` — Argon2id parameters, the Windows
  raw-print path, the SQLite online backup API, and WebView2 CDP for test layer 2
- `specs/002-pos-core-operations/data-model.md` — the full schema built in
  migration 001, and the six decisions the requirements force
- `specs/002-pos-core-operations/contracts/commands.md` — the whole IPC surface.
  Domain-level commands only; **no command takes an SQL string**
- `specs/002-pos-core-operations/design-plan-002.md` — **three Principle XIII
  gates**, one per batched design pass (administrative list-and-form; modal and
  interruption; report presentation). No component code for a pass may be
  written until that pass's status line reads APPROVED
- `specs/002-pos-core-operations/quickstart.md` — dev, both test layers, the
  check scripts, and the documented restore procedure

Three rules that are easy to break and are enforced mechanically:

- Money goes through `formatSDG` / `<Amount>` only. One minor unit is one whole
  pound (FR-093a) — corrected from feature 001's piastre in Story 1.
- Logical directional properties only; ESLint fails the build on a physical one.
- `@tauri-apps/api` is imported by `src/lib/ipc.ts` and nothing else.

Feature 001 (`specs/001-design-system-till-shell/`) is complete. Its
`contracts/tokens.md` remains the binding token surface, and its
`design-plan.md` revision 2 is the approved visual system.

`.specify/memory/constitution.md` v1.1.0 governs, and `design-brief.md` in the
repository root — including its 2026-08-15 amendment — is the binding design
brief.
<!-- SPECKIT END -->
