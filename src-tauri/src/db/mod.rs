/*!
The connection, and the four pragmas that make it the connection this
application is allowed to have (data-model.md *Conventions*, Constitution
Principle I).

Rust owns the connection. The webview never sees it, never holds a
transaction across an `invoke`, and never sends SQL — which is the whole point
of the v1.1.0 amendment. That ownership is what lets the pragmas below be set
**once, at open**, rather than being something every caller has to remember.
*/

pub mod anchor;
pub mod backup;
pub mod migrations;
pub mod paths;

use std::sync::Mutex;

use rusqlite::Connection;

use crate::error::{PosError, PosResult};
use paths::DataPaths;

/// The managed state every command reaches the database through.
///
/// A `Mutex<Connection>` rather than a pool, and that is not a simplification
/// to be revisited: this is a single terminal with a single user, and a pool
/// would mean several connections, which would mean the `one_open_shift`
/// partial unique index and the in-transaction order-number assignment
/// (data-model.md decisions 2 and 4) start having to reason about concurrency
/// that does not exist. One connection makes those two decisions airtight.
pub struct Db {
    connection: Mutex<Connection>,
    paths: DataPaths,
}

impl Db {
    /// Open at the resolved data path, creating the directory if needed.
    pub fn open(paths: DataPaths) -> PosResult<Self> {
        paths
            .ensure()
            .map_err(|e| PosError::internal(format!("تهيئة مجلد البيانات ({e})")))?;

        let connection = Connection::open(paths.database())?;
        configure(&connection)?;

        Ok(Self {
            connection: Mutex::new(connection),
            paths,
        })
    }

    /// Open in memory. The constructor `cargo test` uses — migrations, the
    /// commit rollback, and the report arithmetic all run against a real
    /// SQLite engine with no file on disk.
    #[cfg(test)]
    pub fn open_in_memory() -> PosResult<Self> {
        let connection = Connection::open_in_memory()?;
        configure(&connection)?;
        Ok(Self {
            connection: Mutex::new(connection),
            paths: DataPaths::at(std::env::temp_dir().join("pos-in-memory")),
        })
    }

    pub fn paths(&self) -> &DataPaths {
        &self.paths
    }

    /// Run `f` against the connection.
    ///
    /// Every command body goes through here, and every transaction opens and
    /// closes inside one such call (contracts/commands.md rule 2). A poisoned
    /// mutex — another command panicked mid-transaction — is reported rather
    /// than unwrapped: SQLite has already rolled that transaction back, so the
    /// database is consistent and the honest response is a plain error the
    /// cashier can retry, not a second panic.
    pub fn with<T>(&self, f: impl FnOnce(&Connection) -> PosResult<T>) -> PosResult<T> {
        let guard = self
            .connection
            .lock()
            .map_err(|_| PosError::internal("الوصول إلى قاعدة البيانات"))?;
        f(&guard)
    }

    /// Run `f` against a mutable connection — needed for `Connection::transaction`.
    pub fn with_mut<T>(
        &self,
        f: impl FnOnce(&mut Connection) -> PosResult<T>,
    ) -> PosResult<T> {
        let mut guard = self
            .connection
            .lock()
            .map_err(|_| PosError::internal("الوصول إلى قاعدة البيانات"))?;
        f(&mut guard)
    }
}

/// The four pragmas, set once per connection.
///
/// - **`journal_mode = WAL`** — a reader does not block the writer, which is
///   what lets `rusqlite::backup::Backup` copy pages while the till is being
///   used (research.md §3). It is also why a plain file copy of the database
///   is *wrong* rather than merely risky, and why the restore procedure is a
///   single-file copy: the backup API resolves the WAL into its destination.
///
/// - **`synchronous = FULL`** — every commit is durable before it returns.
///   This is a till in a restaurant with unreliable mains power. `NORMAL`
///   trades a committed sale for throughput this application does not need;
///   FR-058's atomicity claim is not worth much if the power cut takes the
///   transaction with it.
///
/// - **`foreign_keys = ON`** — SQLite defaults this OFF, per connection, for
///   backward compatibility. Every FK in data-model.md is inert without it,
///   and it is exactly the sort of thing that is never noticed until an order
///   references a shift that does not exist.
///
/// - **`busy_timeout`** — belt and braces. One connection means there is
///   nothing to contend with, except the backup, which yields between steps.
fn configure(connection: &Connection) -> PosResult<()> {
    // `journal_mode` returns the resulting mode as a row, so it is queried
    // rather than executed — `execute` errors on a statement that yields one.
    let mode: String =
        connection.query_row("PRAGMA journal_mode = WAL", [], |row| row.get(0))?;

    // In-memory databases cannot use WAL and report `memory`. That is expected
    // under `cargo test` and is not a failure; on a real file it would be.
    debug_assert!(
        mode.eq_ignore_ascii_case("wal") || mode.eq_ignore_ascii_case("memory"),
        "journal_mode came back as {mode}, expected wal"
    );

    connection.pragma_update(None, "synchronous", "FULL")?;
    connection.pragma_update(None, "foreign_keys", "ON")?;
    connection.pragma_update(None, "busy_timeout", 5_000)?;

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn foreign_keys_are_on_for_every_connection() {
        // SQLite defaults this OFF. Every FK in data-model.md is inert without
        // it, and nothing else in the schema notices.
        let db = Db::open_in_memory().unwrap();
        let enabled: i64 = db
            .with(|c| Ok(c.query_row("PRAGMA foreign_keys", [], |r| r.get(0))?))
            .unwrap();
        assert_eq!(enabled, 1);
    }

    #[test]
    fn synchronous_is_full() {
        // 2 == FULL. A power cut mid-service must not take a committed sale.
        let db = Db::open_in_memory().unwrap();
        let level: i64 = db
            .with(|c| Ok(c.query_row("PRAGMA synchronous", [], |r| r.get(0))?))
            .unwrap();
        assert_eq!(level, 2);
    }

    #[test]
    fn opening_creates_the_data_directory() {
        let temp = tempfile::tempdir().unwrap();
        let paths = DataPaths::at(temp.path().join("fresh"));
        let db = Db::open(paths).unwrap();
        assert!(db.paths().root().is_dir());
        assert!(db.paths().database().is_file());
    }

    #[test]
    fn a_real_file_connection_is_in_wal_mode() {
        let temp = tempfile::tempdir().unwrap();
        let db = Db::open(DataPaths::at(temp.path())).unwrap();
        let mode: String = db
            .with(|c| Ok(c.query_row("PRAGMA journal_mode", [], |r| r.get(0))?))
            .unwrap();
        assert_eq!(mode.to_lowercase(), "wal");
    }
}
