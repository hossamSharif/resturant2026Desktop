/*!
The settings key-value store (FR-007, FR-008).

Key-value, one row per setting: **a new capability adds a key, never a table.**
Every key is seeded by migration 001, so `get_settings` returns a complete map
and no screen has to distinguish "never configured" from "does not exist" — an
unset setting is a `NULL` value, not a missing row.
*/

use std::collections::HashMap;

use rusqlite::Connection;
use tauri::State;

use crate::db::Db;
use crate::error::{PosError, PosResult};

/*
 * The keys, named once. Every other module reaches a setting through one of
 * these constants rather than through a string literal, so a typo is a compile
 * error rather than a silently absent setting that reads as "not configured".
 */
pub const RESTAURANT_NAME: &str = "restaurant_name";
pub const LOGO_FILENAME: &str = "logo_filename";
pub const DISCOUNT_THRESHOLD_MINOR: &str = "discount_threshold_minor";
pub const PAPER_DOT_WIDTH: &str = "paper_dot_width";
pub const PRINTER_CONNECTION: &str = "printer_connection";
pub const PRINTER_ADDRESS: &str = "printer_address";
pub const BACKUP_PATH: &str = "backup_path";
pub const BACKUP_NIGHTLY_TIME: &str = "backup_nightly_time";
pub const FIRST_RUN_COMPLETE: &str = "first_run_complete";

/// Every key the interface is allowed to write.
///
/// `set_setting` refuses anything outside this list. Without it the settings
/// table is an arbitrary key-value store reachable from the webview, which is a
/// quieter version of the escape hatch Principle I bans — a command that
/// accepts any key accepts keys nobody has designed a meaning for.
const WRITABLE: &[&str] = &[
    RESTAURANT_NAME,
    LOGO_FILENAME,
    DISCOUNT_THRESHOLD_MINOR,
    PAPER_DOT_WIDTH,
    PRINTER_CONNECTION,
    PRINTER_ADDRESS,
    BACKUP_PATH,
    BACKUP_NIGHTLY_TIME,
];

pub type Settings = HashMap<String, Option<String>>;

/// Read every setting.
pub fn get_all(connection: &Connection) -> PosResult<Settings> {
    let mut statement = connection.prepare("SELECT key, value FROM settings")?;
    let rows = statement.query_map([], |row| {
        Ok((row.get::<_, String>(0)?, row.get::<_, Option<String>>(1)?))
    })?;

    let mut settings = Settings::new();
    for row in rows {
        let (key, value) = row?;
        settings.insert(key, value);
    }
    Ok(settings)
}

/// Read one setting. `None` covers both "unset" and "no such key".
pub fn get(connection: &Connection, key: &str) -> PosResult<Option<String>> {
    let value: Option<Option<String>> = connection
        .query_row("SELECT value FROM settings WHERE key = ?1", [key], |row| {
            row.get(0)
        })
        .ok();
    Ok(value.flatten())
}

/// Read one setting as an `i64`, falling back when unset or unparseable.
///
/// A malformed value falls back rather than erroring: these are written through
/// a numeric keypad, but a hand-edited database must not make the till refuse
/// to open. The fallback is always the safe direction — see the call sites.
pub fn get_i64(connection: &Connection, key: &str, fallback: i64) -> i64 {
    get(connection, key)
        .ok()
        .flatten()
        .and_then(|v| v.trim().parse::<i64>().ok())
        .unwrap_or(fallback)
}

/// Write one setting.
///
/// `INSERT … ON CONFLICT DO UPDATE` rather than `UPDATE`, so a key added by a
/// later migration that somehow did not seed is still writable. There is no
/// `DELETE` path: clearing a setting is writing `NULL` (FR-025, SC-006).
pub fn set(connection: &Connection, key: &str, value: Option<&str>) -> PosResult<()> {
    if !WRITABLE.contains(&key) {
        return Err(PosError::validation(format!(
            "لا يمكن تغيير الإعداد «{key}» من هذه الشاشة."
        )));
    }

    connection.execute(
        "INSERT INTO settings (key, value) VALUES (?1, ?2)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        rusqlite::params![key, value],
    )?;
    Ok(())
}

/* ===========================================================================
 * Commands
 * ======================================================================== */

#[tauri::command]
pub fn get_settings(db: State<'_, Db>) -> PosResult<Settings> {
    db.with(get_all)
}

/// FR-008.
///
/// `user_id` is taken because FR-037 requires every mutating command to name
/// its acting user. **The administrator-only role check arrives with T101**
/// (Story 3), where the guard is written once and applied across every
/// administrative command at the same time — a guard added here in isolation
/// would be a second implementation of the same rule.
#[tauri::command]
pub fn set_setting(
    db: State<'_, Db>,
    key: String,
    value: Option<String>,
    user_id: String,
) -> PosResult<()> {
    let _ = user_id;
    db.with(|connection| set(connection, &key, value.as_deref()))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::Db;

    fn migrated() -> Db {
        let db = Db::open_in_memory().unwrap();
        db.with_mut(|c| crate::db::migrations::run(c)).unwrap();
        db
    }

    #[test]
    fn every_seeded_key_is_present_after_migration() {
        let db = migrated();
        let settings = db.with(get_all).unwrap();

        for key in [
            RESTAURANT_NAME,
            LOGO_FILENAME,
            DISCOUNT_THRESHOLD_MINOR,
            PAPER_DOT_WIDTH,
            PRINTER_CONNECTION,
            PRINTER_ADDRESS,
            BACKUP_PATH,
            BACKUP_NIGHTLY_TIME,
            FIRST_RUN_COMPLETE,
        ] {
            assert!(settings.contains_key(key), "{key} missing from the map");
        }
    }

    #[test]
    fn an_unset_setting_is_a_null_value_not_a_missing_key() {
        // The property the whole key-value shape depends on: a screen reading
        // `restaurant_name` before first run gets Some(None), not None.
        let db = migrated();
        let settings = db.with(get_all).unwrap();
        assert_eq!(settings.get(RESTAURANT_NAME), Some(&None));
    }

    #[test]
    fn a_written_value_reads_back() {
        let db = migrated();
        db.with(|c| set(c, RESTAURANT_NAME, Some("مطعم النيل"))).unwrap();
        assert_eq!(
            db.with(|c| get(c, RESTAURANT_NAME)).unwrap(),
            Some("مطعم النيل".to_string())
        );
    }

    #[test]
    fn clearing_a_setting_writes_null_rather_than_removing_the_row() {
        // FR-025 / SC-006 in miniature: there is no DELETE anywhere, and the
        // key has to survive so `get_all` stays complete.
        let db = migrated();
        db.with(|c| set(c, PRINTER_ADDRESS, Some("192.168.1.50:9100"))).unwrap();
        db.with(|c| set(c, PRINTER_ADDRESS, None)).unwrap();

        let settings = db.with(get_all).unwrap();
        assert_eq!(settings.get(PRINTER_ADDRESS), Some(&None));
    }

    #[test]
    fn an_unknown_key_is_refused() {
        // Otherwise `settings` is an arbitrary key-value store reachable from
        // the webview — a quieter version of the escape hatch Principle I bans.
        let db = migrated();
        let err = db.with(|c| set(c, "arbitrary_key", Some("x"))).unwrap_err();
        assert_eq!(err.kind(), "Validation");
    }

    #[test]
    fn first_run_complete_is_not_writable_through_set_setting() {
        // It is written only by `complete_first_run`, inside the same
        // transaction that inserts the first administrator (FR-006). A settings
        // screen able to flip it could produce a configured restaurant with no
        // administrator, which is exactly the state that transaction exists to
        // make unreachable.
        let db = migrated();
        let err = db.with(|c| set(c, FIRST_RUN_COMPLETE, Some("0"))).unwrap_err();
        assert_eq!(err.kind(), "Validation");
    }

    #[test]
    fn a_malformed_numeric_setting_falls_back_rather_than_failing() {
        let db = migrated();
        db.with(|c| set(c, DISCOUNT_THRESHOLD_MINOR, Some("not a number")))
            .unwrap();
        assert_eq!(db.with(|c| Ok(get_i64(c, DISCOUNT_THRESHOLD_MINOR, 0))).unwrap(), 0);
    }

    #[test]
    fn the_seeded_discount_threshold_is_zero_the_conservative_direction() {
        // FR-051: at or below the threshold needs no authorization. Seeding it
        // at 0 means every discount is authorized until an administrator
        // decides otherwise — rather than an invented threshold quietly
        // permitting unauthorized ones on day one.
        let db = migrated();
        assert_eq!(
            db.with(|c| Ok(get_i64(c, DISCOUNT_THRESHOLD_MINOR, -1))).unwrap(),
            0
        );
    }
}
