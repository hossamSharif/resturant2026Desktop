/*!
People and access (FR-027 … FR-031, FR-036).

**Story 3 fills this module** — `list_active_users`, `list_users`, `save_user`,
`reset_pin`, `set_user_active`, `sign_in`, `authorize_admin` (T102–T108), and
the FR-036 last-administrator guard.

What exists now is the row shape alone, because `complete_first_run` returns a
`User` and it belongs to Story 1 (FR-004). Putting the struct here rather than
in `system.rs` means Story 3 extends this file instead of moving a type between
modules and touching every import on the way.
*/

use rusqlite::Row;
use serde::{Deserialize, Serialize};

use crate::error::{PosError, PosResult};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum UserRole {
    Admin,
    Cashier,
}

impl UserRole {
    /// The `users.role` CHECK constraint permits exactly these two.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Admin => "admin",
            Self::Cashier => "cashier",
        }
    }

    pub fn parse(value: &str) -> PosResult<Self> {
        match value {
            "admin" => Ok(Self::Admin),
            "cashier" => Ok(Self::Cashier),
            other => Err(PosError::internal(format!("قراءة صلاحية غير معروفة ({other})"))),
        }
    }
}

/// A user as the interface sees one.
///
/// **No `pin_hash`, and no lockout state.** Not an omission — this struct is
/// what crosses IPC, and neither the hash nor `failed_attempts` has any screen
/// that should show it. Shipping the lockout state would also tell an attacker
/// at an unattended till which account is worth continuing on (SC-008).
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct User {
    pub id: String,
    pub name: String,
    pub role: UserRole,
    pub is_active: bool,
}

impl User {
    /// Map a row selected as `id, name, role, is_active`, in that order.
    pub fn from_row(row: &Row<'_>) -> rusqlite::Result<Self> {
        let role: String = row.get(2)?;
        Ok(Self {
            id: row.get(0)?,
            name: row.get(1)?,
            role: UserRole::parse(&role).unwrap_or(UserRole::Cashier),
            is_active: row.get::<_, i64>(3)? != 0,
        })
    }

    /// The column list `from_row` expects. Named once so a `SELECT` and its
    /// mapper cannot drift apart.
    pub const COLUMNS: &'static str = "id, name, role, is_active";
}

/* ===========================================================================
 * Story 3 — T102 … T108
 * ======================================================================== */

use rusqlite::Connection;
use tauri::State;

use crate::auth;
use crate::db::Db;
use crate::domain::new_id;

/// What the sign-in tiles render from (FR-030).
///
/// **No hash and no lockout state**, and that is a control rather than tidiness:
/// shipping the lockout here would tell an attacker at an unattended till which
/// account is worth continuing on.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UserTile {
    pub id: String,
    pub name: String,
    pub role: UserRole,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Session {
    pub user_id: String,
    pub name: String,
    pub role: UserRole,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthorizedBy {
    pub user_id: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UserInput {
    pub id: Option<String>,
    pub name: String,
    pub role: UserRole,
    /// Present only on insert. Changing a PIN is `reset_pin` (FR-027).
    pub pin: Option<String>,
}

fn fetch(connection: &Connection, id: &str) -> PosResult<User> {
    let sql = format!("SELECT {} FROM users WHERE id = ?1", User::COLUMNS);
    connection
        .query_row(&sql, [id], User::from_row)
        .map_err(|_| PosError::not_found("المستخدم"))
}

pub fn list_active_in(connection: &Connection) -> PosResult<Vec<UserTile>> {
    let mut statement = connection
        .prepare("SELECT id, name, role FROM users WHERE is_active = 1 ORDER BY name")?;
    let rows = statement.query_map([], |row| {
        let role: String = row.get(2)?;
        Ok(UserTile {
            id: row.get(0)?,
            name: row.get(1)?,
            role: UserRole::parse(&role).unwrap_or(UserRole::Cashier),
        })
    })?;
    Ok(rows.collect::<rusqlite::Result<Vec<_>>>()?)
}

pub fn list_in(connection: &Connection, include_inactive: bool) -> PosResult<Vec<User>> {
    let sql = format!(
        "SELECT {} FROM users {} ORDER BY name",
        User::COLUMNS,
        if include_inactive { "" } else { "WHERE is_active = 1" },
    );
    let mut statement = connection.prepare(&sql)?;
    let rows = statement.query_map([], User::from_row)?;
    Ok(rows.collect::<rusqlite::Result<Vec<_>>>()?)
}

/// How many active administrators exist, excluding `excluding_id`.
///
/// The single query FR-036 rests on, in both directions — demotion and
/// deactivation — so the rule has one implementation rather than two.
fn other_active_admins(connection: &Connection, excluding_id: &str) -> PosResult<i64> {
    Ok(connection.query_row(
        "SELECT COUNT(*) FROM users
         WHERE role = 'admin' AND is_active = 1 AND id <> ?1",
        [excluding_id],
        |row| row.get(0),
    )?)
}

/// FR-036, with a message that names *why* (FR-098).
fn refuse_last_admin() -> PosError {
    PosError::validation(
        "لا يمكن إيقاف آخر مدير أو تغيير صلاحيته. عيّن مديرًا آخر أولًا.".to_string(),
    )
}

/// FR-027, FR-028, FR-036.
pub fn save_in(connection: &Connection, input: &UserInput) -> PosResult<User> {
    let name = input.name.trim();
    if name.is_empty() {
        return Err(PosError::validation("اكتب اسم المستخدم.".to_string()));
    }

    match &input.id {
        Some(id) => {
            // FR-036, demotion half: the last active administrator cannot
            // become a cashier. Checked before the write, because the check is
            // about the state the write would produce.
            let existing = fetch(connection, id)?;
            if existing.role == UserRole::Admin
                && input.role == UserRole::Cashier
                && other_active_admins(connection, id)? == 0
            {
                return Err(refuse_last_admin());
            }

            connection.execute(
                "UPDATE users SET name = ?1, role = ?2 WHERE id = ?3",
                rusqlite::params![name, input.role.as_str(), id],
            )?;
            fetch(connection, id)
        }
        None => {
            let pin = input.pin.as_deref().unwrap_or_default();
            let pin_hash = auth::hash_pin(pin)?;
            let id = new_id();
            connection.execute(
                "INSERT INTO users (id, name, role, pin_hash) VALUES (?1, ?2, ?3, ?4)",
                rusqlite::params![id, name, input.role.as_str(), pin_hash],
            )?;
            fetch(connection, &id)
        }
    }
}

/// FR-027, FR-029. Stores only the Argon2id PHC string.
pub fn reset_pin_in(
    connection: &Connection,
    target_user_id: &str,
    new_pin: &str,
) -> PosResult<()> {
    let hash = auth::hash_pin(new_pin)?;
    let changed = connection.execute(
        "UPDATE users SET pin_hash = ?1, failed_attempts = 0, locked_until = NULL
         WHERE id = ?2",
        rusqlite::params![hash, target_user_id],
    )?;
    if changed == 0 {
        return Err(PosError::not_found("المستخدم"));
    }
    Ok(())
}

/// FR-025, FR-036.
pub fn set_active_in(
    connection: &Connection,
    id: &str,
    active: bool,
) -> PosResult<User> {
    if !active {
        let existing = fetch(connection, id)?;
        if existing.role == UserRole::Admin && other_active_admins(connection, id)? == 0 {
            return Err(refuse_last_admin());
        }
    }

    let changed = connection.execute(
        "UPDATE users SET is_active = ?1 WHERE id = ?2",
        rusqlite::params![i64::from(active), id],
    )?;
    if changed == 0 {
        return Err(PosError::not_found("المستخدم"));
    }
    fetch(connection, id)
}

/// Verify a PIN against a user, applying the persisted lockout.
///
/// The order matters and is fixed here: **lockout first, then verify.** Testing
/// the PIN first would let an attacker keep learning "wrong" during a lockout,
/// which is most of what the lockout is for.
fn verify_with_lockout(connection: &Connection, user_id: &str, pin: &str) -> PosResult<User> {
    if let Some(seconds) = auth::lockout_remaining(connection, user_id)? {
        return Err(PosError::locked_out(seconds));
    }

    let stored: Option<(String, i64)> = connection
        .query_row(
            "SELECT pin_hash, is_active FROM users WHERE id = ?1",
            [user_id],
            |row| Ok((row.get::<_, String>(0)?, row.get::<_, i64>(1)?)),
        )
        .ok();

    // An unknown or inactive user is `Unauthorized`, the same as a wrong PIN.
    // Distinguishing them tells an attacker which half to keep guessing.
    let Some((hash, active)) = stored else {
        return Err(PosError::unauthorized());
    };
    if active == 0 {
        return Err(PosError::unauthorized());
    }

    if !auth::verify_pin(pin, &hash)? {
        auth::record_failure(connection, user_id)?;
        // Re-read: if THAT failure was the one that locked, say so rather than
        // making the user discover it on the next attempt.
        if let Some(seconds) = auth::lockout_remaining(connection, user_id)? {
            return Err(PosError::locked_out(seconds));
        }
        return Err(PosError::unauthorized());
    }

    auth::clear_failures(connection, user_id)?;
    fetch(connection, user_id)
}

/// FR-030, FR-031.
pub fn sign_in_in(connection: &Connection, user_id: &str, pin: &str) -> PosResult<Session> {
    let user = verify_with_lockout(connection, user_id, pin)?;
    Ok(Session {
        user_id: user.id,
        name: user.name,
        role: user.role,
    })
}

/// FR-051, FR-064 — the single primitive behind the over-threshold discount and
/// the void.
///
/// Verifies that the named user is an **active administrator** and that the PIN
/// matches, and returns their id for recording. Subject to the same lockout as
/// `sign_in`: an authorization prompt would otherwise be an unlimited oracle
/// against every administrator's PIN.
pub fn authorize_admin_in(
    connection: &Connection,
    admin_user_id: &str,
    pin: &str,
) -> PosResult<AuthorizedBy> {
    let user = verify_with_lockout(connection, admin_user_id, pin)?;
    if user.role != UserRole::Admin {
        return Err(PosError::unauthorized());
    }
    Ok(AuthorizedBy { user_id: user.id })
}

/* ===========================================================================
 * Commands
 * ======================================================================== */

/// Not guarded: this feeds the sign-in tiles, and there is nobody signed in yet.
#[tauri::command]
pub fn list_active_users(db: State<'_, Db>) -> PosResult<Vec<UserTile>> {
    db.with(list_active_in)
}

#[tauri::command]
pub fn list_users(db: State<'_, Db>, include_inactive: bool) -> PosResult<Vec<User>> {
    db.with(|c| list_in(c, include_inactive))
}

#[tauri::command]
pub fn save_user(db: State<'_, Db>, user: UserInput, user_id: String) -> PosResult<User> {
    crate::domain::require_admin(&db, &user_id)?;
    db.with(|c| save_in(c, &user))
}

#[tauri::command]
pub fn reset_pin(
    db: State<'_, Db>,
    target_user_id: String,
    new_pin: String,
    user_id: String,
) -> PosResult<()> {
    crate::domain::require_admin(&db, &user_id)?;
    db.with(|c| reset_pin_in(c, &target_user_id, &new_pin))
}

#[tauri::command]
pub fn set_user_active(
    db: State<'_, Db>,
    id: String,
    active: bool,
    user_id: String,
) -> PosResult<User> {
    crate::domain::require_admin(&db, &user_id)?;
    db.with(|c| set_active_in(c, &id, active))
}

/// Not guarded — it is how you become someone.
#[tauri::command]
pub fn sign_in(db: State<'_, Db>, user_id: String, pin: String) -> PosResult<Session> {
    db.with(|c| sign_in_in(c, &user_id, &pin))
}

/// Not guarded by `require_admin` — it *is* the administrator check, and the
/// caller is a cashier by definition.
#[tauri::command]
pub fn authorize_admin(
    db: State<'_, Db>,
    admin_user_id: String,
    pin: String,
) -> PosResult<AuthorizedBy> {
    db.with(|c| authorize_admin_in(c, &admin_user_id, &pin))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_role_round_trips_through_its_stored_string() {
        for role in [UserRole::Admin, UserRole::Cashier] {
            assert_eq!(UserRole::parse(role.as_str()).unwrap(), role);
        }
    }

    #[test]
    fn a_role_serialises_lowercase_to_match_the_check_constraint() {
        let json = serde_json::to_string(&UserRole::Admin).unwrap();
        assert_eq!(json, "\"admin\"");
    }

    #[test]
    fn the_serialised_user_carries_no_hash_and_no_lockout_state() {
        // SC-008. This is the struct that crosses IPC; if a field is ever added
        // to it carelessly, this fails rather than leaking quietly.
        let json = serde_json::to_value(User {
            id: "u1".into(),
            name: "حسن".into(),
            role: UserRole::Admin,
            is_active: true,
        })
        .unwrap();

        let keys: Vec<&String> = json.as_object().unwrap().keys().collect();
        assert_eq!(keys.len(), 4, "unexpected fields on User: {keys:?}");
        assert!(json.get("pinHash").is_none());
        assert!(json.get("failedAttempts").is_none());
        assert!(json.get("lockedUntil").is_none());
    }

    /* -- Story 3 ------------------------------------------------------- */

    fn migrated() -> Db {
        let db = Db::open_in_memory().unwrap();
        db.with_mut(crate::db::migrations::run).unwrap();
        db
    }

    fn add(db: &Db, name: &str, role: UserRole, pin: &str) -> String {
        db.with(|c| {
            save_in(
                c,
                &UserInput {
                    id: None,
                    name: name.into(),
                    role,
                    pin: Some(pin.into()),
                },
            )
        })
        .unwrap()
        .id
    }

    #[test]
    fn a_correct_pin_signs_in_and_a_wrong_one_does_not() {
        let db = migrated();
        let id = add(&db, "حسن", UserRole::Admin, "4271");

        let session = db.with(|c| sign_in_in(c, &id, "4271")).unwrap();
        assert_eq!(session.role, UserRole::Admin);
        assert_eq!(session.name, "حسن");

        let err = db.with(|c| sign_in_in(c, &id, "0000")).unwrap_err();
        assert_eq!(err.kind(), "Unauthorized");
    }

    #[test]
    fn the_sixth_consecutive_wrong_pin_locks_that_user(/* SC-007, FR-031 */) {
        let db = migrated();
        let id = add(&db, "حسن", UserRole::Cashier, "4271");

        // Five wrong attempts. The fifth is the one that trips the lock, so the
        // SIXTH attempt is refused as LockedOut rather than Unauthorized.
        for _ in 0..(auth::MAX_ATTEMPTS - 1) {
            assert_eq!(
                db.with(|c| sign_in_in(c, &id, "0000")).unwrap_err().kind(),
                "Unauthorized"
            );
        }
        assert_eq!(
            db.with(|c| sign_in_in(c, &id, "0000")).unwrap_err().kind(),
            "LockedOut"
        );

        // And the CORRECT PIN is refused too, or the lockout would be advisory.
        let err = db.with(|c| sign_in_in(c, &id, "4271")).unwrap_err();
        assert_eq!(err.kind(), "LockedOut");
        let json = serde_json::to_value(&err).unwrap();
        assert!(json["seconds_remaining"].as_i64().unwrap() > 0);
    }

    #[test]
    fn a_lockout_survives_a_restart(/* FR-031 — persisted, not in memory */) {
        // The whole reason the counter is a column. An attacker at an
        // unattended till can restart the application.
        let temp = tempfile::tempdir().unwrap();
        let paths = crate::db::paths::DataPaths::at(temp.path());

        let id = {
            let db = Db::open(paths.clone()).unwrap();
            db.with_mut(crate::db::migrations::run).unwrap();
            let id = add(&db, "حسن", UserRole::Cashier, "4271");
            for _ in 0..auth::MAX_ATTEMPTS {
                let _ = db.with(|c| sign_in_in(c, &id, "0000"));
            }
            id
        }; // connection dropped — the application has "restarted"

        let db = Db::open(paths).unwrap();
        let err = db.with(|c| sign_in_in(c, &id, "4271")).unwrap_err();
        assert_eq!(err.kind(), "LockedOut", "the lockout did not survive a restart");
    }

    #[test]
    fn another_user_signs_in_throughout_the_lockout(/* SC-007 */) {
        // The spec's *lockout during service* edge case: one cashier
        // fat-fingering their PIN during a rush must not lock the till for
        // everyone. This is why the lockout is per user and never global.
        let db = migrated();
        let locked = add(&db, "حسن", UserRole::Cashier, "4271");
        let other = add(&db, "فاطمة", UserRole::Cashier, "1122");

        for _ in 0..auth::MAX_ATTEMPTS {
            let _ = db.with(|c| sign_in_in(c, &locked, "0000"));
        }

        assert_eq!(
            db.with(|c| sign_in_in(c, &locked, "4271")).unwrap_err().kind(),
            "LockedOut"
        );
        assert!(db.with(|c| sign_in_in(c, &other, "1122")).is_ok());
    }

    #[test]
    fn a_successful_sign_in_zeroes_the_counter() {
        let db = migrated();
        let id = add(&db, "حسن", UserRole::Cashier, "4271");

        for _ in 0..(auth::MAX_ATTEMPTS - 1) {
            let _ = db.with(|c| sign_in_in(c, &id, "0000"));
        }
        db.with(|c| sign_in_in(c, &id, "4271")).unwrap();

        let attempts: i64 = db
            .with(|c| {
                Ok(c.query_row("SELECT failed_attempts FROM users WHERE id = ?1", [&id], |r| {
                    r.get(0)
                })?)
            })
            .unwrap();
        assert_eq!(attempts, 0);
    }

    #[test]
    fn two_users_sharing_a_pin_sign_in_as_themselves(/* FR-030a */) {
        // A collision is harmless because identity is chosen BEFORE the PIN is
        // entered, and refusing one would be a defect.
        let db = migrated();
        let hassan = add(&db, "حسن", UserRole::Admin, "4271");
        let fatima = add(&db, "فاطمة", UserRole::Cashier, "4271");

        assert_eq!(db.with(|c| sign_in_in(c, &hassan, "4271")).unwrap().name, "حسن");
        assert_eq!(
            db.with(|c| sign_in_in(c, &fatima, "4271")).unwrap().role,
            UserRole::Cashier
        );
    }

    #[test]
    fn the_last_active_administrator_cannot_be_deactivated(/* FR-036 */) {
        let db = migrated();
        let admin = add(&db, "حسن", UserRole::Admin, "4271");
        add(&db, "فاطمة", UserRole::Cashier, "1122");

        let err = db.with(|c| set_active_in(c, &admin, false)).unwrap_err();
        assert_eq!(err.kind(), "Validation");
        assert!(db.with(|c| fetch(c, &admin)).unwrap().is_active);
    }

    #[test]
    fn the_last_active_administrator_cannot_be_demoted(/* FR-036, other direction */) {
        let db = migrated();
        let admin = add(&db, "حسن", UserRole::Admin, "4271");

        let err = db
            .with(|c| {
                save_in(
                    c,
                    &UserInput {
                        id: Some(admin.clone()),
                        name: "حسن".into(),
                        role: UserRole::Cashier,
                        pin: None,
                    },
                )
            })
            .unwrap_err();
        assert_eq!(err.kind(), "Validation");
        assert_eq!(db.with(|c| fetch(c, &admin)).unwrap().role, UserRole::Admin);
    }

    #[test]
    fn an_administrator_can_be_deactivated_once_another_exists() {
        // The rule is "the LAST one", not "an administrator".
        let db = migrated();
        let first = add(&db, "حسن", UserRole::Admin, "4271");
        add(&db, "عثمان", UserRole::Admin, "1122");

        assert!(db.with(|c| set_active_in(c, &first, false)).is_ok());
    }

    #[test]
    fn a_deactivated_administrator_does_not_count_toward_the_last_one() {
        let db = migrated();
        let active = add(&db, "حسن", UserRole::Admin, "4271");
        let spare = add(&db, "عثمان", UserRole::Admin, "1122");
        db.with(|c| set_active_in(c, &spare, false)).unwrap();

        // `spare` exists but is inactive, so `active` is genuinely the last one.
        let err = db.with(|c| set_active_in(c, &active, false)).unwrap_err();
        assert_eq!(err.kind(), "Validation");
    }

    #[test]
    fn authorize_admin_refuses_a_cashier_even_with_the_right_pin(/* FR-064 */) {
        // A cashier cannot self-authorize a void or an over-threshold discount.
        let db = migrated();
        add(&db, "حسن", UserRole::Admin, "9999");
        let cashier = add(&db, "فاطمة", UserRole::Cashier, "1122");

        let err = db
            .with(|c| authorize_admin_in(c, &cashier, "1122"))
            .unwrap_err();
        assert_eq!(err.kind(), "Unauthorized");
    }

    #[test]
    fn authorize_admin_accepts_an_active_administrator_and_returns_their_id() {
        let db = migrated();
        let admin = add(&db, "حسن", UserRole::Admin, "9999");

        let authorized = db.with(|c| authorize_admin_in(c, &admin, "9999")).unwrap();
        assert_eq!(authorized.user_id, admin);
    }

    #[test]
    fn authorize_admin_is_subject_to_the_same_lockout(/* research.md §1 */) {
        // Otherwise the authorization prompt is an unlimited oracle against
        // every administrator's PIN — reachable from the till, mid-sale.
        let db = migrated();
        let admin = add(&db, "حسن", UserRole::Admin, "9999");

        for _ in 0..auth::MAX_ATTEMPTS {
            let _ = db.with(|c| authorize_admin_in(c, &admin, "0000"));
        }
        let err = db.with(|c| authorize_admin_in(c, &admin, "9999")).unwrap_err();
        assert_eq!(err.kind(), "LockedOut");
    }

    #[test]
    fn an_inactive_user_cannot_sign_in() {
        let db = migrated();
        add(&db, "حسن", UserRole::Admin, "4271");
        let cashier = add(&db, "فاطمة", UserRole::Cashier, "1122");
        db.with(|c| set_active_in(c, &cashier, false)).unwrap();

        let err = db.with(|c| sign_in_in(c, &cashier, "1122")).unwrap_err();
        assert_eq!(err.kind(), "Unauthorized");
    }

    #[test]
    fn list_active_users_returns_no_hash_and_no_lockout_state(/* FR-030, SC-008 */) {
        let db = migrated();
        let id = add(&db, "حسن", UserRole::Admin, "4271");
        for _ in 0..auth::MAX_ATTEMPTS {
            let _ = db.with(|c| sign_in_in(c, &id, "0000"));
        }

        let tiles = db.with(list_active_in).unwrap();
        let json = serde_json::to_value(&tiles).unwrap();
        let keys: Vec<&String> = json[0].as_object().unwrap().keys().collect();
        assert_eq!(keys.len(), 3, "unexpected fields on UserTile: {keys:?}");
        assert!(!json.to_string().contains("argon2"));
        assert!(!json.to_string().contains("lockedUntil"));
    }

    #[test]
    fn resetting_a_pin_clears_a_lockout_and_stores_only_a_hash() {
        // The only recovery path FR-027 offers: another administrator resets it.
        let db = migrated();
        let admin = add(&db, "حسن", UserRole::Admin, "4271");
        let cashier = add(&db, "فاطمة", UserRole::Cashier, "1122");
        for _ in 0..auth::MAX_ATTEMPTS {
            let _ = db.with(|c| sign_in_in(c, &cashier, "0000"));
        }
        let _ = admin;

        db.with(|c| reset_pin_in(c, &cashier, "3344")).unwrap();
        assert!(db.with(|c| sign_in_in(c, &cashier, "3344")).is_ok());

        let hash: String = db
            .with(|c| Ok(c.query_row("SELECT pin_hash FROM users WHERE id = ?1", [&cashier], |r| r.get(0))?))
            .unwrap();
        assert!(hash.starts_with("$argon2id$"));
        assert!(!hash.contains("3344"));
    }

    #[test]
    fn require_admin_refuses_a_cashier_and_an_unknown_id(/* T101, SC-009 */) {
        // Role enforcement is server-side. The interface also hides these
        // destinations, but hiding is the courtesy and this is the control —
        // the IPC surface is an alternative route.
        let db = migrated();
        add(&db, "حسن", UserRole::Admin, "4271");
        let cashier = add(&db, "فاطمة", UserRole::Cashier, "1122");

        assert_eq!(
            crate::domain::require_admin(&db, &cashier).unwrap_err().kind(),
            "Unauthorized"
        );
        assert_eq!(
            crate::domain::require_admin(&db, "no-such-user").unwrap_err().kind(),
            "Unauthorized"
        );
    }

    #[test]
    fn require_admin_refuses_a_deactivated_administrator() {
        let db = migrated();
        add(&db, "حسن", UserRole::Admin, "4271");
        let spare = add(&db, "عثمان", UserRole::Admin, "1122");
        db.with(|c| set_active_in(c, &spare, false)).unwrap();

        assert_eq!(
            crate::domain::require_admin(&db, &spare).unwrap_err().kind(),
            "Unauthorized"
        );
    }
}
