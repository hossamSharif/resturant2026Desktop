# Quickstart — Free Trial and Offline Activation

**Feature**: `004-trial-licensing`

## The blocker that precedes everything: the key

Nothing in this feature can be built or tested until a key exists.

```sh
# Generate one, once. 32 random bytes, hex.
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Put it in `.env` at the repository root — which `.gitignore` must cover **before
the file is created**, not after:

```
LICENCE_SECRET=<the hex string>
```

**Where this key lives is the whole security of the feature.** It belongs on the
vendor's machine and in the release build environment, and nowhere else. It is
never committed, never pasted into a message, and never sent to a shop. A shop
that has it can activate itself and every other install.

Debug builds fall back to a development key baked into `build.rs`, so
`cargo test` and `pnpm dev` work with no `.env` at all. **A release build with no
`LICENCE_SECRET` fails to compile.** That failure is deliberate: shipping the
development key would mean one publicly-derivable code activates every install in
the field.

## Producing an activation code

```sh
pnpm licence 4821-9077-3164
```

```
  Request:    4821-9077-3164
  Term:       1 year
  ACTIVATION: 6503-2918-7745
```

`--term 2`, `--term 5`, `--term 99` grant longer terms. The installed application
accepts any of the four without needing a new build, because it tries each and
takes the one that matches.

Reading a code back to a shop over the phone: the groups are four digits each,
and the code contains no letters, so there is no "S or 5" conversation.

## Driving the trial in development

`pnpm dev` runs against `src/lib/devIpc.ts`, whose licence handler starts at a
full trial. To reach an interesting state without selling twenty times, edit the
seeded licence state at the top of that file — it is one object.

Against a real database, the states are reachable by hand:

```sh
# Where the database lives
%APPDATA%\com.resturant2026.till\pos.db

# Spend the trial
sqlite3 pos.db "UPDATE licence SET trial_orders_used = 20;"

# One week from expiry
sqlite3 pos.db "UPDATE licence SET expires_on = date('now','+7 day');"

# Expired yesterday
sqlite3 pos.db "UPDATE licence SET expires_on = date('now','-1 day');"
```

Editing the database directly puts it **ahead of or behind the anchor**. Behind
is the interesting case: setting `trial_orders_used` back to 0 will not restore
the trial, because the anchor still says 20 and the merge takes the higher. That
is the feature working. To genuinely reset a development machine you must clear
both:

```sh
sqlite3 pos.db "UPDATE licence SET trial_orders_used = 0, term = 0, activated_at = NULL, expires_on = NULL, warned_at = NULL;"
reg delete "HKCU\Software\com.resturant2026.till" /f
```

## The checks

```sh
cargo test                       # derivations, transaction behaviour, anchor merge
pnpm test:unit
pnpm test:e2e                    # layer 1, mocked IPC
pnpm build                       # check:tokens, check:no-delete, eslint, tsc, vite
cargo build
```

Both build gates must pass before any task is marked complete (Article XIV).

## The one manual test that cannot be automated

Everything else has a test. This does not, and it is the one that proves the
feature:

1. Build and install. Sell twenty orders. Confirm the twenty-first is refused.
2. Note the request code. Run `pnpm licence <code>`. Enter the result. Confirm
   the till sells again and shows an expiry a year out.
3. **Delete `pos.db` entirely. Restart.** The activation must still hold. If the
   shop is back on a fresh trial, the anchor is not working and the feature is
   worthless.
4. Set the system clock back a year. Confirm the expiry date has not moved and
   the application has not locked.
5. Copy the whole `%APPDATA%\com.resturant2026.till` directory to a second
   machine. Confirm it shows a **different** request code and a fresh trial, and
   that the first machine's activation code is refused there.

Step 3 and step 5 are the two that fail silently if something is wrong, because
both look like success from the outside.

## Capturing the comparison

Article XIII closes each UI story with a written itemised comparison against
`design-brief.md`. The four screens are captured through the registry entries
added to `tests/e2e/helpers/screens.ts` — `licence-blocked`, `licence-activate`,
`licence-warning`, `settings-licence` — at both 1366x768 and 1920x1080, placed
beside the reference, and every difference in radius, shadow, spacing, type
weight and colour listed at `comparisons/story-N-comparison.md`. The story is
incomplete while that list is non-empty.

`specs/003-visual-redesign/exclusions.md` is frozen and governs feature 003. It
is not appended to and not consulted here.
