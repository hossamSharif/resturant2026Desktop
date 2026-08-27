# Research — Free Trial and Offline Activation

**Feature**: `004-trial-licensing`
**Phase**: 0
**Governing**: Constitution v1.2.0, Principles I, III, VII, XI, XIII, XIV, XV

Five questions had to be settled before the shape of this feature could be
fixed. Each is answered here with the alternative that was rejected and why.

---

## R1. The original design cannot be built, and would not work if it could

The feature was described as: the application generates a random number, emails
it to the vendor, and compares it against what the operator types.

**Two independent objections.**

The first is constitutional. Principle I states that the application "MUST
function with no network connection, **permanently**. No feature may depend on
internet access. No telemetry, no remote calls." Feature 002 restates this as
FR-100 and proves it as SC-030. An application that sends an email is an
application with a network dependency, and the only route to building it is a
constitutional amendment — a MAJOR version bump removing a founding principle,
for a licensing convenience. That is not a trade worth making.

The second objection would stand even without Principle I. If the application
rolls the number and later checks the same number, the correct answer must be
stored on the machine between those two moments. It would sit in `pos.db`, in a
table any SQLite browser opens. The lock would consist of the operator not
thinking to look. It also could not be machine-bound, so one leaked number would
activate every install anywhere.

**Decision**: invert the exchange. The application derives a request code it can
recompute at will and displays it. The vendor holds the key that turns a request
code into an activation code. The application verifies by recomputation. Nothing
is stored that an attacker could read to self-activate, and nothing crosses the
network.

**What happens to the "open the WiFi" step**: it survives, addressed to the
right device. The shop needs an internet connection to send a WhatsApp message
or an email *from their phone*. The application does not, and the copy on the
licence surface says so explicitly rather than leaving the operator to guess
that the machine is about to dial out.

---

## R2. Deriving the codes

**Chosen construction.**

```
install_id   = UUID v4, generated once when migration 002 is applied
machine_guid = HKLM\SOFTWARE\Microsoft\Cryptography\MachineGuid, read only
machine_key  = SHA256(install_id || machine_guid)

request      = SHA256(machine_key || term_u32_le)[0..6] mod 10^12   → 12 digits
activation   = HMAC-SHA256(KEY, request_digits || ":" || years)[0..6] mod 10^12
```

**Why `machine_guid` is in the mix.** `install_id` alone travels with the data
directory. Copying `%APPDATA%\com.resturant2026.till` to a second machine would
carry a valid activation with it. `MachineGuid` is written by Windows at
installation and does not survive that copy, so the derived `machine_key`
differs and the copied activation fails to verify. The second machine falls back
to a fresh trial rather than locking, because a shop that legitimately replaced
its hardware should meet a request code, not a dead end.

**Why a term number is in the request.** Without it, the request code would be
constant for the life of the machine, and last year's activation code would
still verify. `term` starts at 0 and increments on every accepted activation, so
each renewal presents a different request and retires every code issued before
it. This is what makes FR-026 true.

**Why the term length is carried by the code rather than assumed.**
Verification computes a candidate for each supported term — one, two, five, and
ninety-nine years — and compares. Whichever matches *is* the term granted. The
alternative, assuming one year, would mean an installed application could never
be sold a longer term without shipping a new binary. This costs four HMAC
computations per attempt and buys the vendor a pricing decision they have not
had to make yet.

**Why twelve digits.** Article XI requires an on-screen keypad for every numeric
input on a till screen, and the application's `NumberWell` is read-only by
construction for that reason (`src/components/FormKit.tsx:296-321`). Digits let
the existing keypad serve with no new component. Twelve digits is 10^12, which
is also the practical ceiling for a code read aloud over a phone line in Arabic.
An alphanumeric code of equivalent strength would be shorter but would require a
new on-screen alphanumeric keypad, and would introduce the 0/O and 1/I confusion
into every support call.

**Why 10^12 is enough.** Guessing is bounded by rate limiting, not by the
keyspace: five wrong attempts lock entry for sixty seconds, mirroring the PIN
policy in Article VII (`src-tauri/src/auth.rs`). At that rate an exhaustive
search of 10^12 takes on the order of a hundred thousand years. The keyspace is
not the weak point.

**Rejected: signing a payload the application parses.** A licence blob carrying
an expiry date and an Ed25519 signature is the textbook construction and needs
no term-matching loop. It was rejected because the blob cannot be read over a
phone. This product's activation channel is a person dictating digits to another
person in Sudan, and the construction has to survive that channel.

---

## R3. The key has to be in the binary, and that is a real weakness

Offline verification means the machine must be able to compute the correct
answer, which means it must hold the key. `build.rs` reads `LICENCE_SECRET` from
the build environment and bakes it in.

**This is the weakest point of the design and is not mitigated.** Anyone able to
run `strings` on the binary and identify the constant can mint their own codes.
Obfuscation would raise the effort without changing the outcome, and is listed
Out of Scope in the spec for that reason.

The honest framing is that the threat model here is not a reverse engineer. It
is a shop copying the application to a second till, a technically-curious
operator opening `pos.db`, and someone reinstalling to reset a spent trial. The
design defeats all three. The only construction that would defeat a reverse
engineer is an online licence server, which Principle I forbids.

Two operational guards follow from this. Debug builds fall back to a documented
development key so tests and `pnpm dev` work with no secret configured. A
**release build with no `LICENCE_SECRET` must fail to compile** — silently
shipping the development key would activate every install in the field with one
publicly-derivable code.

---

## R4. Anchoring the counter outside the database

The counter lives in `pos.db`. Deleting that file grants twenty more free
orders, and uninstalling the application is a two-click way to delete it.

**Chosen**: a signed record under `HKCU\Software\com.resturant2026.till` holding
the install identity, the consumed count, the term number, the expiry, and
`HMAC(KEY, ...)` over all of them. On read, the effective state is whichever of
the database and the anchor is further advanced — higher term wins, and at equal
term the higher consumed count wins. On write, the anchor is updated after the
database transaction commits.

**Why HKCU and not HKLM.** HKLM would survive a Windows user account change, but
writing to it needs elevation the application does not have and should not ask
for. The narrowing is not material: the database lives in `%APPDATA%`, which is
already per-user, so a new Windows account was always getting a fresh install.

**Why the signature.** Without it, the anchor is a registry value anyone can
edit to claim an activation. With it, an anchor that does not verify is
**disregarded** — not treated as tampering. Locking the application on a bad
signature would turn a corrupted registry value into a support call from a
paying customer, and the failure mode of disregarding it is merely that the
database's own state governs, which is correct.

**Why the write is outside the transaction.** A registry write cannot join a
SQLite transaction. The order is: commit the sale, then sync the anchor
best-effort. A failed anchor write is logged and ignored, and **must never block
a sale**. The `max` rule is what makes this safe — a database ahead of the
anchor is the normal state between a commit and its sync, and it resolves
correctly on the next read.

**Rejected: several redundant hidden markers with cross-checking.** More
locations means more ways for a disk restore, a machine repair, or a profile
migration to produce a disagreement, and any policy that locks on disagreement
eventually locks a paying customer out mid-service. One anchor, one rule, no
lock.

**Accepted residual**: clearing both the database and the registry value grants
a fresh trial. That is a deliberate stopping point.

---

## R5. The clock

A one-year term read from the system clock is extended by setting the clock
back.

**Chosen**: a `last_seen_date` high-water mark. Every launch and every commit
advances it to the later of itself and today. Term evaluation uses
`max(system_today, last_seen_date)`, so a backwards clock reads as the last date
the application actually saw and buys nothing.

**Explicitly rejected: locking on a large backwards jump.** It is the stronger
control and it was declined. Old till hardware has flat CMOS batteries, and a
machine that boots reading the year 2010 would lock a shop that has done nothing
wrong. Under the high-water rule the same machine keeps trading with its licence
correctly evaluated. No clock reading locks this application (FR-039).

A forward jump is accepted and advances the high-water date, because it is
indistinguishable from time having passed. Someone willing to set their clock
forward to expire their own licence early is not a threat.

**Note**: the trial counter is unaffected by any of this. It counts orders, not
days, which is a large part of why a count-based trial was chosen over a
time-based one.

---

## R6. Dependencies this adds

| Crate | Version | Why |
|---|---|---|
| `hmac` | 0.12 | The activation and anchor derivations |
| `sha2` | 0.10 | `SHA256` for the machine key and the request code |

Both are RustCrypto, the same family as the existing `argon2 = "0.5"`. Hex
conversion is a four-line helper rather than a `hex` crate.

Registry access needs **no new crate**: the `windows` crate is already a
dependency for spooler passthrough (`src-tauri/Cargo.toml:61-74`), and needs
only `Win32_System_Registry` added to its feature list.

The vendor tool is Node using `node:crypto` and adds no package dependency.

These are recorded in Complexity Tracking in `plan.md`. The Additional
Constraints section of the constitution fixes the framework, database, and
package manager, none of which change here.
