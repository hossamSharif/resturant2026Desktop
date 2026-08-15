/*!
PIN hashing and the persisted per-user lockout (Constitution Principle VII).

Split across two stories, deliberately — see tasks.md, *Two contract
reassignments this list makes*:

- **Story 1 (T038, T039)**: `hash_pin` / `verify_pin`, below.
  `complete_first_run` creates the first administrator with a PIN (FR-004), so
  Argon2id hashing cannot wait for Story 3.
- **Story 3 (T099, T100)**: the persisted lockout on `users.failed_attempts`
  and `users.locked_until`, which arrives with `sign_in`.

---

**The honest part, stated here so nobody mistakes the KDF for the control.**

A 4-digit PIN has 10,000 candidates and a 6-digit PIN has 1,000,000. At ~50 ms
per verification an attacker holding the database file exhausts the 4-digit
space in minutes and the 6-digit space in hours. **No KDF parameter fixes
that** — the keyspace is the problem, and FR-029 fixes the keyspace.

What the hash actually buys is narrow, and worth being precise about: it stops a
*casual* read of the database file yielding usable PINs. That matters because
FR-030a permits PIN collisions and restaurant staff turnover is high, so a
plaintext column would leak credentials that are still in use.

**The lockout is the real control.** Five failures then 60 seconds caps an
attacker at roughly 300 guesses an hour on the only path the interface exposes,
which puts even the 4-digit space beyond a day of continuous attention at an
unattended till. It is therefore enforced in Rust beside the verification, never
in the frontend; its counter is persisted so restarting the application does not
clear it; and it is per user, so one cashier's fat-fingered PIN cannot lock the
till for everyone (FR-031).

The plaintext PIN exists only as a function parameter inside one command. It is
never logged, never returned, and never written (SC-008).
*/

use argon2::password_hash::{
    rand_core::OsRng, PasswordHash, PasswordHasher, PasswordVerifier, SaltString,
};
use argon2::{Algorithm, Argon2, Params, Version};

use crate::error::{PosError, PosResult};

/// FR-029. Both ends inclusive.
pub const MIN_PIN_LEN: usize = 4;
pub const MAX_PIN_LEN: usize = 6;

/*
 * OWASP's low-memory Argon2id profile (research.md §1). Not a per-call choice
 * and not tuneable from anywhere else in the crate.
 *
 * 19 MiB / t=2 / p=1 lands in the tens of milliseconds on target-class
 * hardware — imperceptible on a sign-in a cashier performs a handful of times
 * per shift, and cheap enough that p=1 does not contend with the UI thread.
 *
 * RFC 9106's first recommendation (2 GiB, t=1, p=4) is sized for offline key
 * derivation, not interactive login, and 2 GiB is not available on a till
 * machine also running a webview.
 */
const MEMORY_KIB: u32 = 19_456;
const TIME_COST: u32 = 2;
const PARALLELISM: u32 = 1;
const OUTPUT_LEN: usize = 32;

fn argon2() -> PosResult<Argon2<'static>> {
    let params = Params::new(MEMORY_KIB, TIME_COST, PARALLELISM, Some(OUTPUT_LEN))
        .map_err(|_| PosError::internal("تهيئة تشفير الرقم السري"))?;
    Ok(Argon2::new(Algorithm::Argon2id, Version::V0x13, params))
}

/// Reject a PIN that is not 4–6 ASCII digits (FR-029).
///
/// Checked before hashing rather than at the interface, because the interface
/// is not a control: the IPC surface is an alternative route, and FR-035's
/// reasoning about administrative commands applies just as well to a PIN
/// arriving from anywhere other than the keypad.
///
/// The message names the rule, not the field — a refusal that says "invalid"
/// leaves the administrator guessing (FR-098).
pub fn validate_pin(pin: &str) -> PosResult<()> {
    if pin.len() < MIN_PIN_LEN || pin.len() > MAX_PIN_LEN {
        return Err(PosError::validation(format!(
            "الرقم السري يجب أن يكون من {MIN_PIN_LEN} إلى {MAX_PIN_LEN} أرقام."
        )));
    }
    if !pin.bytes().all(|b| b.is_ascii_digit()) {
        return Err(PosError::validation(
            "الرقم السري يتكوّن من أرقام فقط.".to_string(),
        ));
    }
    Ok(())
}

/// Hash a PIN into a PHC string for `users.pin_hash`.
///
/// Returns the **full** PHC string — `$argon2id$v=19$m=19456,t=2,p=1$<salt>$<hash>`
/// — never a bare digest. The parameters travel with the hash, so raising the
/// cost later re-verifies existing hashes without a migration and without a
/// flag day.
///
/// The salt is 16 bytes from `OsRng`, unique per user. No pepper: on a
/// single-machine deployment a pepper would sit in the same binary beside the
/// same database, which is ceremony with no adversary cost.
pub fn hash_pin(pin: &str) -> PosResult<String> {
    validate_pin(pin)?;

    let salt = SaltString::generate(&mut OsRng);
    let hash = argon2()?
        .hash_password(pin.as_bytes(), &salt)
        // The error is discarded rather than formatted: it can carry the input
        // it failed on, and that input is a PIN (SC-008).
        .map_err(|_| PosError::internal("تشفير الرقم السري"))?;

    Ok(hash.to_string())
}

/// Verify a PIN against a stored PHC string.
///
/// Returns `Ok(false)` for a wrong PIN — a wrong PIN is an *answer*, not an
/// error, and the caller has to distinguish it from a corrupt hash in order to
/// increment `failed_attempts` correctly (Story 3). A stored hash that will not
/// parse is `Err(Internal)`, because that is a damaged database and not
/// something the cashier can act on by typing more carefully.
///
/// Comparison is the crate's constant-time one.
pub fn verify_pin(pin: &str, phc: &str) -> PosResult<bool> {
    let parsed = PasswordHash::new(phc)
        .map_err(|_| PosError::internal("قراءة الرقم السري المخزّن"))?;

    Ok(argon2()?.verify_password(pin.as_bytes(), &parsed).is_ok())
}

/* ===========================================================================
 * The persisted per-user lockout (T099, FR-031, SC-007)
 *
 * THE REAL CONTROL. See the module header for why the KDF is not.
 * ======================================================================== */

use chrono::{Duration, Local, NaiveDateTime};
use rusqlite::Connection;

/// FR-031. The sixth consecutive wrong PIN is the one that locks.
pub const MAX_ATTEMPTS: i64 = 5;
pub const LOCKOUT_SECONDS: i64 = 60;

/// Seconds remaining on `user_id`'s lockout, or `None` if it is not locked.
///
/// Reads `users.locked_until`, which is **persisted** — restarting the
/// application does not clear a lockout, because an attacker at an unattended
/// till can restart it.
pub fn lockout_remaining(connection: &Connection, user_id: &str) -> PosResult<Option<i64>> {
    let locked_until: Option<String> = connection
        .query_row(
            "SELECT locked_until FROM users WHERE id = ?1",
            [user_id],
            |row| row.get(0),
        )
        .ok()
        .flatten();

    let Some(deadline) = locked_until else {
        return Ok(None);
    };
    let Ok(deadline) = NaiveDateTime::parse_from_str(&deadline, "%Y-%m-%dT%H:%M:%S") else {
        // A damaged timestamp must not lock someone out forever.
        return Ok(None);
    };

    let remaining = (deadline - Local::now().naive_local()).num_seconds();
    Ok(if remaining > 0 { Some(remaining) } else { None })
}

/// Record a failed attempt, locking the user once `MAX_ATTEMPTS` is reached.
///
/// **Per user, never global** — FR-031 and the spec's *lockout during service*
/// edge case are explicit: one cashier fat-fingering their PIN during a rush
/// must not lock the till for everyone. Another user signs in immediately
/// throughout the 60 seconds.
pub fn record_failure(connection: &Connection, user_id: &str) -> PosResult<()> {
    let attempts: i64 = connection
        .query_row(
            "SELECT failed_attempts FROM users WHERE id = ?1",
            [user_id],
            |row| row.get(0),
        )
        .unwrap_or(0)
        + 1;

    if attempts >= MAX_ATTEMPTS {
        let until = (Local::now() + Duration::seconds(LOCKOUT_SECONDS))
            .format("%Y-%m-%dT%H:%M:%S")
            .to_string();
        connection.execute(
            "UPDATE users SET failed_attempts = ?1, locked_until = ?2 WHERE id = ?3",
            rusqlite::params![attempts, until, user_id],
        )?;
    } else {
        connection.execute(
            "UPDATE users SET failed_attempts = ?1 WHERE id = ?2",
            rusqlite::params![attempts, user_id],
        )?;
    }
    Ok(())
}

/// Zero the counter and the deadline. Called on every successful verification.
pub fn clear_failures(connection: &Connection, user_id: &str) -> PosResult<()> {
    connection.execute(
        "UPDATE users SET failed_attempts = 0, locked_until = NULL WHERE id = ?1",
        [user_id],
    )?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    const PIN: &str = "4271";

    #[test]
    fn a_hash_round_trips() {
        let phc = hash_pin(PIN).unwrap();
        assert!(verify_pin(PIN, &phc).unwrap());
    }

    #[test]
    fn a_wrong_pin_is_false_rather_than_an_error() {
        // The caller must be able to tell "wrong PIN" from "damaged hash" in
        // order to increment failed_attempts correctly (FR-031).
        let phc = hash_pin(PIN).unwrap();
        assert!(!verify_pin("4272", &phc).unwrap());
        assert!(!verify_pin("427100", &phc).unwrap());
        assert!(!verify_pin("", &phc).unwrap());
    }

    #[test]
    fn the_stored_value_is_a_phc_string_with_the_research_parameters() {
        // The parameters travel with the hash. If this shape changes, an
        // existing database stops verifying and there is no migration path.
        let phc = hash_pin(PIN).unwrap();
        assert!(phc.starts_with("$argon2id$"), "not argon2id: {phc}");
        assert!(phc.contains("v=19"), "wrong version: {phc}");
        assert!(phc.contains("m=19456"), "wrong memory cost: {phc}");
        assert!(phc.contains("t=2"), "wrong time cost: {phc}");
        assert!(phc.contains("p=1"), "wrong parallelism: {phc}");
    }

    #[test]
    fn no_plaintext_pin_appears_anywhere_in_the_stored_value() {
        // SC-008. The obvious failure — storing the PIN beside its hash, or
        // salting with it — would pass every round-trip test above.
        let phc = hash_pin(PIN).unwrap();
        assert!(!phc.contains(PIN), "the PIN itself is in the stored value");
    }

    #[test]
    fn the_same_pin_hashes_differently_for_two_users() {
        // A per-user salt. Without it, two staff sharing a PIN — which FR-030a
        // explicitly permits — would be visibly identical rows, so reading one
        // hash would tell you who else to try it on.
        let a = hash_pin(PIN).unwrap();
        let b = hash_pin(PIN).unwrap();
        assert_ne!(a, b);
        assert!(verify_pin(PIN, &a).unwrap());
        assert!(verify_pin(PIN, &b).unwrap());
    }

    #[test]
    fn a_pin_outside_four_to_six_digits_is_refused_by_length(/* FR-029 */) {
        for pin in ["", "1", "123", "1234567"] {
            let err = hash_pin(pin).unwrap_err();
            assert_eq!(err.kind(), "Validation", "accepted {pin:?}");
        }
        for pin in ["1234", "12345", "123456"] {
            assert!(hash_pin(pin).is_ok(), "refused {pin:?}");
        }
    }

    #[test]
    fn a_non_digit_pin_is_refused() {
        // The PIN keypad offers digits and حذف only (FR-032), but the IPC
        // surface is an alternative route and is not a control.
        for pin in ["12a4", "12 4", "١٢٣٤"] {
            let err = hash_pin(pin).unwrap_err();
            assert_eq!(err.kind(), "Validation", "accepted {pin:?}");
        }
    }

    #[test]
    fn a_damaged_stored_hash_is_an_error_not_a_silent_false() {
        // A silent `false` here would look exactly like a wrong PIN, so an
        // administrator locked out by a corrupt row would keep retyping a PIN
        // that is correct.
        let err = verify_pin(PIN, "not-a-phc-string").unwrap_err();
        assert_eq!(err.kind(), "Internal");
    }

    #[test]
    fn an_error_message_never_carries_the_pin() {
        // SC-008 again, on the path a `?` actually takes.
        let err = hash_pin("12a4").unwrap_err();
        let json = serde_json::to_string(&err).unwrap();
        assert!(!json.contains("12a4"), "the PIN reached an error message");
    }
}
