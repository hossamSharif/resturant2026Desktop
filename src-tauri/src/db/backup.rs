/*!
Consistent backup while the application is running (research.md §3,
Constitution Principle XV).

Four decisions, all of them already made and all of them load-bearing:

1. **`rusqlite::backup::Backup`, not a file copy.** Under WAL — which Principle
   I requires — copying the `.db` alone is not merely risky, it is *wrong*: the
   `-wal` and `-shm` companions are separate files, and the main database on its
   own can capture a state that never existed. The online backup API copies
   pages under the source's own locking and resolves the WAL into the
   destination, which is also what makes the restore procedure a single-file
   copy rather than a three-file dance.

2. **One file per calendar date**, `pos-YYYY-MM-DD.db`. At most one exists per
   day by construction (FR-009b); a later trigger on a day that already has one
   replaces rather than accumulates.

3. **The trigger is a check, not a schedule.** *Is there a backup for today?*
   runs at launch, at shift close, and on the nightly timer; whichever fires
   first takes it and the others find one and return. A scheduler answers "run
   at 23:30", but the requirement is "each day the application was used ends
   with exactly one backup" — and those differ precisely on the days the machine
   is powered off at 23:30, which is the case FR-009a exists to cover (SC-002a).

4. **Failure is non-fatal, always** (FR-013). An absent or unwritable
   destination returns `Ok(Unavailable { reason })`, never an `Err` that
   propagates into the launch path. A missing USB stick cannot stop the
   restaurant trading.

**Retention (FR-010) is the one documented exception to the no-`DELETE` rule**
(data-model.md §6). It unlinks *files* with `std::fs::remove_file`, not rows
with SQL, and `scripts/check-no-delete.mjs` scans SQL text — so the two never
collide and no allowlist entry is needed.
*/

use std::path::{Path, PathBuf};
use std::time::Duration;

use chrono::{Duration as ChronoDuration, Local, NaiveDate};
use rusqlite::backup::Backup;
use rusqlite::Connection;
use serde::Serialize;

use crate::error::PosResult;

/// FR-010.
const RETENTION_DAYS: i64 = 30;

/// `run_to_completion` pacing (research.md §3). 100 pages a step with a 50 ms
/// pause yields the source connection between steps, so a backup taken at
/// launch does not stall the first screen.
const PAGES_PER_STEP: std::ffi::c_int = 100;
const PAUSE_BETWEEN_STEPS: Duration = Duration::from_millis(50);

const PREFIX: &str = "pos-";
const SUFFIX: &str = ".db";
/// Written first, renamed into place on success. A backup interrupted half-way
/// must not leave a truncated file under today's name — the day would then look
/// backed up and would not be.
const PARTIAL_SUFFIX: &str = ".partial";

/// What `run_backup` returns (contracts/commands.md).
///
/// **There is no error variant, and that is the point.** `Unavailable` is the
/// destination being missing or unwritable, and it is a warning the interface
/// shows later — never something that can throw into the launch path at step 2
/// and prevent the first-run wizard at step 3 (FR-013).
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(tag = "outcome")]
pub enum BackupOutcome {
    Taken { path: String },
    Skipped { reason: String },
    Unavailable { reason: String },
}

/// One file in the backup directory. The **filesystem is the record** — there
/// is no `backups` table to keep in sync (data-model.md *Key Entities*).
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct BackupFile {
    /// `YYYY-MM-DD`, parsed from the filename.
    pub date: String,
    pub path: String,
    pub bytes: u64,
}

fn filename_for(date: NaiveDate) -> String {
    format!("{PREFIX}{}{SUFFIX}", date.format("%Y-%m-%d"))
}

/// Parse the date back out of a backup filename, or `None` if it is not one.
///
/// The filename is the only record of when a backup was taken — deliberately,
/// rather than reading the file's mtime, which a copy or a sync tool will
/// happily rewrite.
fn date_of(filename: &str) -> Option<NaiveDate> {
    let rest = filename.strip_prefix(PREFIX)?.strip_suffix(SUFFIX)?;
    NaiveDate::parse_from_str(rest, "%Y-%m-%d").ok()
}

/// FR-009a's question, and the whole trigger mechanism: *is there one for today?*
pub fn has_backup_for(directory: &Path, date: NaiveDate) -> bool {
    directory.join(filename_for(date)).is_file()
}

/// Take a backup, unless one already exists for today and `force` is false.
///
/// `force: false` is the day-boundary check called at launch, at shift close,
/// and on the nightly timer. `force: true` is the administrator's manual
/// button, which overwrites today's file.
pub fn run(
    source: &Connection,
    directory: &Path,
    force: bool,
) -> PosResult<BackupOutcome> {
    run_for(source, directory, force, Local::now().date_naive())
}

/// `run`, with the date injected. The seam `cargo test` uses to drive the day
/// boundary and retention without waiting a month.
pub fn run_for(
    source: &Connection,
    directory: &Path,
    force: bool,
    today: NaiveDate,
) -> PosResult<BackupOutcome> {
    if !force && has_backup_for(directory, today) {
        return Ok(BackupOutcome::Skipped {
            reason: format!("توجد نسخة احتياطية لتاريخ {today} بالفعل."),
        });
    }

    /*
     * The directory is created here rather than at startup, and only when a
     * backup is actually being taken. `DataPaths::ensure` deliberately does not
     * create it: doing so eagerly would silently make a directory on the
     * internal disk when the operator's removable drive happens to be
     * unplugged, which looks like a working backup and is not one.
     */
    if let Err(e) = std::fs::create_dir_all(directory) {
        return Ok(BackupOutcome::Unavailable {
            reason: format!("تعذّر إنشاء مجلد النسخ الاحتياطي ({e})"),
        });
    }

    let final_path = directory.join(filename_for(today));
    let partial_path = partial_of(&final_path);

    match copy_to(source, &partial_path) {
        Err(reason) => {
            // Best-effort cleanup. A leftover .partial is inert — it does not
            // match the `pos-*.db` shape, so it is never listed and never
            // mistaken for a backup.
            let _ = std::fs::remove_file(&partial_path);
            Ok(BackupOutcome::Unavailable { reason })
        }
        Ok(()) => {
            if let Err(e) = std::fs::rename(&partial_path, &final_path) {
                let _ = std::fs::remove_file(&partial_path);
                return Ok(BackupOutcome::Unavailable {
                    reason: format!("تعذّر حفظ ملف النسخة الاحتياطية ({e})"),
                });
            }

            // Retention runs only after a successful backup. Pruning on a run
            // that failed would delete old backups without producing a new one
            // — losing history precisely when it is most needed.
            prune(directory, today);

            Ok(BackupOutcome::Taken {
                path: final_path.to_string_lossy().into_owned(),
            })
        }
    }
}

/// The online backup itself. Any failure is reported as a reason string rather
/// than a `PosError`, because every caller above turns it into `Unavailable`.
fn copy_to(source: &Connection, destination: &Path) -> Result<(), String> {
    let mut dest = Connection::open(destination)
        .map_err(|e| format!("تعذّر الكتابة في مسار النسخ الاحتياطي ({e})"))?;

    let backup = Backup::new(source, &mut dest)
        .map_err(|e| format!("تعذّر بدء النسخ الاحتياطي ({e})"))?;

    backup
        .run_to_completion(PAGES_PER_STEP, PAUSE_BETWEEN_STEPS, None)
        .map_err(|e| format!("تعذّر إكمال النسخ الاحتياطي ({e})"))?;

    Ok(())
}

/// FR-010 — unlink every `pos-*.db` older than 30 days.
///
/// Deliberately infallible: a file that will not unlink (open, read-only, on a
/// disconnected drive) must not turn a *successful* backup into a failure. The
/// worst case is that the directory keeps a file it should have dropped, and
/// the next successful run tries again.
///
/// **This is the documented exception to the no-`DELETE` rule** — files, not
/// rows. See the module header and data-model.md §6.
fn prune(directory: &Path, today: NaiveDate) {
    let cutoff = today - ChronoDuration::days(RETENTION_DAYS);

    let Ok(entries) = std::fs::read_dir(directory) else {
        return;
    };

    for entry in entries.flatten() {
        let name = entry.file_name();
        let Some(name) = name.to_str() else { continue };
        let Some(date) = date_of(name) else { continue };

        if date < cutoff {
            let _ = std::fs::remove_file(entry.path());
        }
    }
}

/// Every backup on disk, newest first (FR-011, FR-012).
///
/// An unreadable directory is an empty list, not an error: the settings screen
/// showing "no backups yet" beside the warning banner is more useful than the
/// screen failing to render.
pub fn list(directory: &Path) -> Vec<BackupFile> {
    let Ok(entries) = std::fs::read_dir(directory) else {
        return Vec::new();
    };

    let mut files: Vec<BackupFile> = entries
        .flatten()
        .filter_map(|entry| {
            let name = entry.file_name();
            let name = name.to_str()?;
            let date = date_of(name)?;
            let bytes = entry.metadata().ok()?.len();
            Some(BackupFile {
                date: date.to_string(),
                path: entry.path().to_string_lossy().into_owned(),
                bytes,
            })
        })
        .collect();

    files.sort_by(|a, b| b.date.cmp(&a.date));
    files
}

/// The `.partial` name, derived in exactly one place.
fn partial_of(final_path: &Path) -> PathBuf {
    let mut name = final_path.file_name().unwrap_or_default().to_os_string();
    name.push(PARTIAL_SUFFIX);
    final_path.with_file_name(name)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn date(s: &str) -> NaiveDate {
        NaiveDate::parse_from_str(s, "%Y-%m-%d").unwrap()
    }

    /// A source database with one row, so a round-trip has something to prove.
    fn source() -> Connection {
        let connection = Connection::open_in_memory().unwrap();
        connection
            .execute_batch(
                "CREATE TABLE orders (id TEXT PRIMARY KEY, total_minor INTEGER NOT NULL);
                 INSERT INTO orders VALUES ('o1', 3800), ('o2', 400);",
            )
            .unwrap();
        connection
    }

    #[test]
    fn a_backup_reopens_and_contains_every_committed_row() {
        // SC-003. The claim is not "a file appeared" — it is that the file is a
        // working database holding what was committed before it was taken.
        let temp = tempfile::tempdir().unwrap();
        let outcome = run_for(&source(), temp.path(), false, date("2026-08-15")).unwrap();

        let BackupOutcome::Taken { path } = outcome else {
            panic!("expected Taken, got {outcome:?}");
        };

        let restored = Connection::open(&path).unwrap();
        let total: i64 = restored
            .query_row("SELECT SUM(total_minor) FROM orders", [], |r| r.get(0))
            .unwrap();
        assert_eq!(total, 4_200);
    }

    #[test]
    fn the_filename_is_the_calendar_date() {
        let temp = tempfile::tempdir().unwrap();
        run_for(&source(), temp.path(), false, date("2026-08-15")).unwrap();
        assert!(temp.path().join("pos-2026-08-15.db").is_file());
    }

    #[test]
    fn a_second_run_on_the_same_day_is_skipped_rather_than_accumulating() {
        // FR-009b, SC-002a: exactly one backup per day the application was used.
        let temp = tempfile::tempdir().unwrap();
        let today = date("2026-08-15");

        assert!(matches!(
            run_for(&source(), temp.path(), false, today).unwrap(),
            BackupOutcome::Taken { .. }
        ));
        assert!(matches!(
            run_for(&source(), temp.path(), false, today).unwrap(),
            BackupOutcome::Skipped { .. }
        ));

        assert_eq!(list(temp.path()).len(), 1);
    }

    #[test]
    fn force_replaces_todays_file_rather_than_adding_one() {
        // The administrator's manual button (FR-011).
        let temp = tempfile::tempdir().unwrap();
        let today = date("2026-08-15");

        run_for(&source(), temp.path(), false, today).unwrap();
        assert!(matches!(
            run_for(&source(), temp.path(), true, today).unwrap(),
            BackupOutcome::Taken { .. }
        ));
        assert_eq!(list(temp.path()).len(), 1);
    }

    #[test]
    fn a_new_day_takes_a_new_backup() {
        let temp = tempfile::tempdir().unwrap();
        run_for(&source(), temp.path(), false, date("2026-08-15")).unwrap();
        run_for(&source(), temp.path(), false, date("2026-08-16")).unwrap();
        assert_eq!(list(temp.path()).len(), 2);
    }

    #[test]
    fn retention_drops_anything_older_than_thirty_days_and_keeps_the_rest() {
        // FR-010. The boundary matters: exactly 30 days old is KEPT.
        let temp = tempfile::tempdir().unwrap();
        for day in ["2026-06-01", "2026-07-15", "2026-07-16", "2026-08-14"] {
            std::fs::write(temp.path().join(format!("pos-{day}.db")), b"x").unwrap();
        }

        run_for(&source(), temp.path(), false, date("2026-08-15")).unwrap();

        let kept: Vec<String> = list(temp.path()).into_iter().map(|f| f.date).collect();
        assert!(!kept.contains(&"2026-06-01".to_string()), "kept a 75-day-old file");
        assert!(!kept.contains(&"2026-07-15".to_string()), "kept a 31-day-old file");
        assert!(kept.contains(&"2026-07-16".to_string()), "dropped the 30-day-old file");
        assert!(kept.contains(&"2026-08-14".to_string()));
        assert!(kept.contains(&"2026-08-15".to_string()));
    }

    #[test]
    fn retention_ignores_files_that_are_not_backups() {
        // A directory the operator also keeps other things in must not be
        // treated as ours to prune.
        let temp = tempfile::tempdir().unwrap();
        std::fs::write(temp.path().join("notes.txt"), b"keep me").unwrap();
        std::fs::write(temp.path().join("pos-not-a-date.db"), b"keep me").unwrap();

        run_for(&source(), temp.path(), false, date("2026-08-15")).unwrap();

        assert!(temp.path().join("notes.txt").exists());
        assert!(temp.path().join("pos-not-a-date.db").exists());
    }

    #[test]
    fn an_unwritable_destination_is_unavailable_and_never_an_error() {
        // FR-013 — the single most important property in this module. A missing
        // USB stick must not be able to stop the restaurant trading, and this
        // runs at launch, BEFORE the first-run wizard.
        let temp = tempfile::tempdir().unwrap();

        // A file where a directory should be: create_dir_all cannot succeed.
        let blocked = temp.path().join("blocked");
        std::fs::write(&blocked, b"i am a file").unwrap();

        let outcome = run_for(&source(), &blocked, false, date("2026-08-15")).unwrap();
        assert!(
            matches!(outcome, BackupOutcome::Unavailable { .. }),
            "expected Unavailable, got {outcome:?}"
        );
    }

    #[test]
    fn listing_an_absent_directory_is_empty_rather_than_an_error() {
        assert_eq!(list(Path::new("/definitely/not/here")), Vec::new());
    }

    #[test]
    fn listing_is_newest_first() {
        let temp = tempfile::tempdir().unwrap();
        for day in ["2026-08-13", "2026-08-15", "2026-08-14"] {
            std::fs::write(temp.path().join(format!("pos-{day}.db")), b"x").unwrap();
        }
        let dates: Vec<String> = list(temp.path()).into_iter().map(|f| f.date).collect();
        assert_eq!(dates, ["2026-08-15", "2026-08-14", "2026-08-13"]);
    }

    #[test]
    fn a_partial_file_is_never_listed_as_a_backup() {
        let temp = tempfile::tempdir().unwrap();
        std::fs::write(temp.path().join("pos-2026-08-15.db.partial"), b"x").unwrap();
        assert!(list(temp.path()).is_empty());
        assert!(!has_backup_for(temp.path(), date("2026-08-15")));
    }

    #[test]
    fn the_outcome_serialises_with_an_outcome_tag() {
        // The wire shape src/lib/ipc.ts declares.
        let json = serde_json::to_value(BackupOutcome::Taken {
            path: "C:/b/pos-2026-08-15.db".into(),
        })
        .unwrap();
        assert_eq!(json["outcome"], "Taken");
        assert!(json["path"].is_string());
    }
}
