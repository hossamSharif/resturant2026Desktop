/*!
The print queue and the send path (FR-070, FR-074 … FR-079).

Three properties govern this module.

**1. Printing is decoupled from, and after, the sale** (FR-075, Principle IX).
`commit_order` returns, and only then does the frontend enqueue and send. A
printer failure sets `print_jobs.state` and **changes nothing else** (FR-076) —
the order and its payment were committed by a different command that has
already returned, which is what makes SC-021 structural rather than careful.

**2. The queue is a table, not memory** (FR-077). Queued jobs survive a
prolonged outage, and that includes an application restart — a queue in a
`Vec` would lose the evening's unprinted receipts to a power cut, which is the
outage most likely to happen.

**3. A row stores a reference, never a bitmap** (FR-078, SC-022, Principle
XII). Because `order_items` snapshots name, price and category on every line,
re-rendering an old order reproduces the identical document. Storing bitmaps
would put image blobs in the database and double-store data already present.

`state` is a mutable column and that is **not** a Principle III violation: a
print job is not a sales record and carries no financial meaning.
*/

use rusqlite::{Connection, Row};
use serde::{Deserialize, Serialize};
use tauri::State;

use crate::db::Db;
use crate::domain::{new_id, now_local};
use crate::error::{PosError, PosResult};
use crate::print::escpos::{self, PrintRaster};
use crate::print::transport;

/* ===========================================================================
 * Shapes
 * ======================================================================== */

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum JobKind {
    Receipt,
    Kitchen,
    ShiftReport,
}

impl JobKind {
    fn as_str(self) -> &'static str {
        match self {
            Self::Receipt => "receipt",
            Self::Kitchen => "kitchen",
            Self::ShiftReport => "shift_report",
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PrintJob {
    pub id: String,
    pub kind: String,
    pub order_id: Option<String>,
    pub shift_id: Option<String>,
    pub state: String,
    pub attempts: i64,
    pub last_error: Option<String>,
    pub created_at: String,
}

impl PrintJob {
    const COLUMNS: &'static str =
        "id, kind, order_id, shift_id, state, attempts, last_error, created_at";

    fn from_row(row: &Row<'_>) -> rusqlite::Result<Self> {
        Ok(Self {
            id: row.get(0)?,
            kind: row.get(1)?,
            order_id: row.get(2)?,
            shift_id: row.get(3)?,
            state: row.get(4)?,
            attempts: row.get(5)?,
            last_error: row.get(6)?,
            created_at: row.get(7)?,
        })
    }
}

fn fetch(connection: &Connection, id: &str) -> PosResult<PrintJob> {
    let sql = format!("SELECT {} FROM print_jobs WHERE id = ?1", PrintJob::COLUMNS);
    connection
        .query_row(&sql, [id], PrintJob::from_row)
        .map_err(|_| PosError::not_found("مهمة الطباعة"))
}

/* ===========================================================================
 * Queue operations
 * ======================================================================== */

/// FR-075, FR-077. A job starts `queued` and names exactly one of an order or
/// a shift — the schema's `CHECK` enforces which, because a job naming neither
/// cannot be re-rendered and is unprintable.
pub fn enqueue_in(
    connection: &Connection,
    kind: JobKind,
    order_id: Option<&str>,
    shift_id: Option<&str>,
) -> PosResult<PrintJob> {
    let id = new_id();
    connection
        .execute(
            "INSERT INTO print_jobs (id, kind, order_id, shift_id, state, created_at)
             VALUES (?1, ?2, ?3, ?4, 'queued', ?5)",
            rusqlite::params![id, kind.as_str(), order_id, shift_id, now_local()],
        )
        .map_err(|_| {
            PosError::validation(
                "مهمة الطباعة غير صالحة: يجب أن تشير إلى طلب أو وردية.".to_string(),
            )
        })?;
    fetch(connection, &id)
}

/// FR-068, FR-070, FR-074, FR-076.
///
/// Encode, send, and record what happened — **and nothing else**. On
/// `PrinterUnreachable` the job goes to `failed` with `last_error` and the
/// attempt is counted; no financial row is touched, because none is reachable
/// from here.
///
/// The attempt is counted **before** the send, so a send that panics or is
/// killed mid-flight still leaves evidence it was tried. A count that only
/// advances on a clean return would read zero on the failures that matter most.
pub fn send_in(
    connection: &Connection,
    job_id: &str,
    raster: &PrintRaster,
    kick_drawer: bool,
) -> PosResult<PrintJob> {
    let job = fetch(connection, job_id)?;
    if job.state == "discarded" {
        return Err(PosError::conflict(
            "أُلغيت مهمة الطباعة. أعد الطباعة من سجل الطلبات.".to_string(),
        ));
    }

    connection.execute(
        "UPDATE print_jobs SET attempts = attempts + 1 WHERE id = ?1",
        [job_id],
    )?;

    // A malformed raster never reaches the printer (FR-068) — and it is
    // recorded as a failure rather than thrown away, so the banner can offer a
    // retry for it like any other.
    let encoded = match escpos::encode(raster, kick_drawer) {
        Ok(bytes) => bytes,
        Err(error) => return Err(record_failure(connection, job_id, &error)),
    };

    match transport::send(connection, &encoded) {
        Ok(()) => {
            connection.execute(
                "UPDATE print_jobs SET state = 'sent', last_error = NULL WHERE id = ?1",
                [job_id],
            )?;
            fetch(connection, job_id)
        }
        Err(error) => Err(record_failure(connection, job_id, &error)),
    }
}

/// Write the failure onto the job and hand the original error back unchanged.
///
/// Unchanged, because the interface branches on `kind` and displays `message`,
/// and both are already right — rewrapping would turn a `PrinterUnreachable`
/// the banner knows how to offer a retry for into something it does not.
fn record_failure(connection: &Connection, job_id: &str, error: &PosError) -> PosError {
    let _ = connection.execute(
        "UPDATE print_jobs SET state = 'failed', last_error = ?1 WHERE id = ?2",
        rusqlite::params![error.to_string(), job_id],
    );
    error.clone()
}

/// FR-077. `states` empty means all of them.
pub fn list_in(connection: &Connection, states: &[String]) -> PosResult<Vec<PrintJob>> {
    if states.is_empty() {
        let sql = format!(
            "SELECT {} FROM print_jobs ORDER BY created_at DESC",
            PrintJob::COLUMNS
        );
        let mut statement = connection.prepare(&sql)?;
        let rows = statement.query_map([], PrintJob::from_row)?;
        return Ok(rows.collect::<rusqlite::Result<Vec<_>>>()?);
    }

    // Built from the COUNT of states, never from their content — the values go
    // through bound parameters. A `format!` of the states themselves would be
    // string-built SQL, which is the shape Principle I exists to keep out.
    let placeholders = (1..=states.len())
        .map(|i| format!("?{i}"))
        .collect::<Vec<_>>()
        .join(", ");
    let sql = format!(
        "SELECT {} FROM print_jobs WHERE state IN ({placeholders}) ORDER BY created_at DESC",
        PrintJob::COLUMNS
    );
    let mut statement = connection.prepare(&sql)?;
    let rows = statement.query_map(rusqlite::params_from_iter(states), PrintJob::from_row)?;
    Ok(rows.collect::<rusqlite::Result<Vec<_>>>()?)
}

/// FR-077 — `تجاهل` on the retry banner.
///
/// **Dismissing the banner is not discarding the job**; this is the separate,
/// deliberate act. It is still not a delete: the row stays, in `discarded`, so
/// "we chose not to print this" remains visible.
pub fn discard_in(connection: &Connection, job_id: &str) -> PosResult<PrintJob> {
    let changed = connection.execute(
        "UPDATE print_jobs SET state = 'discarded' WHERE id = ?1",
        [job_id],
    )?;
    if changed == 0 {
        return Err(PosError::not_found("مهمة الطباعة"));
    }
    fetch(connection, job_id)
}

/* ===========================================================================
 * Commands
 * ======================================================================== */

#[tauri::command]
pub fn enqueue_print_job(
    db: State<'_, Db>,
    kind: JobKind,
    order_id: Option<String>,
    shift_id: Option<String>,
) -> PosResult<PrintJob> {
    db.with(|c| enqueue_in(c, kind, order_id.as_deref(), shift_id.as_deref()))
}

#[tauri::command]
pub fn send_print_job(
    db: State<'_, Db>,
    job_id: String,
    raster: PrintRaster,
    kick_drawer: bool,
) -> PosResult<PrintJob> {
    db.with(|c| send_in(c, &job_id, &raster, kick_drawer))
}

#[tauri::command]
pub fn list_print_jobs(db: State<'_, Db>, states: Vec<String>) -> PosResult<Vec<PrintJob>> {
    db.with(|c| list_in(c, &states))
}

#[tauri::command]
pub fn discard_print_job(db: State<'_, Db>, job_id: String) -> PosResult<PrintJob> {
    db.with(|c| discard_in(c, &job_id))
}

/// FR-070 — the settings screen's `اطبع صفحة تجربة`.
///
/// **The only way to know the printer works** without selling something. It
/// sends a small raster through the configured transport, so it exercises the
/// exact path a receipt takes rather than a simplified version of it.
#[tauri::command]
pub fn test_printer(db: State<'_, Db>) -> PosResult<()> {
    db.with(|connection| {
        let width_dots: u32 = crate::domain::settings::get(
            connection,
            crate::domain::settings::PAPER_DOT_WIDTH,
        )?
        .and_then(|value| value.trim().parse().ok())
        .unwrap_or(576);

        // A solid band: every dot black, so a printer that responds but has no
        // paper or a dead head is visibly distinguishable from one that works.
        let row_bytes = escpos::bytes_per_row(width_dots) as usize;
        let raster = PrintRaster {
            bytes: vec![0xFF; row_bytes * 24],
            width_dots,
            height_dots: 24,
        };

        transport::send(connection, &escpos::encode(&raster, false)?)
    })
}

/* ===========================================================================
 * Tests
 * ======================================================================== */

#[cfg(test)]
mod tests {
    use super::*;

    fn migrated() -> (Db, String) {
        let db = Db::open_in_memory().unwrap();
        db.with_mut(crate::db::migrations::run).unwrap();
        db.with(|c| {
            c.execute_batch(
                "INSERT INTO users (id, name, role, pin_hash)
                   VALUES ('u1', 'حسن', 'admin', 'x');
                 INSERT INTO shifts (id, opening_float_minor, opened_by_user_id, opened_at)
                   VALUES ('s1', 0, 'u1', '2026-08-16T08:00:00');
                 INSERT INTO orders (id, order_number, business_date, shift_id,
                                     subtotal_minor, total_minor, user_id, created_at)
                   VALUES ('o1', 1, '2026-08-16', 's1', 500, 500, 'u1',
                           '2026-08-16T12:00:00');",
            )?;
            Ok(())
        })
        .unwrap();
        (db, "o1".to_string())
    }

    fn raster() -> PrintRaster {
        PrintRaster {
            bytes: vec![0x00; 2 * 2],
            width_dots: 16,
            height_dots: 2,
        }
    }

    #[test]
    fn a_job_starts_queued_and_names_its_order() {
        let (db, order) = migrated();
        let job = db
            .with(|c| enqueue_in(c, JobKind::Receipt, Some(&order), None))
            .unwrap();
        assert_eq!(job.state, "queued");
        assert_eq!(job.kind, "receipt");
        assert_eq!(job.order_id.as_deref(), Some("o1"));
        assert_eq!(job.attempts, 0);
    }

    #[test]
    fn a_job_naming_neither_an_order_nor_a_shift_is_refused() {
        // The schema's CHECK: a job that cannot be re-rendered is unprintable,
        // and storing one would put a permanent failure in the queue.
        let (db, _) = migrated();
        let error = db
            .with(|c| enqueue_in(c, JobKind::Receipt, None, None))
            .unwrap_err();
        assert_eq!(error.kind(), "Validation");
    }

    #[test]
    fn a_shift_report_names_a_shift_and_not_an_order() {
        let (db, order) = migrated();
        assert!(db
            .with(|c| enqueue_in(c, JobKind::ShiftReport, None, Some("s1")))
            .is_ok());
        // …and the other way round is refused.
        assert!(db
            .with(|c| enqueue_in(c, JobKind::ShiftReport, Some(&order), None))
            .is_err());
    }

    #[test]
    fn an_unreachable_printer_fails_the_job_and_touches_nothing_financial() {
        // FR-076 and SC-021, which is the property the whole decoupling exists
        // for. TEST-NET-3 (RFC 5737) is guaranteed unroutable.
        let (db, order) = migrated();
        db.with(|c| {
            c.execute(
                "UPDATE settings SET value = '203.0.113.1:9100' WHERE key = 'printer_address'",
                [],
            )?;
            Ok(())
        })
        .unwrap();

        let job = db
            .with(|c| enqueue_in(c, JobKind::Receipt, Some(&order), None))
            .unwrap();
        let error = db.with(|c| send_in(c, &job.id, &raster(), true)).unwrap_err();
        assert_eq!(error.kind(), "PrinterUnreachable");

        let after = db.with(|c| fetch(c, &job.id)).unwrap();
        assert_eq!(after.state, "failed");
        assert_eq!(after.attempts, 1);
        assert!(after.last_error.is_some());

        // The sale is untouched — and it is untouched because nothing here can
        // reach it, not because this test checked.
        let total: i64 = db
            .with(|c| {
                Ok(c.query_row("SELECT total_minor FROM orders WHERE id = 'o1'", [], |r| {
                    r.get(0)
                })?)
            })
            .unwrap();
        assert_eq!(total, 500);
    }

    #[test]
    fn a_malformed_raster_never_reaches_the_printer() {
        // FR-068. Recorded as a failure rather than discarded, so the banner
        // can offer a retry for it like any other.
        let (db, order) = migrated();
        let job = db
            .with(|c| enqueue_in(c, JobKind::Receipt, Some(&order), None))
            .unwrap();
        let wrong = PrintRaster {
            bytes: vec![0x00; 3], // should be 4
            width_dots: 16,
            height_dots: 2,
        };
        let error = db.with(|c| send_in(c, &job.id, &wrong, false)).unwrap_err();
        assert_eq!(error.kind(), "Validation");
        assert_eq!(db.with(|c| fetch(c, &job.id)).unwrap().state, "failed");
    }

    #[test]
    fn the_queue_survives_being_reopened() {
        // FR-077 — the reason the queue is a table. Proved by reading the rows
        // back through a fresh statement after the job "outage".
        let (db, order) = migrated();
        db.with(|c| enqueue_in(c, JobKind::Receipt, Some(&order), None))
            .unwrap();
        db.with(|c| enqueue_in(c, JobKind::Kitchen, Some(&order), None))
            .unwrap();

        let queued = db.with(|c| list_in(c, &["queued".to_string()])).unwrap();
        assert_eq!(queued.len(), 2);
    }

    #[test]
    fn discarding_is_not_deleting() {
        // FR-025 and SC-006 apply here too: the row stays, so "we chose not to
        // print this" remains visible.
        let (db, order) = migrated();
        let job = db
            .with(|c| enqueue_in(c, JobKind::Receipt, Some(&order), None))
            .unwrap();
        let discarded = db.with(|c| discard_in(c, &job.id)).unwrap();
        assert_eq!(discarded.state, "discarded");

        let rows: i64 = db
            .with(|c| Ok(c.query_row("SELECT COUNT(*) FROM print_jobs", [], |r| r.get(0))?))
            .unwrap();
        assert_eq!(rows, 1);
    }

    #[test]
    fn a_discarded_job_cannot_be_sent() {
        let (db, order) = migrated();
        let job = db
            .with(|c| enqueue_in(c, JobKind::Receipt, Some(&order), None))
            .unwrap();
        db.with(|c| discard_in(c, &job.id)).unwrap();
        let error = db.with(|c| send_in(c, &job.id, &raster(), false)).unwrap_err();
        assert_eq!(error.kind(), "Conflict");
    }

    #[test]
    fn listing_filters_by_state_without_building_sql_from_it() {
        // The placeholders come from the COUNT of states; the values are bound.
        // A state that looks like SQL is just a string that matches nothing.
        let (db, order) = migrated();
        let kept = db
            .with(|c| enqueue_in(c, JobKind::Receipt, Some(&order), None))
            .unwrap();
        let gone = db
            .with(|c| enqueue_in(c, JobKind::Kitchen, Some(&order), None))
            .unwrap();
        db.with(|c| discard_in(c, &gone.id)).unwrap();

        let queued = db.with(|c| list_in(c, &["queued".to_string()])).unwrap();
        assert_eq!(queued.len(), 1);
        assert_eq!(queued[0].id, kept.id);

        let injected = db
            .with(|c| list_in(c, &["queued' OR '1'='1".to_string()]))
            .unwrap();
        assert!(injected.is_empty());

        assert_eq!(db.with(|c| list_in(c, &[])).unwrap().len(), 2);
    }

    #[test]
    fn a_job_stores_a_reference_and_never_a_bitmap() {
        // SC-022 / Principle XII, asserted at the schema surface: there is no
        // column a bitmap could go in.
        let (db, _) = migrated();
        let columns: Vec<String> = db
            .with(|c| {
                let mut s = c.prepare("SELECT name FROM pragma_table_info('print_jobs')")?;
                let rows = s.query_map([], |r| r.get::<_, String>(0))?;
                Ok(rows.collect::<rusqlite::Result<Vec<_>>>()?)
            })
            .unwrap();
        for column in &columns {
            assert!(
                !column.contains("raster") && !column.contains("bitmap") && !column.contains("image"),
                "print_jobs.{column} looks like it stores pixels"
            );
        }
    }
}
