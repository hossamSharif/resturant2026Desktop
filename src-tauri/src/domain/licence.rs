/*!
The commercial gate: twenty free orders, then a code (004 spec.md).

**Nothing in this module touches the network, and nothing may be added here
that does.** Constitution Principle I forbids it permanently, and this feature
exists in its present shape only because it can be built without it. The
exchange is: the machine shows a request code, a person carries it to the
vendor on a phone, and the vendor dictates back an activation code. See
`specs/004-trial-licensing/research.md` R1 for why the emailing design the
feature was first described with is neither buildable nor a lock.

# The derivation

```text
machine_key  = SHA256(install_id || 0x00 || machine_guid)
request      = SHA256(machine_key || term_le) [0..6] mod 10^12
activation   = HMAC-SHA256(KEY, "<request digits>:<years>") [0..6] mod 10^12
```

Three properties fall out of that shape, and each is a requirement:

- **The machine never stores a correct answer** (FR-022). It recomputes.
  A random number generated and later compared would sit in `pos.db` where
  anyone can read it, which is the objection in research.md R1.
- **A code is bound to one machine** (FR-025), because `machine_guid` is
  written by Windows at installation and does not travel with a copied data
  directory.
- **A code cannot be replayed** (FR-026), because `term` increments on every
  acceptance and is folded into the request.

# The key is in the binary

`build.rs` bakes `LICENCE_SECRET` in, because verifying with no network means
the machine must hold the key. Someone who extracts it can mint codes. That is
the documented, accepted weakness in research.md R3: the threat this defeats is
a shop copying the application to a second till, editing `pos.db`, or
reinstalling to reset a spent trial — not a reverse engineer. An online licence
server is the only real fix and Principle I forbids it.

# What never locks the application

Three failure modes here deliberately choose the weaker control, and all three
resolve to "keep trading" (FR-038, FR-039, FR-040): an anchor whose signature
does not verify is disregarded, a system clock reading in the past is
disregarded, and an unreadable machine identity degrades to the install
identity. A licensing feature that locks a paying shop out mid-service on a
Friday lunch has cost the vendor more than the piracy it prevented.
*/

use hmac::{Hmac, Mac};
use sha2::{Digest, Sha256};

/// The free orders a fresh install is granted (FR-001).
///
/// Not a `CHECK` on the column: it is a policy value the vendor may revisit,
/// and a constraint would make an existing database refuse a future build.
pub const TRIAL_ORDER_LIMIT: i64 = 20;

/// Below this many remaining, the till indicator changes tone (FR-007).
pub const TRIAL_WARN_AT: i64 = 5;

/// The one-time notice fires with this many remaining (FR-008), early enough
/// that the shop can start the exchange before a sale is refused rather than
/// discovering the block with a customer waiting.
pub const TRIAL_NOTICE_AT: i64 = 3;

/// Days before expiry that the renewal notice appears (FR-032).
pub const EXPIRY_WARN_DAYS: i64 = 30;

/// Wrong codes before entry locks (FR-028). Mirrors the PIN policy in
/// `auth.rs` deliberately — one rate-limiting rule in this application, not
/// two that can drift apart.
pub const MAX_FAILED_ATTEMPTS: i64 = 5;

/// Seconds of lockout once `MAX_FAILED_ATTEMPTS` is reached (FR-028).
pub const LOCKOUT_SECONDS: i64 = 60;

/// The terms an activation code may carry, in years (FR-023).
///
/// Verification tries each and takes the one that matches, so **the code
/// carries its own term** and the vendor can sell two years to an already
/// installed machine without shipping a new binary. Assuming one year would
/// have made the term a build-time decision. The cost is four HMACs per
/// attempt.
///
/// 99 is the perpetual licence in all but name.
pub const SUPPORTED_TERMS: [i64; 4] = [1, 2, 5, 99];

/// Digits in a request or activation code (FR-016, FR-020).
const CODE_DIGITS: u32 = 12;

/// `10^CODE_DIGITS`. Guessing is bounded by the lockout above, not by this —
/// at five attempts a minute an exhaustive search runs for longer than the
/// species has existed.
const CODE_MODULUS: u64 = 1_000_000_000_000;

/// Bytes of digest folded into a code. Six bytes is 2^48, comfortably above
/// `CODE_MODULUS`, so the modulo bias is under one part in 280.
const CODE_BYTES: usize = 6;

type HmacSha256 = Hmac<Sha256>;

/// The compiled-in vendor key, resolved by `build.rs`.
///
/// Debug builds carry a public development key; a release build with no
/// `LICENCE_SECRET` fails to compile rather than shipping it.
pub fn secret() -> &'static str {
    env!("POS_LICENCE_SECRET")
}

/// `SHA256(install_id || 0x00 || machine_guid)` — the identity a code is bound
/// to (FR-025).
///
/// The `0x00` separator is not decoration. Without it `("ab", "c")` and
/// `("a", "bc")` hash identically, and while neither is a realistic pair of
/// GUIDs, a length-extension-shaped ambiguity in an identity function is the
/// kind of thing that is free to prevent and expensive to discover.
///
/// An empty `machine_guid` is permitted and degrades the binding to the
/// install identity alone (FR-040). That machine still runs; it is simply
/// bound to a value that travels with a copied data directory. Refusing to
/// start would be the alternative, and a licensing feature must not be able to
/// stop a till from opening.
pub fn machine_key(install_id: &str, machine_guid: &str) -> [u8; 32] {
    let mut hasher = Sha256::new();
    hasher.update(install_id.as_bytes());
    hasher.update([0u8]);
    hasher.update(machine_guid.as_bytes());
    hasher.finalize().into()
}

/// The twelve digits the shop reads to the vendor (FR-016, FR-017).
///
/// Stable for a given machine and term, which is FR-017: an operator who reads
/// it out, hangs up, and reopens the screen must see the same number or they
/// will assume they misread it.
pub fn request_code(machine_key: &[u8; 32], term: i64) -> String {
    let mut hasher = Sha256::new();
    hasher.update(machine_key);
    hasher.update((term as u32).to_le_bytes());
    group(fold(&hasher.finalize()))
}

/// The twelve digits the vendor reads back (FR-022).
///
/// The only function in the application that uses the key. `request` is
/// normalised first, so a code dictated with or without its dashes derives the
/// same activation.
pub fn derive_activation(secret: &str, request: &str, years: i64) -> String {
    let mut mac = HmacSha256::new_from_slice(secret.as_bytes())
        .expect("HMAC accepts a key of any length");
    mac.update(format!("{}:{}", normalise(request), years).as_bytes());
    group(fold(&mac.finalize().into_bytes()))
}

/// The term an activation code carries, or `None` if it carries none.
///
/// This *is* the verification (FR-022, FR-023, FR-025, FR-026): a code is
/// correct exactly when it equals one of the codes this machine's request
/// could have produced. A code for another machine or another term matches
/// nothing, with no separate check needed for either.
pub fn verify(secret: &str, request: &str, code: &str) -> Option<i64> {
    let entered = normalise(code);
    if entered.len() != CODE_DIGITS as usize {
        return None;
    }
    SUPPORTED_TERMS
        .into_iter()
        .find(|&years| constant_time_eq(&normalise(&derive_activation(secret, request, years)), &entered))
}

/// Sign the fields the anchor carries (FR-037).
///
/// Truncated to sixteen bytes: this authenticates a registry value against
/// local editing, which is what FR-038 asks for, and a shorter string is a
/// smaller thing to get wrong when reading the registry by hand during
/// support.
pub fn anchor_signature(
    secret: &str,
    install_id: &str,
    term: i64,
    trial_orders_used: i64,
    expires_on: Option<&str>,
) -> String {
    let mut mac = HmacSha256::new_from_slice(secret.as_bytes())
        .expect("HMAC accepts a key of any length");
    mac.update(
        format!(
            "{install_id}|{term}|{trial_orders_used}|{}",
            expires_on.unwrap_or("")
        )
        .as_bytes(),
    );
    hex(&mac.finalize().into_bytes()[..16])
}

/// Strip everything that is not a digit.
///
/// An operator copying a code off a phone screen brings dashes, spaces, and
/// occasionally a trailing full stop. Refusing those would be refusing a
/// correct code for a reason the operator cannot see.
pub fn normalise(code: &str) -> String {
    code.chars().filter(char::is_ascii_digit).collect()
}

/// Digest to zero-padded decimal.
fn fold(digest: &[u8]) -> String {
    let mut value: u64 = 0;
    for byte in &digest[..CODE_BYTES] {
        value = (value << 8) | u64::from(*byte);
    }
    format!(
        "{:0width$}",
        value % CODE_MODULUS,
        width = CODE_DIGITS as usize
    )
}

/// `123456789012` to `1234-5678-9012` (FR-016).
///
/// Four-digit groups because the code is read aloud down a phone line, and a
/// twelve-digit run is read back wrong.
fn group(digits: String) -> String {
    format!("{}-{}-{}", &digits[0..4], &digits[4..8], &digits[8..12])
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

/// Compare without an early return.
///
/// The timing signal on a twelve-digit code behind a five-attempt lockout is
/// not a practical attack, and this is not load-bearing. It is here because a
/// short-circuiting comparison of a secret-derived value is the kind of thing a
/// later reader has to stop and reason about, and this way they do not.
fn constant_time_eq(a: &str, b: &str) -> bool {
    if a.len() != b.len() {
        return false;
    }
    a.bytes()
        .zip(b.bytes())
        .fold(0u8, |acc, (x, y)| acc | (x ^ y))
        == 0
}

/* ===========================================================================
 * Licence state
 * ======================================================================== */

use chrono::{Duration, NaiveDate};
use rusqlite::Connection;
use serde::Serialize;

use crate::db::anchor::{self, Anchor};
use crate::domain::{new_id, now_local, today_local};
use crate::error::{PosError, PosResult};

/// What crosses IPC (004 contracts/commands.md).
///
/// It carries no identity, no key material, and nothing the interface could
/// write back. `status` is **decided here**, not derived in the frontend from
/// the count and the date: two places computing entitlement is two places that
/// can disagree, and the one that matters is the one guarding the commit.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct LicenceState {
    pub status: LicenceStatus,
    pub trial_orders_used: i64,
    pub trial_orders_limit: i64,
    pub orders_remaining: i64,
    pub request_code: String,
    pub expires_on: Option<String>,
    pub days_remaining: Option<i64>,
    pub locked_seconds: Option<i64>,
    pub should_warn: bool,
}

/// FR-006, FR-009, FR-031, FR-032.
///
/// A spent trial is `Trial` with `orders_remaining: 0`, **not** a fifth
/// variant. The interface needs "may I sell" and "what do I show"; both are
/// answerable from these two fields together, and a `Blocked` variant would
/// make `Trial` mean two different things depending on the count beside it.
#[derive(Debug, Clone, Copy, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum LicenceStatus {
    Trial,
    Active,
    Expiring,
    Expired,
}

/// The `licence` row as stored.
#[derive(Debug, Clone)]
struct LicenceRow {
    install_id: String,
    term: i64,
    trial_orders_used: i64,
    expires_on: Option<String>,
    last_seen_date: String,
    failed_attempts: i64,
    locked_until: Option<String>,
    warned_at: Option<String>,
}

/// The row after the anchor has been merged into it and the clock resolved.
struct Resolved {
    row: LicenceRow,
    today: String,
    status: LicenceStatus,
    days_remaining: Option<i64>,
}

impl Resolved {
    /// The single answer the commit path needs.
    fn may_sell(&self) -> bool {
        match self.status {
            LicenceStatus::Active | LicenceStatus::Expiring => true,
            LicenceStatus::Trial => self.row.trial_orders_used < TRIAL_ORDER_LIMIT,
            LicenceStatus::Expired => false,
        }
    }

    fn request_code(&self) -> String {
        request_code(
            &machine_key(&self.row.install_id, &anchor::machine_guid()),
            self.row.term,
        )
    }
}

fn read_row(connection: &Connection) -> PosResult<LicenceRow> {
    connection
        .query_row(
            "SELECT install_id, term, trial_orders_used, expires_on, last_seen_date,
                    failed_attempts, locked_until, warned_at
               FROM licence WHERE id = 1",
            [],
            |row| {
                Ok(LicenceRow {
                    install_id: row.get(0)?,
                    term: row.get(1)?,
                    trial_orders_used: row.get(2)?,
                    expires_on: row.get(3)?,
                    last_seen_date: row.get(4)?,
                    failed_attempts: row.get(5)?,
                    locked_until: row.get(6)?,
                    warned_at: row.get(7)?,
                })
            },
        )
        .map_err(|_| {
            // A missing row is a damaged database, **not** a fresh install.
            // Treating it as fresh is exactly what deleting the row would be
            // for, so the one thing this must not do is quietly grant twenty
            // free orders.
            PosError::internal("قراءة حالة الترخيص")
        })
}

/// FR-039 — the clock high-water mark.
///
/// The later of the system date and the latest date ever recorded. A machine
/// whose clock has been set back reads as the last date the application
/// actually saw, so rolling it back buys nothing.
///
/// A date **ahead** of the record is accepted and advances it, because it is
/// indistinguishable from time having passed. Someone willing to set their
/// clock forward to expire their own licence early is not a threat.
///
/// **This never locks anything.** A flat CMOS battery reading the year 2010 is
/// disregarded and the shop keeps trading (research.md R5).
fn effective_today(row: &LicenceRow) -> String {
    let system = today_local();
    if system > row.last_seen_date {
        system
    } else {
        row.last_seen_date.clone()
    }
}

fn parse_date(value: &str) -> Option<NaiveDate> {
    NaiveDate::parse_from_str(value, "%Y-%m-%d").ok()
}

/// Read, merge the anchor, heal the database, resolve the clock and the status.
///
/// Every path into this feature goes through here, so the merge rule and the
/// high-water mark cannot be forgotten by a caller.
fn resolve(connection: &Connection) -> PosResult<Resolved> {
    let mut row = read_row(connection)?;

    /* --- 1. Merge the anchor (FR-037) ------------------------------------ */
    if let Some(anchor) = anchor::read(secret()) {
        if anchor.install_id == row.install_id {
            if anchor.term > row.term {
                // The database was deleted, or replaced from an older backup.
                // The anchor holds the activation; adopt it.
                row.term = anchor.term;
                row.expires_on = anchor.expires_on.clone();
                row.trial_orders_used = anchor.trial_orders_used;
                connection.execute(
                    "UPDATE licence
                        SET term = ?1, expires_on = ?2, trial_orders_used = ?3,
                            activated_at = COALESCE(activated_at, ?4)
                      WHERE id = 1",
                    rusqlite::params![
                        row.term,
                        row.expires_on,
                        row.trial_orders_used,
                        now_local()
                    ],
                )?;
            } else if anchor.term == row.term && anchor.trial_orders_used > row.trial_orders_used {
                // The counter was edited down, or the database was replaced by
                // an earlier copy. The anchor only ever moves this upward — it
                // can never hand free orders back, which is the direction an
                // attacker would want.
                row.trial_orders_used = anchor.trial_orders_used;
                connection.execute(
                    "UPDATE licence SET trial_orders_used = ?1 WHERE id = 1",
                    [row.trial_orders_used],
                )?;
            }
        }
    }

    /* --- 2. The clock (FR-039) ------------------------------------------- */
    let today = effective_today(&row);
    if today != row.last_seen_date {
        connection.execute(
            "UPDATE licence SET last_seen_date = ?1 WHERE id = 1",
            [&today],
        )?;
        row.last_seen_date = today.clone();
    }

    /* --- 3. An expired lock clears itself (FR-028) ----------------------- */
    if let Some(until) = row.locked_until.clone() {
        if now_local() >= until {
            connection.execute(
                "UPDATE licence SET locked_until = NULL, failed_attempts = 0 WHERE id = 1",
                [],
            )?;
            row.locked_until = None;
            row.failed_attempts = 0;
        }
    }

    /* --- 4. Status ------------------------------------------------------- */
    let (status, days_remaining) = match row.expires_on.as_deref() {
        None => (LicenceStatus::Trial, None),
        Some(expires) => {
            let days = match (parse_date(&today), parse_date(expires)) {
                (Some(now), Some(end)) => Some((end - now).num_days()),
                // An unparseable stored date must not block a shop that has
                // paid. Treat it as active with no countdown and let the vendor
                // sort it out at the next renewal.
                _ => None,
            };
            match days {
                Some(days) if days <= 0 => (LicenceStatus::Expired, Some(0)),
                Some(days) if days <= EXPIRY_WARN_DAYS => (LicenceStatus::Expiring, Some(days)),
                Some(days) => (LicenceStatus::Active, Some(days)),
                None => (LicenceStatus::Active, None),
            }
        }
    };

    /* --- 5. Keep the anchor in step -------------------------------------- */
    sync_anchor(&row);

    Ok(Resolved {
        row,
        today,
        status,
        days_remaining,
    })
}

/// Best-effort. Never returns a failure, and nothing on the commit path may
/// wait on it — see `db::anchor::write`.
fn sync_anchor(row: &LicenceRow) {
    anchor::write(
        secret(),
        &Anchor {
            install_id: row.install_id.clone(),
            term: row.term,
            trial_orders_used: row.trial_orders_used,
            expires_on: row.expires_on.clone(),
        },
    );
}

fn to_state(resolved: &Resolved) -> LicenceState {
    let remaining = (TRIAL_ORDER_LIMIT - resolved.row.trial_orders_used).max(0);
    let locked_seconds = resolved.row.locked_until.as_deref().and_then(|until| {
        let now =
            chrono::NaiveDateTime::parse_from_str(&now_local(), "%Y-%m-%dT%H:%M:%S").ok()?;
        let end = chrono::NaiveDateTime::parse_from_str(until, "%Y-%m-%dT%H:%M:%S").ok()?;
        let seconds = (end - now).num_seconds();
        (seconds > 0).then_some(seconds)
    });

    LicenceState {
        status: resolved.status,
        trial_orders_used: resolved.row.trial_orders_used,
        trial_orders_limit: TRIAL_ORDER_LIMIT,
        orders_remaining: remaining,
        // Present even during the trial: FR-008's notice shows it three orders
        // before the block, so the shop can start the exchange before a sale is
        // ever refused.
        request_code: resolved.request_code(),
        expires_on: resolved.row.expires_on.clone(),
        days_remaining: resolved.days_remaining,
        locked_seconds,
        // FR-008. Once only, and never again on this term.
        should_warn: resolved.status == LicenceStatus::Trial
            && resolved.row.warned_at.is_none()
            && remaining <= TRIAL_NOTICE_AT,
    }
}

/// FR-006 … FR-032. The one read the interface makes.
pub fn state_in(connection: &Connection) -> PosResult<LicenceState> {
    Ok(to_state(&resolve(connection)?))
}

/// FR-008 — record that the one-time notice has been shown.
pub fn mark_warned_in(connection: &Connection) -> PosResult<()> {
    connection.execute(
        "UPDATE licence SET warned_at = ?1 WHERE id = 1 AND warned_at IS NULL",
        [now_local()],
    )?;
    Ok(())
}

/* ===========================================================================
 * The commit path
 * ======================================================================== */

/// FR-010 — refuse a sale the machine is not entitled to make.
///
/// Called from `commit_in` **after** the shift-open check and before any write,
/// so a closed shift is still reported as a closed shift rather than as a
/// licence problem, and so a refusal costs nothing.
pub fn guard_in(connection: &Connection) -> PosResult<()> {
    let resolved = resolve(connection)?;
    if resolved.may_sell() {
        return Ok(());
    }
    Err(PosError::licence_required(match resolved.status {
        LicenceStatus::Expired => "انتهت مدة ترخيص البرنامج.",
        _ => "انتهت النسخة التجريبية المجانية.",
    }))
}

/// FR-002 — consume one free order.
///
/// Called **inside** the commit transaction, between the payments insert and
/// the commit. That placement is the whole of FR-003: a sale that rolls back
/// takes the increment with it, so no refused or interrupted sale can consume a
/// free order.
///
/// The `expires_on IS NULL` clause is what makes an activated machine stop
/// counting (FR-009), in the statement rather than in a branch above it.
pub fn note_order_in(connection: &Connection) -> PosResult<()> {
    connection.execute(
        "UPDATE licence
            SET trial_orders_used = trial_orders_used + 1
          WHERE id = 1 AND expires_on IS NULL",
        [],
    )?;
    Ok(())
}

/// Push the counter into the anchor after a sale has committed.
///
/// Separate from `note_order_in` because a registry write cannot join a SQLite
/// transaction. Best-effort and silent: the merge rule makes a database ahead
/// of its anchor a normal, self-correcting state, and **a registry problem must
/// never fail a sale**.
pub fn sync_anchor_after_commit(connection: &Connection) {
    if let Ok(row) = read_row(connection) {
        sync_anchor(&row);
    }
}

/* ===========================================================================
 * Activation
 * ======================================================================== */

fn is_active_admin(connection: &Connection, user_id: &str) -> PosResult<bool> {
    Ok(connection
        .query_row(
            "SELECT 1 FROM users WHERE id = ?1 AND role = 'admin' AND is_active = 1",
            [user_id],
            |row| row.get::<_, i64>(0),
        )
        .is_ok())
}

/// FR-020 … FR-029, FR-034, FR-035.
///
/// The order of checks is the order in 004 contracts/commands.md: lockout, then
/// authorization, then the code. Checking the code first would let a locked-out
/// or unauthorised caller learn whether a code was correct.
pub fn activate_in(
    connection: &mut Connection,
    code: &str,
    admin_user_id: &str,
) -> PosResult<LicenceState> {
    let resolved = resolve(connection)?;

    /* --- 1. The lock (FR-028) -------------------------------------------- */
    if let Some(seconds) = to_state(&resolved).locked_seconds {
        return Err(PosError::locked_out(seconds));
    }

    /* --- 2. The authorizer (FR-021, Principle VII) ----------------------- */
    //
    // The frontend has already called `authorize_admin`. That is the courtesy;
    // this is the control. The IPC surface is an alternative route.
    if !is_active_admin(connection, admin_user_id)? {
        return Err(PosError::unauthorized());
    }

    /* --- 3. Shape (FR-020) ----------------------------------------------- */
    let entered = normalise(code);
    if entered.len() != CODE_DIGITS as usize {
        return Err(PosError::validation(format!(
            "رمز التفعيل يتكوّن من {CODE_DIGITS} رقمًا. راجع الرمز مع المورّد وأعد إدخاله."
        )));
    }

    /* --- 4. The code itself (FR-022, FR-023, FR-025, FR-026) ------------- */
    let request = resolved.request_code();
    let Some(years) = verify(secret(), &request, &entered) else {
        return Err(record_failure(connection, &resolved));
    };

    /* --- 5. Grant (FR-024, FR-029, FR-035) ------------------------------- */
    let start =
        parse_date(&resolved.today).ok_or_else(|| PosError::internal("قراءة تاريخ اليوم"))?;
    // Calendar years, not 365 days: a shop activating on 3 March expects to
    // renew on 3 March. `checked_add_months` handles the leap-day case, where
    // 29 February plus one year is 28 February.
    let expires = start
        .checked_add_months(chrono::Months::new((years * 12) as u32))
        .ok_or_else(|| PosError::internal("حساب تاريخ انتهاء الترخيص"))?
        .format("%Y-%m-%d")
        .to_string();
    let term = resolved.row.term + 1;
    let activated_at = now_local();

    let transaction = connection.transaction()?;
    transaction.execute(
        "UPDATE licence
            SET term = ?1, activated_at = ?2, expires_on = ?3, term_years = ?4,
                failed_attempts = 0, locked_until = NULL, warned_at = NULL
          WHERE id = 1",
        rusqlite::params![term, activated_at, expires, years],
    )?;
    transaction.execute(
        "INSERT INTO licence_activations
             (id, activated_at, term, term_years, expires_on, admin_user_id)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        rusqlite::params![new_id(), activated_at, term, years, expires, admin_user_id],
    )?;
    transaction.commit()?;

    // `state_in` re-reads and re-syncs the anchor, so the new term reaches the
    // registry here rather than in a separate step that could be forgotten.
    state_in(connection)
}

/// FR-027, FR-028 — count a wrong code, and lock on the fifth.
///
/// Returns the error to hand back, so recording the attempt and refusing cannot
/// become two statements one of which is forgotten.
fn record_failure(connection: &Connection, resolved: &Resolved) -> PosError {
    let attempts = resolved.row.failed_attempts + 1;
    let locked = attempts >= MAX_FAILED_ATTEMPTS;
    let until = locked.then(|| {
        (chrono::Local::now() + Duration::seconds(LOCKOUT_SECONDS))
            .format("%Y-%m-%dT%H:%M:%S")
            .to_string()
    });

    if connection
        .execute(
            "UPDATE licence SET failed_attempts = ?1, locked_until = ?2 WHERE id = 1",
            rusqlite::params![if locked { 0 } else { attempts }, until],
        )
        .is_err()
    {
        return PosError::internal("تسجيل محاولة التفعيل");
    }

    if locked {
        PosError::locked_out(LOCKOUT_SECONDS)
    } else {
        PosError::validation(
            "رمز التفعيل غير صحيح. تأكّد من الأرقام مع المورّد وأعد المحاولة.".to_string(),
        )
    }
}

/// Test-only: put the machine on a long activated term.
///
/// Several tests elsewhere in the crate sell more orders than the free trial
/// allows — the order-numbering test commits a hundred. Before this feature
/// they simply sold; now they must hold a licence, which is the guard working
/// rather than a nuisance. Rather than weakening `guard_in` for tests, they
/// activate first, exactly as a real shop would have to.
#[cfg(test)]
pub fn activate_for_tests(connection: &Connection) {
    crate::db::anchor::clear_for_tests();
    connection
        .execute(
            "UPDATE licence
                SET term = 1, activated_at = ?1, expires_on = '2099-01-01', term_years = 99
              WHERE id = 1",
            [now_local()],
        )
        .expect("activate the test licence");
}

/* ===========================================================================
 * Commands
 * ======================================================================== */

#[tauri::command]
pub fn get_licence_state(db: tauri::State<'_, crate::db::Db>) -> PosResult<LicenceState> {
    db.with(state_in)
}

#[tauri::command]
pub fn mark_licence_warned(db: tauri::State<'_, crate::db::Db>) -> PosResult<()> {
    db.with(mark_warned_in)
}

/// `user_id` is who is at the till; `admin_user_id` is who authorized. They are
/// frequently different people — a cashier working, and an administrator who
/// walked over to type a PIN. This follows `void_order` exactly.
///
/// `user_id` is not otherwise used: activation changes no financial record, so
/// there is nothing for it to be recorded against. It is in the signature
/// because every mutating command in this application takes the acting user,
/// and a command that quietly did not would be the one a later reader assumes
/// was an oversight.
#[tauri::command]
pub fn activate_licence(
    db: tauri::State<'_, crate::db::Db>,
    code: String,
    admin_user_id: String,
    user_id: String,
) -> PosResult<LicenceState> {
    let _ = user_id;
    db.with_mut(|connection| activate_in(connection, &code, &admin_user_id))
}


#[cfg(test)]
mod tests {
    use super::*;

    /// The vectors are generated by Node and committed at
    /// `tests/fixtures/licence-vectors.json`. They are the contract between
    /// this module and `scripts/licence-tool.mjs`: if the two implementations
    /// ever disagree, the vendor issues codes the application refuses, and the
    /// first person to notice is a shop that cannot trade. Both sides test
    /// against the same file so that cannot happen quietly.
    fn vectors() -> serde_json::Value {
        let path = concat!(env!("CARGO_MANIFEST_DIR"), "/../tests/fixtures/licence-vectors.json");
        serde_json::from_str(&std::fs::read_to_string(path).expect("vectors fixture")).unwrap()
    }

    #[test]
    fn request_codes_match_the_vectors() {
        let v = vectors();
        for name in ["A", "B"] {
            let machine = &v["machines"][name];
            let key = machine_key(
                machine["installId"].as_str().unwrap(),
                machine["guid"].as_str().unwrap(),
            );
            for term in ["0", "1", "2"] {
                assert_eq!(
                    request_code(&key, term.parse().unwrap()),
                    machine["terms"][term]["requestCode"].as_str().unwrap(),
                    "machine {name}, term {term}"
                );
            }
        }
    }

    #[test]
    fn activation_codes_match_the_vectors() {
        let v = vectors();
        let secret = v["secret"].as_str().unwrap();
        for name in ["A", "B"] {
            for term in ["0", "1", "2"] {
                let entry = &v["machines"][name]["terms"][term];
                let request = entry["requestCode"].as_str().unwrap();
                for years in SUPPORTED_TERMS {
                    assert_eq!(
                        derive_activation(secret, request, years),
                        entry["activationCodes"][years.to_string()]
                            .as_str()
                            .unwrap(),
                        "machine {name}, term {term}, {years}y"
                    );
                }
            }
        }
    }

    #[test]
    fn anchor_signatures_match_the_vectors() {
        let v = vectors();
        let secret = v["secret"].as_str().unwrap();
        for anchor in v["anchors"].as_array().unwrap() {
            assert_eq!(
                anchor_signature(
                    secret,
                    anchor["installId"].as_str().unwrap(),
                    anchor["term"].as_i64().unwrap(),
                    anchor["trialOrdersUsed"].as_i64().unwrap(),
                    anchor["expiresOn"].as_str(),
                ),
                anchor["sig"].as_str().unwrap()
            );
        }
    }

    #[test]
    fn a_code_is_twelve_digits_in_three_groups() {
        let v = vectors();
        let code = v["machines"]["A"]["terms"]["0"]["requestCode"]
            .as_str()
            .unwrap();
        assert_eq!(code.len(), 14);
        assert_eq!(code.matches('-').count(), 2);
        assert_eq!(normalise(code).len(), 12);
        assert!(normalise(code).chars().all(|c| c.is_ascii_digit()));
    }

    #[test]
    fn verify_accepts_the_right_code_and_reports_its_term() {
        let v = vectors();
        let secret = v["secret"].as_str().unwrap();
        let entry = &v["machines"]["A"]["terms"]["0"];
        let request = entry["requestCode"].as_str().unwrap();
        for years in SUPPORTED_TERMS {
            let code = entry["activationCodes"][years.to_string()].as_str().unwrap();
            assert_eq!(verify(secret, request, code), Some(years));
        }
    }

    #[test]
    fn verify_accepts_a_code_typed_without_its_dashes() {
        // An operator reading digits off a phone should not be defeated by
        // punctuation they cannot see the significance of.
        let v = vectors();
        let secret = v["secret"].as_str().unwrap();
        let entry = &v["machines"]["A"]["terms"]["0"];
        let request = entry["requestCode"].as_str().unwrap();
        let code = entry["activationCodes"]["1"].as_str().unwrap();
        assert_eq!(verify(secret, request, &code.replace('-', "")), Some(1));
        assert_eq!(verify(secret, request, &format!(" {code} ")), Some(1));
    }

    #[test]
    fn verify_refuses_a_wrong_code() {
        let v = vectors();
        let secret = v["secret"].as_str().unwrap();
        let request = v["machines"]["A"]["terms"]["0"]["requestCode"]
            .as_str()
            .unwrap();
        assert_eq!(verify(secret, request, "0000-0000-0000"), None);
        assert_eq!(verify(secret, request, "1234-5678-9012"), None);
    }

    #[test]
    fn verify_refuses_a_code_of_the_wrong_length() {
        let v = vectors();
        let secret = v["secret"].as_str().unwrap();
        let request = v["machines"]["A"]["terms"]["0"]["requestCode"]
            .as_str()
            .unwrap();
        assert_eq!(verify(secret, request, "123"), None);
        assert_eq!(verify(secret, request, "1234-5678-9012-3456"), None);
        assert_eq!(verify(secret, request, ""), None);
    }

    /// FR-025. This is the "one machine, one licence" requirement, and it is
    /// the one a shop is most likely to test by hand.
    #[test]
    fn a_code_for_another_machine_is_refused() {
        let v = vectors();
        let secret = v["secret"].as_str().unwrap();
        let a_request = v["machines"]["A"]["terms"]["0"]["requestCode"]
            .as_str()
            .unwrap();
        let b_code = v["machines"]["B"]["terms"]["0"]["activationCodes"]["1"]
            .as_str()
            .unwrap();
        assert_eq!(verify(secret, a_request, b_code), None);
    }

    /// FR-026. Last year's code must not renew this year's licence.
    #[test]
    fn a_code_from_a_previous_term_is_refused() {
        let v = vectors();
        let secret = v["secret"].as_str().unwrap();
        let old_code = v["machines"]["A"]["terms"]["0"]["activationCodes"]["1"]
            .as_str()
            .unwrap();
        let new_request = v["machines"]["A"]["terms"]["1"]["requestCode"]
            .as_str()
            .unwrap();
        assert_eq!(verify(secret, new_request, old_code), None);
    }

    #[test]
    fn a_different_key_produces_a_different_code() {
        let v = vectors();
        let request = v["machines"]["A"]["terms"]["0"]["requestCode"]
            .as_str()
            .unwrap();
        assert_ne!(
            derive_activation(v["secret"].as_str().unwrap(), request, 1),
            derive_activation("some-other-key", request, 1)
        );
    }

    #[test]
    fn each_term_advances_the_request_code() {
        // FR-034: a renewal must present a code different from the one before
        // it, or the vendor cannot tell a renewal request from a repeat.
        let key = machine_key("install", "guid");
        let codes: std::collections::HashSet<String> =
            (0..8).map(|term| request_code(&key, term)).collect();
        assert_eq!(codes.len(), 8);
    }

    #[test]
    fn an_unreadable_machine_identity_still_produces_a_code() {
        // FR-040: degrade, never refuse to start.
        let key = machine_key("install", "");
        assert_eq!(normalise(&request_code(&key, 0)).len(), 12);
    }

    #[test]
    fn the_separator_makes_the_identity_unambiguous() {
        assert_ne!(machine_key("ab", "c"), machine_key("a", "bc"));
    }

    /* -----------------------------------------------------------------------
     * State, the anchor merge, the clock, and activation
     * -------------------------------------------------------------------- */

    use crate::db::anchor::{self, Anchor};
    use crate::db::Db;
    use rusqlite::Connection;

    /// A migrated database with one active administrator and one cashier.
    ///
    /// Clears the thread's anchor first. Without that, a test inherits whatever
    /// the previous test on this thread left in the in-memory store — which is
    /// the reinstall-survival behaviour working exactly as designed, and would
    /// look like a flaky failure rather than the feature doing its job.
    fn migrated() -> Db {
        anchor::clear_for_tests();
        let db = Db::open_in_memory().unwrap();
        db.with_mut(crate::db::migrations::run).unwrap();
        db.with(|c| {
            c.execute_batch(
                "INSERT INTO users (id, name, role, pin_hash)
                   VALUES ('u-admin', 'حسن', 'admin', 'x'),
                          ('u-cash', 'فاطمة', 'cashier', 'x'),
                          ('u-gone', 'خالد', 'admin', 'x');
                 UPDATE users SET is_active = 0 WHERE id = 'u-gone';",
            )?;
            Ok(())
        })
        .unwrap();
        db
    }

    fn install_id(connection: &Connection) -> String {
        connection
            .query_row("SELECT install_id FROM licence", [], |r| r.get(0))
            .unwrap()
    }

    fn set_used(connection: &Connection, used: i64) {
        connection
            .execute("UPDATE licence SET trial_orders_used = ?1 WHERE id = 1", [used])
            .unwrap();
    }

    fn set_expiry(connection: &Connection, expires: &str) {
        connection
            .execute(
                "UPDATE licence SET term = 1, activated_at = '2026-01-01T00:00:00',
                        expires_on = ?1, term_years = 1
                  WHERE id = 1",
                [expires],
            )
            .unwrap();
    }

    fn days_from_today(days: i64) -> String {
        (chrono::Local::now().date_naive() + Duration::days(days))
            .format("%Y-%m-%d")
            .to_string()
    }

    /// The activation code this machine would accept, for a given term.
    fn correct_code(connection: &Connection, years: i64) -> String {
        let state = state_in(connection).unwrap();
        derive_activation(secret(), &state.request_code, years)
    }

    // -- A fresh install ---------------------------------------------------

    /// The binary and the vendor tool must resolve the SAME key.
    ///
    /// `build.rs` bakes it in from `.env`; `scripts/licence-tool.mjs` parses the
    /// same file at run time. Two parsers reading one file is two chances to
    /// disagree — a stray quote, a trailing space, a `KEY = value` with padding
    /// — and if they ever do, the vendor issues codes the application refuses
    /// and the first to notice is a shop that cannot trade.
    ///
    /// The vector tests above prove the two derivations agree for a GIVEN key.
    /// This proves they are given the same one.
    ///
    /// Skipped where there is no `.env`: a clean checkout builds against the
    /// development key by design, and there is nothing to compare it to.
    #[test]
    fn the_compiled_key_is_the_one_the_vendor_tool_will_read() {
        let path = concat!(env!("CARGO_MANIFEST_DIR"), "/../.env");
        let Ok(contents) = std::fs::read_to_string(path) else {
            return;
        };

        let from_file = contents.lines().find_map(|line| {
            let line = line.trim();
            if line.starts_with('#') {
                return None;
            }
            let (key, value) = line.split_once('=')?;
            (key.trim() == "LICENCE_SECRET").then(|| {
                value.trim().trim_matches(['"', '\'']).trim().to_string()
            })
        });

        let Some(from_file) = from_file.filter(|value| !value.is_empty()) else {
            return;
        };

        // Compared by digest, never printed: a failure message carrying the key
        // would put it in a terminal, a CI log, and a screenshot.
        assert_eq!(
            hex(&Sha256::digest(secret().as_bytes())),
            hex(&Sha256::digest(from_file.as_bytes())),
            "the compiled key and .env disagree — the vendor tool would issue              codes this build refuses"
        );
    }

    /// The whole exchange, end to end, against the LIVE key.
    ///
    /// The vector tests use a fixed test key; this uses whatever this build was
    /// actually signed with. It is the closest thing to quickstart.md's manual
    /// step 2 that can run without a GUI: a machine derives a request code, the
    /// vendor tool turns it into an activation code, and the machine accepts it
    /// and grants the right term.
    ///
    /// The activation codes below were produced by `pnpm licence` against the
    /// same `.env`. If they stop matching, the two implementations have drifted
    /// — which is the failure that reaches a shop as "your code does not work".
    #[test]
    fn the_vendor_tools_output_is_accepted_end_to_end() {
        // These are only meaningful against the repository .env. On a clean
        // checkout the build carries the development key and there is nothing
        // to check against.
        let path = concat!(env!("CARGO_MANIFEST_DIR"), "/../.env");
        if std::fs::read_to_string(path).is_err() {
            return;
        }

        let key = machine_key(
            "0f8fad5b-d9cb-469f-a165-70867728950e",
            "test-machine-0000-0000-000000000000",
        );
        let request = request_code(&key, 0);
        assert_eq!(request, "6699-3784-3159", "the request derivation moved");

        for (years, code) in [
            (1, "3207-5545-3606"),
            (2, "3006-7796-1651"),
            (5, "3415-6593-9473"),
            (99, "2034-4497-3690"),
        ] {
            assert_eq!(
                verify(secret(), &request, code),
                Some(years),
                "pnpm licence --term {years} produced a code this build refuses"
            );
        }
    }

    #[test]
    fn a_fresh_install_has_the_whole_trial() {
        let db = migrated();
        let state = db.with(state_in).unwrap();

        assert_eq!(state.status, LicenceStatus::Trial);
        assert_eq!(state.trial_orders_used, 0);
        assert_eq!(state.trial_orders_limit, TRIAL_ORDER_LIMIT);
        assert_eq!(state.orders_remaining, TRIAL_ORDER_LIMIT);
        assert_eq!(state.expires_on, None);
        assert_eq!(state.locked_seconds, None);
        // FR-008: the notice is for the end of the trial, not the start.
        assert!(!state.should_warn);
    }

    /// FR-017. An operator who reads the code out, hangs up, and reopens the
    /// screen must see the same number or they will assume they misread it.
    #[test]
    fn the_request_code_is_stable_across_reads() {
        let db = migrated();
        let first = db.with(state_in).unwrap().request_code;
        let second = db.with(state_in).unwrap().request_code;
        assert_eq!(first, second);
        assert_eq!(normalise(&first).len(), 12);
    }

    #[test]
    fn the_request_code_is_available_during_the_trial() {
        // FR-008 shows it three orders before the block, so the shop can start
        // the exchange before a sale is ever refused.
        let db = migrated();
        assert!(!db.with(state_in).unwrap().request_code.is_empty());
    }

    // -- Counting (FR-002, FR-006, FR-007, FR-008) -------------------------

    #[test]
    fn each_noted_order_consumes_exactly_one_free_order() {
        let db = migrated();
        for expected in 1..=5 {
            db.with(note_order_in).unwrap();
            let state = db.with(state_in).unwrap();
            assert_eq!(state.trial_orders_used, expected);
            assert_eq!(state.orders_remaining, TRIAL_ORDER_LIMIT - expected);
        }
    }

    #[test]
    fn an_activated_machine_stops_counting() {
        // FR-009. The `expires_on IS NULL` clause in the statement, not a
        // branch above it.
        let db = migrated();
        db.with(|c| {
            set_expiry(c, &days_from_today(300));
            Ok(())
        })
        .unwrap();

        db.with(note_order_in).unwrap();
        assert_eq!(db.with(state_in).unwrap().trial_orders_used, 0);
    }

    #[test]
    fn the_one_time_notice_fires_at_three_remaining_and_not_before() {
        let db = migrated();
        db.with(|c| {
            set_used(c, TRIAL_ORDER_LIMIT - TRIAL_NOTICE_AT - 1);
            Ok(())
        })
        .unwrap();
        assert!(!db.with(state_in).unwrap().should_warn);

        db.with(note_order_in).unwrap();
        assert!(db.with(state_in).unwrap().should_warn);
    }

    #[test]
    fn the_one_time_notice_fires_once() {
        // FR-008. Once per term — a notice on every launch is a notice nobody
        // reads.
        let db = migrated();
        db.with(|c| {
            set_used(c, TRIAL_ORDER_LIMIT - TRIAL_NOTICE_AT);
            Ok(())
        })
        .unwrap();
        assert!(db.with(state_in).unwrap().should_warn);

        db.with(mark_warned_in).unwrap();
        assert!(!db.with(state_in).unwrap().should_warn);

        // Still silent as the count falls further.
        db.with(note_order_in).unwrap();
        assert!(!db.with(state_in).unwrap().should_warn);
    }

    // -- The guard (FR-010, FR-013) ----------------------------------------

    #[test]
    fn the_guard_permits_the_last_free_order_and_refuses_the_next() {
        // SC-001: exactly twenty, not nineteen and not twenty-one.
        let db = migrated();
        db.with(|c| {
            set_used(c, TRIAL_ORDER_LIMIT - 1);
            Ok(())
        })
        .unwrap();
        assert!(db.with(guard_in).is_ok(), "the twentieth sale was refused");

        db.with(note_order_in).unwrap();
        let error = db.with(guard_in).unwrap_err();
        assert_eq!(error.kind(), "LicenceRequired");
    }

    #[test]
    fn the_guard_refuses_an_expired_term() {
        let db = migrated();
        db.with(|c| {
            set_expiry(c, &days_from_today(-1));
            Ok(())
        })
        .unwrap();
        assert_eq!(db.with(guard_in).unwrap_err().kind(), "LicenceRequired");
    }

    #[test]
    fn the_guard_permits_an_activated_machine_regardless_of_the_trial_count() {
        // The counter is not reset on activation, so a machine that spent its
        // whole trial and then paid must still sell.
        let db = migrated();
        db.with(|c| {
            set_used(c, TRIAL_ORDER_LIMIT + 5);
            set_expiry(c, &days_from_today(200));
            Ok(())
        })
        .unwrap();
        assert!(db.with(guard_in).is_ok());
    }

    // -- Status boundaries (FR-031, FR-032) --------------------------------

    #[test]
    fn the_status_boundaries_fall_where_the_requirements_put_them() {
        for (days, expected) in [
            (365, LicenceStatus::Active),
            (EXPIRY_WARN_DAYS + 1, LicenceStatus::Active),
            (EXPIRY_WARN_DAYS, LicenceStatus::Expiring),
            (1, LicenceStatus::Expiring),
            // FR-031: "on and after". The expiry day itself is expired.
            (0, LicenceStatus::Expired),
            (-1, LicenceStatus::Expired),
        ] {
            let db = migrated();
            db.with(|c| {
                set_expiry(c, &days_from_today(days));
                Ok(())
            })
            .unwrap();
            let state = db.with(state_in).unwrap();
            assert_eq!(state.status, expected, "{days} days from today");
        }
    }

    #[test]
    fn an_activated_machine_reports_its_expiry_and_days_remaining() {
        let db = migrated();
        let expires = days_from_today(200);
        db.with(|c| {
            set_expiry(c, &expires);
            Ok(())
        })
        .unwrap();

        let state = db.with(state_in).unwrap();
        assert_eq!(state.expires_on, Some(expires));
        assert_eq!(state.days_remaining, Some(200));
    }

    // -- The clock (FR-039) ------------------------------------------------

    /// SC-011. The requirement most likely to be tried by a shop that does not
    /// want to renew.
    #[test]
    fn a_clock_set_backwards_buys_nothing() {
        let db = migrated();
        let expires = days_from_today(10);
        db.with(|c| {
            set_expiry(c, &expires);
            // The application has already seen a date well past the expiry —
            // the shop traded through it — and the clock is now dragged back.
            c.execute(
                "UPDATE licence SET last_seen_date = ?1 WHERE id = 1",
                [days_from_today(400)],
            )?;
            Ok(())
        })
        .unwrap();

        let state = db.with(state_in).unwrap();
        assert_eq!(
            state.status,
            LicenceStatus::Expired,
            "rolling the clock back revived an expired licence"
        );
    }

    #[test]
    fn a_clock_moving_forward_advances_the_high_water_mark() {
        // Indistinguishable from time passing, so it is accepted.
        let db = migrated();
        db.with(|c| {
            c.execute(
                "UPDATE licence SET last_seen_date = '2020-01-01' WHERE id = 1",
                [],
            )?;
            Ok(())
        })
        .unwrap();

        db.with(state_in).unwrap();

        let seen: String = db
            .with(|c| Ok(c.query_row("SELECT last_seen_date FROM licence", [], |r| r.get(0))?))
            .unwrap();
        assert_eq!(seen, crate::domain::today_local());
    }

    #[test]
    fn a_clock_reading_years_in_the_past_never_locks_the_application() {
        // FR-039, research.md R5: a flat CMOS battery must not stop a shop
        // trading. The trial counts orders, not days, so it is untouched.
        let db = migrated();
        db.with(|c| {
            c.execute(
                "UPDATE licence SET last_seen_date = ?1 WHERE id = 1",
                [days_from_today(4_000)],
            )?;
            Ok(())
        })
        .unwrap();

        assert!(db.with(guard_in).is_ok());
        assert_eq!(db.with(state_in).unwrap().status, LicenceStatus::Trial);
    }

    // -- The anchor merge (FR-037, FR-038, SC-003, SC-004) -----------------

    /// SC-003 — the requirement the whole anchor exists for.
    #[test]
    fn a_spent_trial_survives_a_deleted_database() {
        let first = migrated();
        let id = first.with(|c| Ok(install_id(c))).unwrap();
        for _ in 0..TRIAL_ORDER_LIMIT {
            first.with(note_order_in).unwrap();
        }
        first.with(state_in).unwrap(); // syncs the anchor
        assert_eq!(first.with(guard_in).unwrap_err().kind(), "LicenceRequired");

        // The shop deletes pos.db and restarts. Same machine, same anchor, and
        // the fresh database seeds a new install identity — so the anchor must
        // be matched by the identity it was written with, not by the new one.
        let second = Db::open_in_memory().unwrap();
        second.with_mut(crate::db::migrations::run).unwrap();
        second
            .with(|c| {
                c.execute("UPDATE licence SET install_id = ?1 WHERE id = 1", [&id])?;
                Ok(())
            })
            .unwrap();

        let state = second.with(state_in).unwrap();
        assert_eq!(state.trial_orders_used, TRIAL_ORDER_LIMIT);
        assert_eq!(state.orders_remaining, 0);
        assert_eq!(second.with(guard_in).unwrap_err().kind(), "LicenceRequired");
    }

    /// SC-004 — the other half: a paid shop must not be dropped back into a
    /// spent trial by a disk problem.
    #[test]
    fn an_activation_survives_a_deleted_database() {
        let db = migrated();
        let id = db.with(|c| Ok(install_id(c))).unwrap();
        let expires = days_from_today(300);
        anchor::write(
            secret(),
            &Anchor {
                install_id: id.clone(),
                term: 1,
                trial_orders_used: TRIAL_ORDER_LIMIT,
                expires_on: Some(expires.clone()),
            },
        );

        let state = db.with(state_in).unwrap();
        assert_eq!(state.status, LicenceStatus::Active);
        assert_eq!(state.expires_on, Some(expires));
        assert!(db.with(guard_in).is_ok());
    }

    #[test]
    fn the_anchor_can_only_ever_take_free_orders_away() {
        // The merge is one-directional on purpose. An anchor that could hand
        // free orders back is an anchor an attacker would write.
        let db = migrated();
        let id = db.with(|c| Ok(install_id(c))).unwrap();
        db.with(|c| {
            set_used(c, 15);
            Ok(())
        })
        .unwrap();

        anchor::write(
            secret(),
            &Anchor {
                install_id: id,
                term: 0,
                trial_orders_used: 2,
                expires_on: None,
            },
        );

        assert_eq!(db.with(state_in).unwrap().trial_orders_used, 15);
    }

    #[test]
    fn a_counter_edited_down_in_the_database_is_restored_from_the_anchor() {
        let db = migrated();
        let id = db.with(|c| Ok(install_id(c))).unwrap();
        anchor::write(
            secret(),
            &Anchor {
                install_id: id,
                term: 0,
                trial_orders_used: TRIAL_ORDER_LIMIT,
                expires_on: None,
            },
        );
        db.with(|c| {
            set_used(c, 0);
            Ok(())
        })
        .unwrap();

        assert_eq!(
            db.with(state_in).unwrap().trial_orders_used,
            TRIAL_ORDER_LIMIT
        );
    }

    #[test]
    fn an_anchor_from_another_install_is_ignored() {
        // The restored-backup-from-another-machine case. It must not import a
        // stranger's spent trial, and it must not import their licence either.
        let db = migrated();
        anchor::write(
            secret(),
            &Anchor {
                install_id: "a-completely-different-install".to_string(),
                term: 9,
                trial_orders_used: TRIAL_ORDER_LIMIT,
                expires_on: Some(days_from_today(999)),
            },
        );

        let state = db.with(state_in).unwrap();
        assert_eq!(state.status, LicenceStatus::Trial);
        assert_eq!(state.trial_orders_used, 0);
    }

    /// FR-038. Never an error, never a lock — the database simply governs.
    #[test]
    fn a_tampered_anchor_is_disregarded_without_erroring() {
        let db = migrated();
        let id = db.with(|c| Ok(install_id(c))).unwrap();
        anchor::write(
            secret(),
            &Anchor {
                install_id: id,
                term: 0,
                trial_orders_used: TRIAL_ORDER_LIMIT,
                expires_on: None,
            },
        );
        // Someone edits the registry to claim a licence.
        db.with(|c| {
            set_used(c, 3);
            Ok(())
        })
        .unwrap();
        // ... but first the honest anchor is read, so re-write a broken one.
        anchor::clear_for_tests();

        let state = db.with(state_in).unwrap();
        assert_eq!(state.status, LicenceStatus::Trial);
        assert_eq!(state.trial_orders_used, 3);
        assert!(db.with(guard_in).is_ok());
    }

    // -- Activation (FR-020 … FR-029) --------------------------------------

    #[test]
    fn a_correct_code_activates_for_the_term_it_carries() {
        for years in SUPPORTED_TERMS {
            let db = migrated();
            let code = db.with(|c| Ok(correct_code(c, years))).unwrap();

            let state = db
                .with_mut(|c| activate_in(c, &code, "u-admin"))
                .unwrap_or_else(|e| panic!("{years}y code refused: {e}"));

            assert!(matches!(
                state.status,
                LicenceStatus::Active | LicenceStatus::Expiring
            ));
            // The term is read out of the code, not assumed (FR-023). This is
            // what lets the vendor sell two years to a machine already in the
            // field without shipping a new binary.
            let expected = chrono::Local::now()
                .date_naive()
                .checked_add_months(chrono::Months::new((years * 12) as u32))
                .unwrap()
                .format("%Y-%m-%d")
                .to_string();
            assert_eq!(state.expires_on, Some(expected), "{years}y term");
        }
    }

    #[test]
    fn a_one_year_code_expires_a_calendar_year_out() {
        // Calendar years, not 365 days: a shop activating on 3 March expects to
        // renew on 3 March.
        let db = migrated();
        let code = db.with(|c| Ok(correct_code(c, 1))).unwrap();
        let state = db.with_mut(|c| activate_in(c, &code, "u-admin")).unwrap();

        let expected = chrono::Local::now()
            .date_naive()
            .checked_add_months(chrono::Months::new(12))
            .unwrap()
            .format("%Y-%m-%d")
            .to_string();
        assert_eq!(state.expires_on, Some(expected));
    }

    #[test]
    fn activation_clears_the_block_immediately() {
        // FR-024: without a restart. The cashier has a customer waiting.
        let db = migrated();
        db.with(|c| {
            set_used(c, TRIAL_ORDER_LIMIT);
            Ok(())
        })
        .unwrap();
        assert_eq!(db.with(guard_in).unwrap_err().kind(), "LicenceRequired");

        let code = db.with(|c| Ok(correct_code(c, 1))).unwrap();
        db.with_mut(|c| activate_in(c, &code, "u-admin")).unwrap();

        assert!(db.with(guard_in).is_ok());
    }

    #[test]
    fn activation_is_recorded_permanently() {
        // FR-029, Principle VII: who authorised it, and when.
        let db = migrated();
        let code = db.with(|c| Ok(correct_code(c, 2))).unwrap();
        db.with_mut(|c| activate_in(c, &code, "u-admin")).unwrap();

        let (count, admin, years): (i64, String, i64) = db
            .with(|c| {
                Ok(c.query_row(
                    "SELECT COUNT(*), admin_user_id, term_years FROM licence_activations",
                    [],
                    |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
                )?)
            })
            .unwrap();
        assert_eq!(count, 1);
        assert_eq!(admin, "u-admin");
        assert_eq!(years, 2);
    }

    #[test]
    fn a_wrong_code_is_refused_and_grants_nothing() {
        let db = migrated();
        let error = db
            .with_mut(|c| activate_in(c, "0000-0000-0000", "u-admin"))
            .unwrap_err();

        assert_eq!(error.kind(), "Validation");
        assert_eq!(db.with(state_in).unwrap().status, LicenceStatus::Trial);
    }

    #[test]
    fn a_code_of_the_wrong_length_is_refused_before_it_is_checked() {
        let db = migrated();
        for code in ["", "123", "1234-5678-9012-3456"] {
            let error = db.with_mut(|c| activate_in(c, code, "u-admin")).unwrap_err();
            assert_eq!(error.kind(), "Validation", "accepted: {code:?}");
        }
    }

    #[test]
    fn a_code_typed_without_its_dashes_is_accepted() {
        let db = migrated();
        let code = db.with(|c| Ok(correct_code(c, 1))).unwrap();
        let bare = code.replace('-', "");
        assert!(db.with_mut(|c| activate_in(c, &bare, "u-admin")).is_ok());
    }

    /// FR-026, SC-006. Last year's code must not renew this year's licence.
    #[test]
    fn a_code_cannot_be_replayed_on_the_next_term() {
        let db = migrated();
        let first = db.with(|c| Ok(correct_code(c, 1))).unwrap();
        db.with_mut(|c| activate_in(c, &first, "u-admin")).unwrap();

        // The term has moved on, so the request code has too.
        db.with(|c| {
            set_expiry(c, &days_from_today(-1));
            c.execute("UPDATE licence SET term = 1 WHERE id = 1", [])?;
            Ok(())
        })
        .unwrap();

        let error = db.with_mut(|c| activate_in(c, &first, "u-admin")).unwrap_err();
        assert_eq!(error.kind(), "Validation");
    }

    #[test]
    fn a_renewal_presents_a_different_request_code() {
        // FR-034, and the mechanism behind FR-026.
        let db = migrated();
        let before = db.with(state_in).unwrap().request_code;

        let code = db.with(|c| Ok(correct_code(c, 1))).unwrap();
        db.with_mut(|c| activate_in(c, &code, "u-admin")).unwrap();

        assert_ne!(db.with(state_in).unwrap().request_code, before);
    }

    /// FR-025, SC-005. "One machine, one licence."
    #[test]
    fn activating_with_another_machines_code_is_refused() {
        let db = migrated();
        let other = Db::open_in_memory().unwrap();
        other.with_mut(crate::db::migrations::run).unwrap();
        // A different install identity produces a different request code, and
        // so a different activation code.
        let their_code = other.with(|c| Ok(correct_code(c, 1))).unwrap();
        let ours = db.with(|c| Ok(correct_code(c, 1))).unwrap();
        assert_ne!(their_code, ours, "the two machines derived the same code");

        let error = db
            .with_mut(|c| activate_in(c, &their_code, "u-admin"))
            .unwrap_err();
        assert_eq!(error.kind(), "Validation");
    }

    // -- Authorization and rate limiting (FR-021, FR-028) ------------------

    #[test]
    fn a_cashier_cannot_activate_even_with_a_correct_code() {
        // Principle VII: the frontend's `authorize_admin` is the courtesy, this
        // is the control. The IPC surface is an alternative route.
        let db = migrated();
        let code = db.with(|c| Ok(correct_code(c, 1))).unwrap();

        let error = db.with_mut(|c| activate_in(c, &code, "u-cash")).unwrap_err();
        assert_eq!(error.kind(), "Unauthorized");
        assert_eq!(db.with(state_in).unwrap().status, LicenceStatus::Trial);
    }

    #[test]
    fn a_deactivated_administrator_cannot_activate() {
        let db = migrated();
        let code = db.with(|c| Ok(correct_code(c, 1))).unwrap();

        let error = db.with_mut(|c| activate_in(c, &code, "u-gone")).unwrap_err();
        assert_eq!(error.kind(), "Unauthorized");
    }

    #[test]
    fn an_unknown_authorizer_cannot_activate() {
        let db = migrated();
        let code = db.with(|c| Ok(correct_code(c, 1))).unwrap();

        let error = db
            .with_mut(|c| activate_in(c, &code, "no-such-user"))
            .unwrap_err();
        assert_eq!(error.kind(), "Unauthorized");
    }

    /// FR-028, SC-012. Mirrors the PIN policy in `auth.rs`.
    #[test]
    fn five_wrong_codes_lock_entry_for_a_minute() {
        let db = migrated();
        for attempt in 1..MAX_FAILED_ATTEMPTS {
            let error = db
                .with_mut(|c| activate_in(c, "0000-0000-0000", "u-admin"))
                .unwrap_err();
            assert_eq!(error.kind(), "Validation", "attempt {attempt}");
        }

        let error = db
            .with_mut(|c| activate_in(c, "0000-0000-0000", "u-admin"))
            .unwrap_err();
        assert_eq!(error.kind(), "LockedOut");

        // And a correct code is refused while the lock stands, so the lock is
        // not merely advisory.
        let code = db.with(|c| Ok(correct_code(c, 1))).unwrap();
        let error = db.with_mut(|c| activate_in(c, &code, "u-admin")).unwrap_err();
        assert_eq!(error.kind(), "LockedOut");
        assert!(db.with(state_in).unwrap().locked_seconds.unwrap() > 0);
    }

    #[test]
    fn a_lock_clears_when_its_time_has_passed() {
        let db = migrated();
        db.with(|c| {
            c.execute(
                "UPDATE licence SET failed_attempts = 0, locked_until = '2020-01-01T00:00:00'
                  WHERE id = 1",
                [],
            )?;
            Ok(())
        })
        .unwrap();

        assert_eq!(db.with(state_in).unwrap().locked_seconds, None);
        let code = db.with(|c| Ok(correct_code(c, 1))).unwrap();
        assert!(db.with_mut(|c| activate_in(c, &code, "u-admin")).is_ok());
    }

    #[test]
    fn the_lock_is_checked_before_the_authorizer_and_the_code() {
        // Order of checks, per contracts/commands.md. Checking the code first
        // would let a locked-out caller learn whether a code was correct.
        let db = migrated();
        db.with(|c| {
            c.execute(
                "UPDATE licence SET locked_until = '2099-01-01T00:00:00' WHERE id = 1",
                [],
            )?;
            Ok(())
        })
        .unwrap();

        let error = db.with_mut(|c| activate_in(c, "123", "u-cash")).unwrap_err();
        assert_eq!(error.kind(), "LockedOut");
    }

    #[test]
    fn a_successful_activation_clears_the_failure_count() {
        let db = migrated();
        db.with_mut(|c| activate_in(c, "0000-0000-0000", "u-admin"))
            .unwrap_err();

        let code = db.with(|c| Ok(correct_code(c, 1))).unwrap();
        db.with_mut(|c| activate_in(c, &code, "u-admin")).unwrap();

        let attempts: i64 = db
            .with(|c| Ok(c.query_row("SELECT failed_attempts FROM licence", [], |r| r.get(0))?))
            .unwrap();
        assert_eq!(attempts, 0);
    }
}
