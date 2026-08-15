/*!
The forward-only migration runner (FR-001, FR-002, FR-003, Principle XV).

Four properties, and every one of them is asserted by the tests at the bottom
of this file rather than left to discipline:

1. **Files are embedded, not read from disk.** `include_str!` puts the SQL in
   the binary. A migration read from a path is a migration that can be absent
   on the client's machine, or edited on it.
2. **Applied in ascending numeric order.** Not filename order — `10` sorts
   before `2` as a string, and that is a real class of bug.
3. **One transaction each.** A file that fails half-way leaves the database at
   the previous version, not at half of this one.
4. **An applied version is never re-applied**, and never edited (FR-002). A
   correction is a new file.
*/

use rusqlite::Connection;
use serde::Serialize;

use crate::error::{PosError, PosResult};

/// One embedded migration file.
pub struct Migration {
    pub version: u32,
    pub name: &'static str,
    pub sql: &'static str,
}

/// Every migration, in ascending version order.
///
/// **Append only.** Editing an entry that has been applied anywhere means two
/// machines running the same recorded version with different schemas, and
/// nothing in the system can detect that.
pub const MIGRATIONS: &[Migration] = &[Migration {
    version: 1,
    name: "001_initial.sql",
    sql: include_str!("../../migrations/001_initial.sql"),
}];

/// What `run_migrations` returns to the frontend (contracts/commands.md).
///
/// `applied` is empty on a second call. That emptiness is what SC-002 asserts
/// — it is the observable form of "idempotent".
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct MigrationReport {
    pub applied: Vec<u32>,
    pub current_version: u32,
}

/// The bootstrap statement, identical to the one in `001_initial.sql`.
///
/// The chicken-and-egg: the runner has to read `schema_migrations` to decide
/// whether to apply the file that creates it. Both statements are
/// `IF NOT EXISTS`, so whichever runs first wins and the second is a no-op —
/// and `001_initial.sql` still describes the whole schema rather than
/// all-but-one-table.
const BOOTSTRAP: &str = "CREATE TABLE IF NOT EXISTS schema_migrations (
  version    INTEGER PRIMARY KEY,
  name       TEXT NOT NULL,
  applied_at TEXT NOT NULL
)";

/// Apply every migration this binary carries that the database has not seen.
pub fn run(connection: &mut Connection) -> PosResult<MigrationReport> {
    apply(connection, MIGRATIONS)
}

/// The runner proper, over an explicit set.
///
/// Taking the set as a parameter rather than reading the constant directly is
/// what lets the tests below drive ordering, idempotency, and the
/// advance-from-an-older-version case against synthetic migrations. With one
/// real migration in the list, none of those three could be asserted at all —
/// and they are exactly the properties that only bite years later.
fn apply(connection: &mut Connection, set: &[Migration]) -> PosResult<MigrationReport> {
    connection.execute_batch(BOOTSTRAP)?;

    // Ascending NUMERIC order. Sorting by name would put 010 before 2.
    let mut pending: Vec<&Migration> = set.iter().collect();
    pending.sort_by_key(|m| m.version);

    let mut applied = Vec::new();

    for migration in pending {
        let already: bool = connection.query_row(
            "SELECT EXISTS (SELECT 1 FROM schema_migrations WHERE version = ?1)",
            [migration.version],
            |row| row.get(0),
        )?;
        if already {
            continue;
        }

        // One transaction per file. `execute_batch` runs the whole file; a
        // failure anywhere in it rolls the file back entirely, so the database
        // is left at the previous version rather than at half of this one.
        let tx = connection.transaction()?;
        tx.execute_batch(migration.sql).map_err(|e| {
            PosError::internal(format!(
                "تطبيق تحديث قاعدة البيانات {} ({e})",
                migration.name
            ))
        })?;
        tx.execute(
            "INSERT INTO schema_migrations (version, name, applied_at)
             VALUES (?1, ?2, ?3)",
            rusqlite::params![
                migration.version,
                migration.name,
                crate::domain::now_local()
            ],
        )?;
        tx.commit()?;

        applied.push(migration.version);
    }

    Ok(MigrationReport {
        current_version: current_version(connection)?,
        applied,
    })
}

/// The highest recorded version, or 0 on a database that has never been
/// migrated.
pub fn current_version(connection: &Connection) -> PosResult<u32> {
    let version: Option<u32> = connection.query_row(
        "SELECT MAX(version) FROM schema_migrations",
        [],
        |row| row.get(0),
    )?;
    Ok(version.unwrap_or(0))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn fresh() -> Connection {
        let connection = Connection::open_in_memory().unwrap();
        connection
            .pragma_update(None, "foreign_keys", "ON")
            .unwrap();
        connection
    }

    fn applied_versions(connection: &Connection) -> Vec<u32> {
        let mut statement = connection
            .prepare("SELECT version FROM schema_migrations ORDER BY version")
            .unwrap();
        let rows = statement.query_map([], |row| row.get(0)).unwrap();
        rows.map(Result::unwrap).collect()
    }

    // -- The real migration ------------------------------------------------

    #[test]
    fn the_shipped_migration_builds_every_table_and_the_view() {
        let mut connection = fresh();
        let report = run(&mut connection).unwrap();

        assert_eq!(report.applied, vec![1]);
        assert_eq!(report.current_version, 1);

        let mut statement = connection
            .prepare(
                "SELECT name FROM sqlite_master
                 WHERE type IN ('table', 'view') AND name NOT LIKE 'sqlite_%'
                 ORDER BY name",
            )
            .unwrap();
        let names: Vec<String> = statement
            .query_map([], |row| row.get::<_, String>(0))
            .unwrap()
            .map(Result::unwrap)
            .collect();

        for expected in [
            "bank_accounts",
            "categories",
            "items",
            "order_items",
            "orders",
            "payments",
            "payouts",
            "print_jobs",
            "schema_migrations",
            "settings",
            "shifts",
            "users",
            "v_active_orders",
            "voids",
        ] {
            assert!(
                names.iter().any(|n| n == expected),
                "migration 001 did not create {expected}; got {names:?}"
            );
        }
    }

    #[test]
    fn the_shipped_migration_seeds_every_settings_key() {
        let mut connection = fresh();
        run(&mut connection).unwrap();

        for key in [
            "restaurant_name",
            "logo_filename",
            "discount_threshold_minor",
            "paper_dot_width",
            "printer_connection",
            "printer_address",
            "backup_path",
            "backup_nightly_time",
            "first_run_complete",
        ] {
            let present: bool = connection
                .query_row(
                    "SELECT EXISTS (SELECT 1 FROM settings WHERE key = ?1)",
                    [key],
                    |row| row.get(0),
                )
                .unwrap();
            assert!(present, "settings key {key} was not seeded");
        }
    }

    #[test]
    fn one_open_shift_is_enforced_by_the_index_not_by_a_check() {
        // FR-039, data-model.md decision 4. Asserted here rather than in the
        // shift command, because the point is that it holds even against a
        // command that forgot to look.
        let mut connection = fresh();
        run(&mut connection).unwrap();

        connection
            .execute(
                "INSERT INTO users (id, name, role, pin_hash)
                 VALUES ('u1', 'مدير', 'admin', 'x')",
                [],
            )
            .unwrap();
        let insert = "INSERT INTO shifts
             (id, opening_float_minor, opened_by_user_id, opened_at)
             VALUES (?1, 0, 'u1', '2026-08-15T08:00:00')";

        connection.execute(insert, ["s1"]).unwrap();
        assert!(
            connection.execute(insert, ["s2"]).is_err(),
            "a second open shift was permitted"
        );
    }

    #[test]
    fn a_bank_payment_without_a_reference_is_refused_by_the_schema() {
        // FR-054 expressed where it cannot be bypassed.
        let mut connection = fresh();
        run(&mut connection).unwrap();
        seed_one_order(&connection);

        let result = connection.execute(
            "INSERT INTO payments (id, order_id, method, amount_minor, created_at)
             VALUES ('p1', 'o1', 'bank', 100, '2026-08-15T09:00:00')",
            [],
        );
        assert!(result.is_err(), "a bank payment with no reference was stored");
    }

    #[test]
    fn a_second_void_is_refused_by_the_unique_index() {
        // FR-066. The command turns this constraint violation into a plain
        // refusal; the original void stands untouched.
        let mut connection = fresh();
        run(&mut connection).unwrap();
        seed_one_order(&connection);

        let insert = "INSERT INTO voids (id, order_id, reason, voided_by_user_id, voided_at)
             VALUES (?1, 'o1', 'خطأ', 'u1', '2026-08-15T09:00:00')";
        connection.execute(insert, ["v1"]).unwrap();
        assert!(connection.execute(insert, ["v2"]).is_err());
    }

    #[test]
    fn v_active_orders_excludes_a_voided_order_without_touching_it() {
        // SC-017: the void is purely additive and the order's own rows are
        // present and unmodified afterwards.
        let mut connection = fresh();
        run(&mut connection).unwrap();
        seed_one_order(&connection);

        let visible = |c: &Connection| -> i64 {
            c.query_row("SELECT COUNT(*) FROM v_active_orders", [], |r| r.get(0))
                .unwrap()
        };
        assert_eq!(visible(&connection), 1);

        connection
            .execute(
                "INSERT INTO voids (id, order_id, reason, voided_by_user_id, voided_at)
                 VALUES ('v1', 'o1', 'خطأ', 'u1', '2026-08-15T09:00:00')",
                [],
            )
            .unwrap();

        assert_eq!(visible(&connection), 0);
        // The row itself is still there, and still says what it said.
        let total: i64 = connection
            .query_row("SELECT total_minor FROM orders WHERE id = 'o1'", [], |r| {
                r.get(0)
            })
            .unwrap();
        assert_eq!(total, 500);
    }

    fn seed_one_order(connection: &Connection) {
        connection
            .execute_batch(
                "INSERT INTO users (id, name, role, pin_hash)
                   VALUES ('u1', 'مدير', 'admin', 'x');
                 INSERT INTO shifts (id, opening_float_minor, opened_by_user_id, opened_at)
                   VALUES ('s1', 0, 'u1', '2026-08-15T08:00:00');
                 INSERT INTO orders
                   (id, order_number, business_date, shift_id, subtotal_minor,
                    total_minor, user_id, created_at)
                   VALUES ('o1', 1, '2026-08-15', 's1', 500, 500, 'u1',
                           '2026-08-15T09:00:00');",
            )
            .unwrap();
    }

    // -- Runner mechanics, against synthetic sets (T021) ---------------------

    const ORDERING: &[Migration] = &[
        Migration {
            version: 10,
            name: "010_third.sql",
            // Depends on the table 2 creates. If 10 ran before 2 — which is
            // what filename string ordering would do — this fails.
            sql: "ALTER TABLE second ADD COLUMN added TEXT;",
        },
        Migration {
            version: 2,
            name: "002_second.sql",
            sql: "CREATE TABLE second (id INTEGER PRIMARY KEY);",
        },
    ];

    #[test]
    fn applies_in_ascending_numeric_order_not_filename_order() {
        let mut connection = fresh();
        let report = apply(&mut connection, ORDERING).unwrap();

        assert_eq!(report.applied, vec![2, 10]);
        assert_eq!(report.current_version, 10);
        assert_eq!(applied_versions(&connection), vec![2, 10]);
    }

    #[test]
    fn a_second_run_applies_nothing() {
        // SC-002. The empty `applied` vector is the observable form of
        // idempotency, and it is what the layer 2 spec asserts.
        let mut connection = fresh();
        apply(&mut connection, ORDERING).unwrap();

        let second = apply(&mut connection, ORDERING).unwrap();
        assert_eq!(second.applied, Vec::<u32>::new());
        assert_eq!(second.current_version, 10);
        assert_eq!(applied_versions(&connection), vec![2, 10]);
    }

    #[test]
    fn advances_from_an_older_recorded_version_and_reruns_nothing() {
        // The restore case: an older backup is opened by a newer binary
        // (quickstart.md step 7, FR-001, FR-003).
        let mut connection = fresh();
        apply(&mut connection, &ORDERING[1..]).unwrap(); // version 2 only
        assert_eq!(applied_versions(&connection), vec![2]);

        let report = apply(&mut connection, ORDERING).unwrap();

        assert_eq!(report.applied, vec![10], "version 2 was re-applied");
        assert_eq!(report.current_version, 10);
    }

    #[test]
    fn a_failing_migration_leaves_the_database_at_the_previous_version() {
        // One transaction per file. Half a schema is worse than none, because
        // the recorded version would then describe something that is not there.
        const BROKEN: &[Migration] = &[
            Migration {
                version: 1,
                name: "001_ok.sql",
                sql: "CREATE TABLE ok (id INTEGER PRIMARY KEY);",
            },
            Migration {
                version: 2,
                name: "002_broken.sql",
                sql: "CREATE TABLE half (id INTEGER PRIMARY KEY);
                      THIS IS NOT SQL;",
            },
        ];

        let mut connection = fresh();
        assert!(apply(&mut connection, BROKEN).is_err());

        assert_eq!(applied_versions(&connection), vec![1]);
        assert_eq!(current_version(&connection).unwrap(), 1);
        // The table the broken file created before failing is gone with it.
        let half_exists: bool = connection
            .query_row(
                "SELECT EXISTS (SELECT 1 FROM sqlite_master WHERE name = 'half')",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert!(!half_exists, "a partially applied migration was left behind");
    }

    #[test]
    fn current_version_is_zero_on_a_database_that_was_never_migrated() {
        let connection = fresh();
        connection.execute_batch(BOOTSTRAP).unwrap();
        assert_eq!(current_version(&connection).unwrap(), 0);
    }

    #[test]
    fn the_shipped_set_is_in_ascending_order_with_no_duplicates() {
        // A guard on the constant itself, not on the runner. The runner sorts,
        // so an out-of-order entry would still work — and would still be a
        // reviewing hazard the next person has to notice.
        let versions: Vec<u32> = MIGRATIONS.iter().map(|m| m.version).collect();
        let mut sorted = versions.clone();
        sorted.sort_unstable();
        sorted.dedup();
        assert_eq!(versions, sorted, "MIGRATIONS is out of order or has a duplicate");
    }
}
