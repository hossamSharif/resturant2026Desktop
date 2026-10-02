# Release runbook — vendor only

How to produce and ship a Windows installer. Written so this is repeatable in a
year with nothing else remembered.

Shop-facing instructions are in [INSTALL.md](./INSTALL.md); do not send this
file to a shop.

---

## 0. The licence key — read this before building anything

`src-tauri/build.rs:52` compiles `LICENCE_SECRET` into the binary as
`POS_LICENCE_SECRET`, and `src-tauri/src/domain/licence.rs:108` reads it through
`env!`. Consequences, all permanent:

- **Every installer you ship is bound to whichever key was present at build
  time.** `scripts/licence-tool.mjs` must derive activation codes with that same
  key, forever, for every shop running that build.
- **Lose the key and no shop from that build can ever be activated again.** Not
  recoverable. Back it up offline — a password manager and a piece of paper.
- **Leak the key and every shop can activate itself.** It is never committed,
  never pasted into a message, never sent to a shop. See
  `specs/004-trial-licensing/research.md` R3 for why compiling it in is an
  accepted weakness rather than an oversight.

It lives in `.env` at the repository root (gitignored via `.env` / `.env.*` with
`!.env.example`) and in the GitHub `LICENCE_SECRET` repository secret. **Those
two values must be identical** — otherwise codes generated locally will be
refused by a CI-built installer, and the failure looks exactly like a typo in the
code.

Generate a key (once, ever):

```sh
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

A **release** build with no key found fails to compile, on purpose
(`build.rs:31`). A debug build falls back to the public development key so
`cargo test` and `pnpm dev` work on a clean checkout.

## 1. Build host prerequisites

One-time setup on the machine that builds releases:

- **Rust**, stable, MSVC toolchain — https://rustup.rs
- **Visual Studio Build Tools** with the "Desktop development with C++"
  workload. Required because `rusqlite` is `features = ["bundled"]`: SQLite is
  compiled from C source into the binary, so the shop's PC needs no system
  SQLite.
- **Node 22** and **pnpm 10.17.0** (`corepack enable`, or `npm i -g pnpm`)
- **WebView2** — present on Windows 11; needed to run the app locally.

## 2. Cut a release

Bump the version in **both** places — they must match:

- `src-tauri/tauri.conf.json` → `"version"`
- `src-tauri/Cargo.toml` → `version` under `[package]`

(`package.json` version is cosmetic; keep it in step anyway.)

Then either:

**Via CI (preferred).** Commit, then:

```sh
git tag v1.0.0
git push origin v1.0.0
```

`.github/workflows/release.yml` builds on `windows-latest` and creates a
**draft** release with the installer attached. Review it, then publish. The draft
is deliberate: a build carries the compiled-in key, so publishing is never a side
effect of a tag.

**Locally.**

```sh
pnpm install
pnpm tauri:build
```

Output:

```
src-tauri/target/release/bundle/nsis/resturant2026_1.0.0_x64-setup.exe
```

Expect **10-20 minutes** on a cold build. `[profile.release]` sets `lto = true`
and `codegen-units = 1`, which is slow and produces a small binary.

`pnpm build` runs as the `beforeBuildCommand`, so `check:tokens`,
`check:no-delete`, `eslint`, and `tsc -b` all gate the installer. A lint error
fails the release. That is intended — do not bypass it.

## 3. What the installer does

Configured in `src-tauri/tauri.conf.json` under `bundle`:

- `targets: ["nsis"]` — one `setup.exe`, no MSI.
- `webviewInstallMode: offlineInstaller` — the full WebView2 runtime is embedded,
  so installation works on a till with **no internet at all**. This is why the
  installer is roughly 210 MB. If it comes out around 10 MB, this setting did not
  take effect and the shop will need internet to install.
- `nsis.installMode: "currentUser"` — installs under `%LOCALAPPDATA%`, **no UAC
  prompt, no admin password**. Matches the app's own state, which is already
  per-user (`%APPDATA%` for the database, `HKCU` for the licence anchor).
- `languages: ["Arabic", "English"]` with a language selector.
- `licenseFile: ../THIRD-PARTY-LICENSES.md` — the licence page in the installer.

`identifier` is `com.resturant2026.till` and **must never change**.
`src-tauri/src/db/paths.rs:71` derives `%APPDATA%\com.resturant2026.till` from
it, and `src-tauri/src/db/anchor.rs` keys the HKCU licence anchor on it. Changing
it orphans every existing database and every activation in the field.

There is **no auto-updater**, and none may be added: Constitution Principle I
forbids any network call. Shops update by running a newer installer over the old
one.

## 4. Activating a shop

The shop reads you a twelve-digit request code off their till screen. On your
machine, with `.env` present:

```sh
pnpm licence 4821-9077-3164            # 1 year
pnpm licence 4821-9077-3164 --term 2   # 2 years
pnpm licence 4821-9077-3164 --term 5   # 5 years
pnpm licence 4821-9077-3164 --term 99  # perpetual
```

```
  Request:    4821-9077-3164
  Term:       1 year
  ACTIVATION: 6503-2918-7745
```

Read the activation code back. Digits only, four per group — there is no
"S or 5" conversation. The installed app tries all four terms and takes the one
that matches, so no new build is needed to grant a longer term.

The request code is derived from the machine (`HKLM\...\Cryptography\MachineGuid`,
`src-tauri/src/db/anchor.rs:159`), so **codes cannot be pre-generated** before the
shop's PC exists, and a code issued for one machine is refused on another.

## 5. Verifying a build before shipping it

Artefact checks, on the build machine:

- exactly one `.exe` under `src-tauri/target/release/bundle/nsis/`
- no `msi/` directory beside it
- size around 210 MB (measured: 209 MB for 1.0.0)

Then, **on a second PC or a clean Windows VM** — a machine that has ever run
`pnpm dev` proves nothing:

1. Install. No UAC prompt. Note the exact SmartScreen wording and confirm it
   matches `docs/INSTALL.md`.
2. Launch. The first-run wizard appears, migrations 001 and 002 apply, and
   `%APPDATA%\com.resturant2026.till\pos.db` is created.
3. Sell twenty orders. The twenty-first is refused and a request code is shown.
4. Generate the activation code for it and enter it. **If it is refused, the
   installer was built with a different `LICENCE_SECRET` than your `.env`** —
   check the GitHub secret. This is the check that catches a key mismatch before
   a shop does.
5. Delete `pos.db` and restart. The activation must still hold, via the HKCU
   anchor. If the till is back on a fresh trial, stop — do not ship.

Steps 3-5 are the manual checks from
`specs/004-trial-licensing/quickstart.md`. Steps 4 and 5 fail silently: both look
like success from the outside.

## 6. Code signing — not done yet

Installers are currently **unsigned**, which is why `docs/INSTALL.md` walks the
shop through "More info → Run anyway". This is the single most common reason a
non-technical user abandons an install.

With an OV/EV code-signing certificate installed on the build host, add to
`bundle.windows` in `tauri.conf.json`:

```json
"certificateThumbprint": "<thumbprint, no spaces>",
"digestAlgorithm": "sha256",
"timestampUrl": "http://timestamp.digicert.com"
```

For a cloud HSM or Azure Trusted Signing, use `"signCommand"` instead. In CI the
certificate would come from a repository secret, the same way `LICENCE_SECRET`
does. Once signed, delete the SmartScreen section from `docs/INSTALL.md`.

## 7. Known gaps

- `src-tauri/icons/icon.ico` is a ~1 KB placeholder and the Tauri icon set is
  incomplete. With a 1024x1024 PNG logo, `pnpm tauri icon path/to/logo.png`
  regenerates the whole set in place. Cosmetic; does not block a release.
- `productName` is `resturant2026` (the misspelling is deliberate at this point —
  it is what shops will already have installed). It is the Start-menu name and
  the install folder.
