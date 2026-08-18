# Implementation Plan: [FEATURE]

**Branch**: `[###-feature-name]` | **Date**: [DATE] | **Spec**: [link]
**Input**: Feature specification from `/specs/[###-feature-name]/spec.md`

**Note**: This template is filled in by the `/speckit-plan` command. See `.specify/templates/plan-template.md` for the execution workflow.

## Summary

[Extract from feature spec: primary requirement + technical approach from research]

## Technical Context

<!--
  ACTION REQUIRED: Replace the content in this section with the technical details
  for the project. The structure here is presented in advisory capacity to guide
  the iteration process.
-->

**Language/Version**: [e.g., Python 3.11, Swift 5.9, Rust 1.75 or NEEDS CLARIFICATION]  
**Primary Dependencies**: [e.g., FastAPI, UIKit, LLVM or NEEDS CLARIFICATION]  
**Storage**: [if applicable, e.g., PostgreSQL, CoreData, files or N/A]  
**Testing**: [e.g., pytest, XCTest, cargo test or NEEDS CLARIFICATION]  
**Target Platform**: [e.g., Linux server, iOS 15+, WASM or NEEDS CLARIFICATION]
**Project Type**: [e.g., library/cli/web-service/mobile-app/compiler/desktop-app or NEEDS CLARIFICATION]  
**Performance Goals**: [domain-specific, e.g., 1000 req/s, 10k lines/sec, 60 fps or NEEDS CLARIFICATION]  
**Constraints**: [domain-specific, e.g., <200ms p95, <100MB memory, offline-capable or NEEDS CLARIFICATION]  
**Scale/Scope**: [domain-specific, e.g., 10k users, 1M LOC, 50 screens or NEEDS CLARIFICATION]

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

Evaluate each gate against `.specify/memory/constitution.md` v1.1.0. Mark PASS,
FAIL, or N/A. Any FAIL must either be fixed in the plan or justified in
Complexity Tracking below.

| # | Gate | Status |
|---|------|--------|
| I | Offline-only; no network/telemetry dependency; single terminal, single SQLite file; `rusqlite` in Rust, domain-level commands across IPC, no SQL from the frontend | |
| II | All money as integer minor units; formatting only at presentation boundary | |
| III | `orders` / `order_items` / `payments` append-only; voids are new rows with actor + reason | |
| IV | `order_items` carries `name_at_sale`, `unit_price_at_sale`, `category_name_at_sale`; no financial joins to `items` | |
| V | `payments` many-to-one to `orders`; cash and bank reported separately | |
| VI | Every order bound to an open shift; bank payments excluded from drawer reconciliation | |
| VII | Argon2id PIN, rate-limited; admin/cashier roles; acting `user_id` on every financial mutation | |
| VIII | Order-level discounts only; over-threshold requires admin PIN; gross/discount/net reported separately | |
| IX | Single canvas renderer for preview and print; printing decoupled from and after commit | |
| X | RTL default; CSS logical properties only; bundled Arabic font; numerals LTR | |
| XI | Every screen assigned to a register. Till (XI-a): cards ≥ 90px, primary buttons ≥ 60px, on-screen keypad for every numeric input. Admin (XI-b): reference density permitted. Both: text label on every control, no clipping at 1366×768 and 1920×1080 | |
| XII | Images as files (filename in DB), WebP ≤ 400×400; no-image tile is a designed state | |
| XIII | UI work loads `frontend-design`; second pass critiques divergence from the `design-brief.md` reference; no hardcoded colour/size/radius/shadow/spacing; completion requires a written itemised comparison against the reference | |
| XIV | Unit tests written first for money/shift/state machine; Playwright screenshot critique; `pnpm build` + `cargo build` | |
| XV | Nightly backup retained 30 days; forward-only versioned migrations | |
| XVI | Contains nothing from the v1 out-of-scope list | |

## Project Structure

### Documentation (this feature)

```text
specs/[###-feature]/
├── plan.md              # This file (/speckit-plan command output)
├── research.md          # Phase 0 output (/speckit-plan command)
├── data-model.md        # Phase 1 output (/speckit-plan command)
├── quickstart.md        # Phase 1 output (/speckit-plan command)
├── contracts/           # Phase 1 output (/speckit-plan command)
└── tasks.md             # Phase 2 output (/speckit-tasks command - NOT created by /speckit-plan)
```

### Source Code (repository root)
<!--
  ACTION REQUIRED: Replace the placeholder tree below with the concrete layout
  for this feature. Delete unused options and expand the chosen structure with
  real paths (e.g., apps/admin, packages/something). The delivered plan must
  not include Option labels.
-->

```text
# [REMOVE IF UNUSED] Option 1: Single project (DEFAULT)
src/
├── models/
├── services/
├── cli/
└── lib/

tests/
├── contract/
├── integration/
└── unit/

# [REMOVE IF UNUSED] Option 2: Web application (when "frontend" + "backend" detected)
backend/
├── src/
│   ├── models/
│   ├── services/
│   └── api/
└── tests/

frontend/
├── src/
│   ├── components/
│   ├── pages/
│   └── services/
└── tests/

# [REMOVE IF UNUSED] Option 3: Mobile + API (when "iOS/Android" detected)
api/
└── [same as backend above]

ios/ or android/
└── [platform-specific structure: feature modules, UI flows, platform tests]
```

**Structure Decision**: [Document the selected structure and reference the real
directories captured above]

## Complexity Tracking

> **Fill ONLY if Constitution Check has violations that must be justified**

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| [e.g., 4th project] | [current need] | [why 3 projects insufficient] |
| [e.g., Repository pattern] | [specific problem] | [why direct DB access insufficient] |
