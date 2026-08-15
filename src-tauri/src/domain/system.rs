/*!
Startup, first run, and backup (FR-001 … FR-013).

The five commands the application opens with. `contracts/commands.md` fixes
their order and it is not re-derived per screen:

```text
1. run_migrations
2. run_backup(force: false)     ← non-fatal, ALWAYS
3. get_first_run_state          ← wizard if incomplete
4. get_settings
5. list_active_users            ← sign-in
6. get_open_shift               ← till, or the open-shift prompt
```

**Step 2 must not be able to block step 3.** That is why `run_backup` returns a
`BackupOutcome` with no error variant rather than a `Result` the launch path has
to survive (FR-013).
*/

use std::path::PathBuf;

use rusqlite::Connection;
use serde::Serialize;
use tauri::State;

use crate::auth;
use crate::db::backup::{self, BackupFile, BackupOutcome};
use crate::db::{migrations, Db};
use crate::domain::users::{User, UserRole};
use crate::domain::{new_id, settings};
use crate::error::{PosError, PosResult};

pub use migrations::MigrationReport;

/// FR-004, FR-006.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct FirstRunState {
    pub complete: bool,
    pub restaurant_name: Option<String>,
}

/* ===========================================================================
 * Migrations
 * ======================================================================== */

/// FR-001, FR-002, FR-003, SC-002.
///
/// Idempotent: a second call applies nothing and returns an empty `applied`.
#[tauri::command]
pub fn run_migrations(db: State<'_, Db>) -> PosResult<MigrationReport> {
    db.with_mut(migrations::run)
}

/* ===========================================================================
 * First run
 * ======================================================================== */

pub fn first_run_state(connection: &Connection) -> PosResult<FirstRunState> {
    let complete = settings::get(connection, settings::FIRST_RUN_COMPLETE)?
        .as_deref()
        == Some("1");
    Ok(FirstRunState {
        complete,
        restaurant_name: settings::get(connection, settings::RESTAURANT_NAME)?,
    })
}

/// FR-004, FR-006.
#[tauri::command]
pub fn get_first_run_state(db: State<'_, Db>) -> PosResult<FirstRunState> {
    db.with(first_run_state)
}

/// FR-004, FR-005, FR-006 — **the restaurant name, the first administrator, and
/// the completion flag, in ONE transaction.**
///
/// That atomicity is the whole requirement. There is no interleaving that
/// yields a configured restaurant with no administrator, so an interrupted
/// wizard resumes cleanly rather than leaving an installation nobody can
/// administer and which FR-027 offers no recovery path out of.
///
/// FR-005 is satisfied by absence: there is no seeded account and no default
/// PIN anywhere in this codebase, and this is the only path that creates the
/// first one.
#[tauri::command]
pub fn complete_first_run(
    db: State<'_, Db>,
    restaurant_name: String,
    admin_name: String,
    pin: String,
) -> PosResult<User> {
    db.with_mut(|connection| {
        complete_first_run_tx(connection, &restaurant_name, &admin_name, &pin, false)
    })
}

/// The transaction proper.
///
/// `interrupt_before_commit` is a **test seam**, and it is a real one rather
/// than a convenience: FR-006's guarantee is about what is on disk after the
/// process dies mid-wizard, and the only honest way to assert that in-process
/// is to abandon the transaction at exactly that point. The command above
/// always passes `false`; nothing else can reach this function.
fn complete_first_run_tx(
    connection: &mut Connection,
    restaurant_name: &str,
    admin_name: &str,
    pin: &str,
    interrupt_before_commit: bool,
) -> PosResult<User> {
    if first_run_state(connection)?.complete {
        return Err(PosError::conflict(
            "تم إعداد المطعم بالفعل. سجّل الدخول بحساب المدير.".to_string(),
        ));
    }

    let restaurant_name = restaurant_name.trim();
    if restaurant_name.is_empty() {
        return Err(PosError::validation("اكتب اسم المطعم.".to_string()));
    }
    let admin_name = admin_name.trim();
    if admin_name.is_empty() {
        return Err(PosError::validation("اكتب اسم المدير.".to_string()));
    }

    // Hashed BEFORE the transaction opens. Argon2id at m=19456 takes tens of
    // milliseconds, and holding a write transaction across it would be holding
    // a lock for no reason. It also means a rejected PIN (FR-029) refuses
    // without ever having opened one.
    let pin_hash = auth::hash_pin(pin)?;

    let tx = connection.transaction()?;

    let user = User {
        id: new_id(),
        name: admin_name.to_string(),
        // FR-004: the first user is an administrator, always. There is nobody
        // to promote them later.
        role: UserRole::Admin,
        is_active: true,
    };

    tx.execute(
        "INSERT INTO users (id, name, role, pin_hash) VALUES (?1, ?2, ?3, ?4)",
        rusqlite::params![user.id, user.name, user.role.as_str(), pin_hash],
    )?;

    tx.execute(
        "UPDATE settings SET value = ?1 WHERE key = ?2",
        rusqlite::params![restaurant_name, settings::RESTAURANT_NAME],
    )?;

    tx.execute(
        "UPDATE settings SET value = '1' WHERE key = ?1",
        [settings::FIRST_RUN_COMPLETE],
    )?;

    if interrupt_before_commit {
        // Dropped without commit — SQLite rolls it back, which is exactly what
        // a killed process produces.
        return Err(PosError::internal("محاكاة انقطاع"));
    }

    tx.commit()?;
    Ok(user)
}

/* ===========================================================================
 * Backup
 * ======================================================================== */

/// Where backups go: the configured `backup_path`, or a directory beside the
/// database. Resolved per call rather than cached, so changing the setting
/// takes effect without a restart.
fn backup_directory(db: &Db, connection: &Connection) -> PathBuf {
    let configured = settings::get(connection, settings::BACKUP_PATH)
        .ok()
        .flatten();
    db.paths().backups(configured.as_deref())
}

/// FR-009, FR-009a, FR-009b, FR-011, FR-013.
///
/// **Never returns `Err` for a destination problem.** `force: false` is the
/// day-boundary check called at launch, at shift close, and on the nightly
/// timer; `force: true` is the administrator's manual button.
#[tauri::command]
pub fn run_backup(db: State<'_, Db>, force: bool) -> PosResult<BackupOutcome> {
    take_backup(&db, force)
}

/// The same thing, callable from Rust — the launch path and `close_shift`
/// (T131) reach it here rather than through the command layer.
pub fn take_backup(db: &Db, force: bool) -> PosResult<BackupOutcome> {
    db.with(|connection| {
        let directory = backup_directory(db, connection);
        backup::run(connection, &directory, force)
    })
}

/// FR-011, FR-012.
#[tauri::command]
pub fn list_backups(db: State<'_, Db>) -> PosResult<Vec<BackupFile>> {
    db.with(|connection| {
        let directory = backup_directory(&db, connection);
        Ok(backup::list(&directory))
    })
}

/// The data directory, shown on the settings screen.
///
/// Step 2 of the restore procedure asks the operator to locate it
/// (quickstart.md, FR-012), and a procedure that opens with "find a directory
/// we never told you about" is not a procedure.
#[tauri::command]
pub fn get_data_directory(db: State<'_, Db>) -> PosResult<String> {
    Ok(db.paths().root().to_string_lossy().into_owned())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn migrated() -> Db {
        let db = Db::open_in_memory().unwrap();
        db.with_mut(migrations::run).unwrap();
        db
    }

    fn admin_count(db: &Db) -> i64 {
        db.with(|c| {
            Ok(c.query_row("SELECT COUNT(*) FROM users WHERE role = 'admin'", [], |r| {
                r.get(0)
            })?)
        })
        .unwrap()
    }

    #[test]
    fn a_fresh_database_reports_first_run_incomplete_with_no_name() {
        let db = migrated();
        let state = db.with(first_run_state).unwrap();
        assert_eq!(
            state,
            FirstRunState {
                complete: false,
                restaurant_name: None
            }
        );
    }

    #[test]
    fn completing_first_run_writes_the_name_the_admin_and_the_flag() {
        let db = migrated();
        let user = db
            .with_mut(|c| complete_first_run_tx(c, "مطعم النيل", "حسن", "4271", false))
            .unwrap();

        assert_eq!(user.role, UserRole::Admin);
        assert!(user.is_active);

        let state = db.with(first_run_state).unwrap();
        assert!(state.complete);
        assert_eq!(state.restaurant_name.as_deref(), Some("مطعم النيل"));
        assert_eq!(admin_count(&db), 1);
    }

    #[test]
    fn the_first_administrators_pin_is_stored_hashed_and_never_in_plaintext() {
        // FR-005 and SC-008 together: no seeded account, and the one PIN that
        // does get created never lands in a column as typed.
        let db = migrated();
        db.with_mut(|c| complete_first_run_tx(c, "مطعم النيل", "حسن", "4271", false))
            .unwrap();

        let hash: String = db
            .with(|c| Ok(c.query_row("SELECT pin_hash FROM users", [], |r| r.get(0))?))
            .unwrap();

        assert!(hash.starts_with("$argon2id$"));
        assert!(!hash.contains("4271"));
        assert!(auth::verify_pin("4271", &hash).unwrap());
    }

    #[test]
    fn an_interrupted_first_run_leaves_zero_administrators_and_an_incomplete_flag() {
        // T043 / FR-006 — the requirement this transaction exists for.
        //
        // The state that must be unreachable is "a configured restaurant with
        // nobody who can administer it", because FR-027 offers no recovery
        // path out of it: losing the only administrator PIN means restoring
        // from a backup.
        let db = migrated();

        let result =
            db.with_mut(|c| complete_first_run_tx(c, "مطعم النيل", "حسن", "4271", true));
        assert!(result.is_err());

        assert_eq!(admin_count(&db), 0, "an administrator survived the rollback");

        let state = db.with(first_run_state).unwrap();
        assert!(!state.complete, "the completion flag survived the rollback");
        assert_eq!(
            state.restaurant_name, None,
            "the restaurant name survived the rollback"
        );
    }

    #[test]
    fn the_wizard_resumes_cleanly_after_an_interruption() {
        // The other half of FR-006: having rolled back, a second attempt works.
        let db = migrated();
        let _ = db.with_mut(|c| complete_first_run_tx(c, "مطعم النيل", "حسن", "4271", true));

        db.with_mut(|c| complete_first_run_tx(c, "مطعم النيل", "حسن", "4271", false))
            .unwrap();

        assert!(db.with(first_run_state).unwrap().complete);
        assert_eq!(admin_count(&db), 1);
    }

    #[test]
    fn first_run_cannot_be_completed_twice() {
        // Otherwise the wizard, reached by any route, would mint a second
        // administrator on a live installation.
        let db = migrated();
        db.with_mut(|c| complete_first_run_tx(c, "مطعم النيل", "حسن", "4271", false))
            .unwrap();

        let err = db
            .with_mut(|c| complete_first_run_tx(c, "آخر", "عثمان", "1234", false))
            .unwrap_err();
        assert_eq!(err.kind(), "Conflict");
        assert_eq!(admin_count(&db), 1);
    }

    #[test]
    fn a_bad_pin_refuses_before_anything_is_written() {
        let db = migrated();
        let err = db
            .with_mut(|c| complete_first_run_tx(c, "مطعم النيل", "حسن", "12", false))
            .unwrap_err();

        assert_eq!(err.kind(), "Validation");
        assert_eq!(admin_count(&db), 0);
        assert!(!db.with(first_run_state).unwrap().complete);
    }

    #[test]
    fn a_blank_name_refuses_before_anything_is_written() {
        let db = migrated();
        for (restaurant, admin) in [("   ", "حسن"), ("مطعم النيل", "  ")] {
            let err = db
                .with_mut(|c| complete_first_run_tx(c, restaurant, admin, "4271", false))
                .unwrap_err();
            assert_eq!(err.kind(), "Validation");
        }
        assert_eq!(admin_count(&db), 0);
    }

    #[test]
    fn run_backup_reports_unavailable_rather_than_failing_when_the_path_is_bad() {
        // FR-013 at the command boundary, which is where it matters: this runs
        // at step 2 of the launch sequence, BEFORE the first-run wizard.
        let temp = tempfile::tempdir().unwrap();
        let db = Db::open(crate::db::paths::DataPaths::at(temp.path())).unwrap();
        db.with_mut(migrations::run).unwrap();

        let blocked = temp.path().join("blocked");
        std::fs::write(&blocked, b"i am a file").unwrap();
        db.with(|c| settings::set(c, settings::BACKUP_PATH, blocked.to_str()))
            .unwrap();

        let outcome = take_backup(&db, false).unwrap();
        assert!(
            matches!(outcome, BackupOutcome::Unavailable { .. }),
            "expected Unavailable, got {outcome:?}"
        );
    }

    #[test]
    fn run_backup_uses_the_default_directory_when_no_path_is_configured() {
        let temp = tempfile::tempdir().unwrap();
        let db = Db::open(crate::db::paths::DataPaths::at(temp.path())).unwrap();
        db.with_mut(migrations::run).unwrap();

        assert!(matches!(
            take_backup(&db, false).unwrap(),
            BackupOutcome::Taken { .. }
        ));
        assert!(temp.path().join("backups").is_dir());
    }

    #[test]
    fn a_second_backup_the_same_day_is_skipped() {
        // FR-009a's three trigger points all call this; whichever fires first
        // takes it and the others find one and return (SC-002a).
        let temp = tempfile::tempdir().unwrap();
        let db = Db::open(crate::db::paths::DataPaths::at(temp.path())).unwrap();
        db.with_mut(migrations::run).unwrap();

        assert!(matches!(
            take_backup(&db, false).unwrap(),
            BackupOutcome::Taken { .. }
        ));
        assert!(matches!(
            take_backup(&db, false).unwrap(),
            BackupOutcome::Skipped { .. }
        ));
    }
}
