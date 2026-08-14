# Quickstart — Design System & Till Screen Shell

**Feature**: `001-design-system-till-shell`

## Prerequisites

- Node 20+ and **pnpm** (the package manager is fixed by the constitution;
  `npm` and `yarn` are not used).
- Rust toolchain + the Tauri v2 prerequisites, for `cargo build` only. The
  Tauri window is **not** the verification target for this feature — the shell
  exists so it compiles from the first commit, and nothing more.

```powershell
pnpm install
```

## Run the till screen

```powershell
pnpm dev
```

Vite serves on **http://localhost:1420**. Development and verification for this
feature run against this URL, not the Tauri window.

Nothing persists. Reloading returns an empty order — that is the designed
behaviour, not a bug (spec Assumptions).

## Tests

```powershell
pnpm test           # Vitest — formatSDG and the order reducer
pnpm test:e2e       # Playwright — chromium only, both viewports
pnpm test:e2e --ui  # Playwright UI mode, for working on a single spec
```

Playwright's `webServer` starts `pnpm dev` itself; do not start it separately.
Two viewport projects run every spec: **1366×768** and **1920×1080**. Chromium
only — it matches WebView2 on the target machine (Constitution Principle XIV).

Unit tests for `formatSDG` and the order reducer are written **before** their
implementations (Constitution Principle XIV, Development Workflow gate 1).

## The token check

```powershell
pnpm check:tokens
```

Fails on any hex colour, `px` literal, or `rem` literal found in `src/**`
outside `src/styles/theme.css`. This is what makes SC-002's "zero hardcoded
values" a verifiable claim rather than an intention.

If it fails, the fix is to **add a token to `theme.css`** and reference it. It
is never to add an allowlist entry — the allowlist is empty by design.

ESLint carries the other two mechanical rules: no Tailwind arbitrary values
(`text-[14px]`, `bg-[#fff]`), and no physical-direction utilities or properties
(`ml-`, `pr-`, `left-`, `text-left`). FR-011 treats a physical property as a
defect; the linter is what catches it.

## Build — the gate before any task is complete

```powershell
pnpm build     # check:tokens && eslint && tsc -b && vite build
cargo build --manifest-path src-tauri/Cargo.toml
```

Both must pass (Constitution Principle XIV, Development Workflow gate 4).

## Where things live

```
src/styles/theme.css     every token, defined once (@theme). The single source of truth.
src/lib/money.ts         formatSDG — the only money formatter.
src/lib/orderReducer.ts  the whole of the order + payment state.
src/components/Amount.tsx the only component that renders a money figure.
src/fixtures/menu.ts     8 categories, real Arabic items, plausible SDG prices.
src/assets/fonts/        3 self-hosted woff2 subsets + each family's OFL.txt.
scripts/check-tokens.mjs the FR-007 enforcement grep.
tests/e2e/               Playwright specs.
```

## Two rules that are easy to break by accident

1. **Never format an amount in a component.** Call `<Amount minor={…} />`.
   `formatSDG` is the only formatter, and it is the presentation boundary
   Constitution Principle II describes.
2. **Never write a physical direction.** `margin-inline-start`, not
   `margin-left`. The layout is RTL from the root; a physical property is a
   defect that will surface as a mirrored bug nobody can reproduce.

## The design gate

`design-plan.md` in this directory carries a **hard stop**. No component code —
not `theme.css`, not a single `.tsx` — may be written until that plan has been
produced, critiqued in writing for genericness, revised, and **approved by a
human** (FR-009, SC-013, Constitution Principle XIII). Check its status header
before starting any implementation task.
