/*!
Shifts and the cash drawer (FR-038 … FR-047).

Three properties shape this module, and all three are Principle VI:

1. **One open shift is a DATABASE constraint, not an application check.**
   `open_shift` does not `SELECT` first. It inserts, and the `one_open_shift`
   partial unique index refuses the second one. An application check has a
   window between reading and writing; this has none, and it holds even
   against a command that forgot to look (data-model.md decision 4, FR-039).

2. **Expected cash and variance are computed, never stored.** There is no
   `expected_cash_minor` column on `shifts` and there must never be one:
   Principle VI defines the figure as a formula over `v_active_orders`, and a
   stored copy is a number that can disagree with its own inputs. `close_shift`
   computes it, `shift_report` computes it again, and they agree because
   neither remembers.

3. **Bank payments touch no drawer figure.** Every drawer query below filters
   `method = 'cash'`. Bank takings are reported *alongside*, broken out per
   account, and are never summed into the cash figures (FR-046, FR-047,
   SC-012). The single most expensive misreading available in this feature is
   treating a transfer as cash in the drawer.

Reading `v_active_orders` rather than `orders` is what makes a voided order
contribute zero to every figure here without any query remembering to filter
(decision 3, SC-017).
*/

use rusqlite::{Connection, Row};
use serde::Serialize;
use tauri::State;

use crate::db::Db;
use crate::domain::{new_id, now_local};
use crate::error::{PosError, PosResult};

/* ===========================================================================
 * Shapes
 * ======================================================================== */

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Shift {
    pub id: String,
    pub opening_float_minor: i64,
    pub opened_by_user_id: String,
    pub opened_at: String,
    pub counted_cash_minor: Option<i64>,
    pub closed_by_user_id: Option<String>,
    pub closed_at: Option<String>,
}

impl Shift {
    pub const COLUMNS: &'static str = "id, opening_float_minor, opened_by_user_id, \
                                       opened_at, counted_cash_minor, closed_by_user_id, \
                                       closed_at";

    pub fn from_row(row: &Row<'_>) -> rusqlite::Result<Self> {
        Ok(Self {
            id: row.get(0)?,
            opening_float_minor: row.get(1)?,
            opened_by_user_id: row.get(2)?,
            opened_at: row.get(3)?,
            counted_cash_minor: row.get(4)?,
            closed_by_user_id: row.get(5)?,
            closed_at: row.get(6)?,
        })
    }
}

/// One bank account's takings over a period.
///
/// Defined here and reused by `domain::reports`, because FR-047 and FR-088 ask
/// for the same breakout on the close screen and on all three reports, and two
/// shapes for one figure is how they start disagreeing about whether a
/// deactivated account still appears.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BankByAccount {
    pub account_id: String,
    pub display_name: String,
    pub amount_minor: i64,
}

/// What `close_shift` hands back (contracts/commands.md, Story 4).
///
/// `bank_by_account` sits beside the drawer figures and is **never summed into
/// them**. The type cannot express a combined total, which is the point.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ShiftClosure {
    pub expected_minor: i64,
    pub counted_minor: i64,
    pub variance_minor: i64,
    pub bank_by_account: Vec<BankByAccount>,
    pub void_count: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Payout {
    pub id: String,
    pub shift_id: String,
    pub amount_minor: i64,
    pub reason: String,
    pub user_id: String,
    pub created_at: String,
}

/* ===========================================================================
 * The drawer figures — one place each, read by close and by the report
 * ======================================================================== */

/// Cash taken on **active** orders of this shift (FR-046).
///
/// `v_active_orders`, so a voided order contributes zero without this query
/// knowing what a void is. `method = 'cash'`, so a transfer contributes zero
/// without this query knowing what a bank is.
pub fn cash_sales_minor(connection: &Connection, shift_id: &str) -> PosResult<i64> {
    Ok(connection.query_row(
        "SELECT COALESCE(SUM(p.amount_minor), 0)
           FROM payments p
           JOIN v_active_orders o ON o.id = p.order_id
          WHERE o.shift_id = ?1 AND p.method = 'cash'",
        [shift_id],
        |row| row.get(0),
    )?)
}

/// Cash paid out of the drawer during the shift (FR-042).
pub fn payouts_minor(connection: &Connection, shift_id: &str) -> PosResult<i64> {
    Ok(connection.query_row(
        "SELECT COALESCE(SUM(amount_minor), 0) FROM payouts WHERE shift_id = ?1",
        [shift_id],
        |row| row.get(0),
    )?)
}

/// Bank takings, per account, on **active** orders of this shift.
///
/// Joined to `bank_accounts` for the display name rather than snapshotting it
/// onto the payment — an account's identity is stable in a way a menu price is
/// not, which is the one place Principle IV's snapshot rule deliberately does
/// not apply (see `domain::banking`). A deactivated account still resolves here,
/// which is exactly why FR-024 keeps the row.
pub fn bank_by_account(
    connection: &Connection,
    shift_id: &str,
) -> PosResult<Vec<BankByAccount>> {
    let mut statement = connection.prepare(
        "SELECT b.id, b.display_name, COALESCE(SUM(p.amount_minor), 0)
           FROM payments p
           JOIN v_active_orders o ON o.id = p.order_id
           JOIN bank_accounts b   ON b.id = p.bank_account_id
          WHERE o.shift_id = ?1 AND p.method = 'bank'
          GROUP BY b.id, b.display_name
          ORDER BY b.display_name",
    )?;
    let rows = statement.query_map([shift_id], |row| {
        Ok(BankByAccount {
            account_id: row.get(0)?,
            display_name: row.get(1)?,
            amount_minor: row.get(2)?,
        })
    })?;
    Ok(rows.collect::<rusqlite::Result<Vec<_>>>()?)
}

/// How many of this shift's orders were voided (FR-086).
///
/// Reads `voids` directly — one of the two documented readers of `orders`
/// rather than `v_active_orders`, because a void that vanished from the count
/// would defeat the reason FR-086 requires the count at all.
pub fn void_count(connection: &Connection, shift_id: &str) -> PosResult<i64> {
    Ok(connection.query_row(
        "SELECT COUNT(*)
           FROM voids v
           JOIN orders o ON o.id = v.order_id
          WHERE o.shift_id = ?1",
        [shift_id],
        |row| row.get(0),
    )?)
}

/// `opening_float + cash_sales − cash_refunds − payouts` (FR-043).
///
/// The authoritative copy. `src/lib/shiftMath.ts` carries a presentation-side
/// twin so the close screen can update as the cashier keys, and both are
/// tested against the same hand-calculated figures (SC-011).
///
/// `cash_refunds` is absent rather than zero: refunds are not an interface
/// capability in v1 (Principle XVI), so there is no row that could produce
/// one. The term returns with the feature, not before.
pub fn expected_cash_minor(connection: &Connection, shift_id: &str) -> PosResult<i64> {
    let float: i64 = connection.query_row(
        "SELECT opening_float_minor FROM shifts WHERE id = ?1",
        [shift_id],
        |row| row.get(0),
    )?;
    Ok(float + cash_sales_minor(connection, shift_id)? - payouts_minor(connection, shift_id)?)
}

/* ===========================================================================
 * Operations
 * ======================================================================== */

pub fn open_shift_in(
    connection: &Connection,
    opening_float_minor: i64,
    user_id: &str,
) -> PosResult<Shift> {
    if opening_float_minor < 0 {
        return Err(PosError::validation(
            "رصيد البداية لا يمكن أن يكون أقل من صفر.".to_string(),
        ));
    }

    let id = new_id();
    /*
     * No prior SELECT (FR-039, decision 4).
     *
     * The `one_open_shift` partial unique index is the check, and it has no
     * window. A constraint violation here means a shift is already open, and
     * it is turned into a plain refusal naming what to do — `PosError::from`
     * would give the generic constraint message, which reads as "something
     * went wrong" rather than "there is already a shift open" (FR-098).
     */
    let inserted = connection.execute(
        "INSERT INTO shifts (id, opening_float_minor, opened_by_user_id, opened_at)
         VALUES (?1, ?2, ?3, ?4)",
        rusqlite::params![id, opening_float_minor, user_id, now_local()],
    );

    if let Err(error) = inserted {
        return Err(match &error {
            rusqlite::Error::SqliteFailure(sqlite, _)
                if sqlite.code == rusqlite::ErrorCode::ConstraintViolation =>
            {
                PosError::conflict(
                    "توجد وردية مفتوحة بالفعل. أقفلها قبل فتح وردية جديدة.".to_string(),
                )
            }
            _ => PosError::from(error),
        });
    }

    fetch(connection, &id)
}

fn fetch(connection: &Connection, id: &str) -> PosResult<Shift> {
    let sql = format!("SELECT {} FROM shifts WHERE id = ?1", Shift::COLUMNS);
    connection
        .query_row(&sql, [id], Shift::from_row)
        .map_err(|_| PosError::not_found("الوردية"))
}

/// FR-040. `None` means the till is unavailable and the only offered action is
/// to open a shift.
pub fn open_shift_row(connection: &Connection) -> PosResult<Option<Shift>> {
    let sql = format!(
        "SELECT {} FROM shifts WHERE closed_at IS NULL",
        Shift::COLUMNS
    );
    Ok(connection.query_row(&sql, [], Shift::from_row).ok())
}

pub fn record_payout_in(
    connection: &Connection,
    shift_id: &str,
    amount_minor: i64,
    reason: &str,
    user_id: &str,
) -> PosResult<Payout> {
    if amount_minor <= 0 {
        return Err(PosError::validation(
            "أدخل مبلغ الصرف — أكبر من صفر.".to_string(),
        ));
    }
    let reason = reason.trim();
    if reason.is_empty() {
        // design-plan-002.md §B.3 Change 2: the label already says the reason
        // appears in the shift report, so the refusal can be short.
        return Err(PosError::validation("اكتب سبب الصرف.".to_string()));
    }

    // A payout against a closed shift would change a figure the cashier has
    // already counted against and handed over.
    let shift = fetch(connection, shift_id)?;
    if shift.closed_at.is_some() {
        return Err(PosError::conflict(
            "الوردية مقفلة. افتح وردية جديدة لتسجيل الصرف.".to_string(),
        ));
    }

    let payout = Payout {
        id: new_id(),
        shift_id: shift_id.to_string(),
        amount_minor,
        reason: reason.to_string(),
        user_id: user_id.to_string(),
        created_at: now_local(),
    };
    connection.execute(
        "INSERT INTO payouts (id, shift_id, amount_minor, reason, user_id, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        rusqlite::params![
            payout.id,
            payout.shift_id,
            payout.amount_minor,
            payout.reason,
            payout.user_id,
            payout.created_at
        ],
    )?;
    Ok(payout)
}

/// FR-045 — the integrity guard.
///
/// **A corruption guard, not a workflow.** FR-058 commits every order together
/// with its payment in one transaction and FR-045a forbids held orders, so an
/// order with no payment cannot be produced by any path in this application.
/// If one exists, the database has been damaged, and closing over it would
/// bake a wrong expected figure into the handover.
///
/// Checks **every** order on the shift, voided or not: a void does not remove
/// the payment row, so a voided order with no payment is the same corruption.
fn orders_with_no_payment(connection: &Connection, shift_id: &str) -> PosResult<Vec<i64>> {
    let mut statement = connection.prepare(
        "SELECT o.order_number
           FROM orders o
          WHERE o.shift_id = ?1
            AND NOT EXISTS (SELECT 1 FROM payments p WHERE p.order_id = o.id)
          ORDER BY o.order_number",
    )?;
    let rows = statement.query_map([shift_id], |row| row.get::<_, i64>(0))?;
    Ok(rows.collect::<rusqlite::Result<Vec<_>>>()?)
}

pub fn close_shift_in(
    connection: &mut Connection,
    shift_id: &str,
    counted_cash_minor: i64,
    user_id: &str,
) -> PosResult<ShiftClosure> {
    if counted_cash_minor < 0 {
        return Err(PosError::validation(
            "المبلغ المعدود لا يمكن أن يكون أقل من صفر.".to_string(),
        ));
    }

    let transaction = connection.transaction()?;

    let shift = fetch(&transaction, shift_id)?;
    if shift.closed_at.is_some() {
        return Err(PosError::conflict(
            "الوردية مقفلة بالفعل. حدّث الشاشة لعرض حالتها.".to_string(),
        ));
    }

    let unpaid = orders_with_no_payment(&transaction, shift_id)?;
    if !unpaid.is_empty() {
        // Rolls back on drop. Nothing is closed and nothing is recorded.
        return Err(PosError::integrity_failure(unpaid));
    }

    let expected_minor = expected_cash_minor(&transaction, shift_id)?;
    let bank = bank_by_account(&transaction, shift_id)?;
    let voids = void_count(&transaction, shift_id)?;

    transaction.execute(
        "UPDATE shifts
            SET counted_cash_minor = ?1, closed_by_user_id = ?2, closed_at = ?3
          WHERE id = ?4",
        rusqlite::params![counted_cash_minor, user_id, now_local(), shift_id],
    )?;

    transaction.commit()?;

    Ok(ShiftClosure {
        expected_minor,
        counted_minor: counted_cash_minor,
        // Computed from the two figures beside it rather than queried again,
        // so the three can never disagree with each other in one payload.
        variance_minor: counted_cash_minor - expected_minor,
        bank_by_account: bank,
        void_count: voids,
    })
}

/* ===========================================================================
 * Commands
 * ======================================================================== */

/// FR-040. Step 6 of the startup sequence.
#[tauri::command]
pub fn get_open_shift(db: State<'_, Db>) -> PosResult<Option<Shift>> {
    db.with(open_shift_row)
}

/// FR-038, FR-039. **Not administrator-only** — opening a shift is a cashier's
/// first act of the day.
#[tauri::command]
pub fn open_shift(
    db: State<'_, Db>,
    opening_float_minor: i64,
    user_id: String,
) -> PosResult<Shift> {
    db.with(|c| open_shift_in(c, opening_float_minor, &user_id))
}

/// FR-042, FR-037.
#[tauri::command]
pub fn record_payout(
    db: State<'_, Db>,
    shift_id: String,
    amount_minor: i64,
    reason: String,
    user_id: String,
) -> PosResult<Payout> {
    db.with(|c| record_payout_in(c, &shift_id, amount_minor, &reason, &user_id))
}

/// FR-044, FR-045, and the second of FR-009a's three backup opportunities.
///
/// **The backup runs after the closing transaction has committed**, not inside
/// it — `take_backup` acquires the same connection lock this command is
/// holding, and `rusqlite::backup::Backup` copying a half-closed shift would
/// be a backup of a state the application never had.
///
/// Its outcome is deliberately discarded. FR-013 makes an unwritable
/// destination non-fatal, and a shift that would not close because a USB stick
/// was missing is a restaurant that cannot hand over its till (T131, SC-002a).
#[tauri::command]
pub fn close_shift(
    db: State<'_, Db>,
    shift_id: String,
    counted_cash_minor: i64,
    user_id: String,
) -> PosResult<ShiftClosure> {
    let closure =
        db.with_mut(|c| close_shift_in(c, &shift_id, counted_cash_minor, &user_id))?;

    let _ = crate::domain::system::take_backup(&db, false);

    Ok(closure)
}

/* ===========================================================================
 * Tests — T132
 * ======================================================================== */

#[cfg(test)]
mod tests {
    use super::*;

    fn migrated() -> Db {
        let db = Db::open_in_memory().unwrap();
        db.with_mut(crate::db::migrations::run).unwrap();
        db.with(|c| {
            c.execute_batch(
                "INSERT INTO users (id, name, role, pin_hash)
                   VALUES ('u1', 'حسن', 'admin', 'x'), ('u2', 'فاطمة', 'cashier', 'x');
                 INSERT INTO categories (id, name, display_order)
                   VALUES ('c1', 'مشويات', 1);
                 INSERT INTO items (id, name, price_minor, category_id)
                   VALUES ('i1', 'شواية', 1000, 'c1');
                 INSERT INTO bank_accounts (id, display_name, account_identifier)
                   VALUES ('b1', 'بنك الخرطوم', '4471'),
                          ('b2', 'بنك أم درمان', '9903');",
            )?;
            Ok(())
        })
        .unwrap();
        db
    }

    /// One order with one payment. `voided` inserts the void row too.
    fn sell(
        db: &Db,
        number: i64,
        shift_id: &str,
        total: i64,
        method: &str,
        account: Option<&str>,
        voided: bool,
    ) {
        let order_id = format!("o{number}");
        db.with(|c| {
            c.execute(
                "INSERT INTO orders (id, order_number, business_date, shift_id,
                                     subtotal_minor, total_minor, user_id, created_at)
                 VALUES (?1, ?2, '2026-08-16', ?3, ?4, ?4, 'u2', '2026-08-16T12:00:00')",
                rusqlite::params![order_id, number, shift_id, total],
            )?;
            c.execute(
                "INSERT INTO payments (id, order_id, method, amount_minor,
                                       bank_account_id, reference_no, created_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, '2026-08-16T12:00:00')",
                rusqlite::params![
                    format!("p{number}"),
                    order_id,
                    method,
                    total,
                    account,
                    account.map(|_| format!("REF-{number}")),
                ],
            )?;
            if voided {
                c.execute(
                    "INSERT INTO voids (id, order_id, reason, voided_by_user_id, voided_at)
                     VALUES (?1, ?2, 'خطأ في الطلب', 'u1', '2026-08-16T12:30:00')",
                    rusqlite::params![format!("v{number}"), order_id],
                )?;
            }
            Ok(())
        })
        .unwrap();
    }

    #[test]
    fn a_second_open_shift_is_refused_by_the_index_not_by_a_check() {
        // FR-039, decision 4. The refusal has to be `Conflict` and it has to
        // come from the insert — an application `SELECT` first would leave a
        // window this test could not detect.
        let db = migrated();
        db.with(|c| open_shift_in(c, 2_000, "u2")).unwrap();

        let error = db.with(|c| open_shift_in(c, 500, "u2")).unwrap_err();
        assert_eq!(error.kind(), "Conflict");
        assert!(
            error.to_string().contains("وردية مفتوحة"),
            "the refusal must name what is wrong, not read as a generic constraint: {error}"
        );

        let count: i64 = db
            .with(|c| Ok(c.query_row("SELECT COUNT(*) FROM shifts", [], |r| r.get(0))?))
            .unwrap();
        assert_eq!(count, 1);
    }

    #[test]
    fn a_shift_can_be_opened_again_once_the_previous_one_is_closed() {
        // The other half of the index's behaviour: the partial index only
        // covers open rows, so closing one frees the slot.
        let db = migrated();
        let first = db.with(|c| open_shift_in(c, 2_000, "u2")).unwrap();
        db.with_mut(|c| close_shift_in(c, &first.id, 2_000, "u2"))
            .unwrap();

        let second = db.with(|c| open_shift_in(c, 1_000, "u2")).unwrap();
        assert_ne!(second.id, first.id);
        assert!(db.with(open_shift_row).unwrap().unwrap().id == second.id);
    }

    #[test]
    fn expected_cash_matches_a_hand_calculated_shift() {
        // SC-011, and the same figures as tests/unit/shiftMath.test.ts and
        // design-plan-002.md §B.1.4:
        //
        //   2,000 float + 38,400 cash sales − 1,500 payouts = 38,900 expected
        //   38,600 counted − 38,900 expected                = −300 variance
        //
        // Hand-calculated, not derived by running this code.
        let db = migrated();
        let shift = db.with(|c| open_shift_in(c, 2_000, "u2")).unwrap();

        sell(&db, 1, &shift.id, 30_000, "cash", None, false);
        sell(&db, 2, &shift.id, 8_400, "cash", None, false);
        db.with(|c| record_payout_in(c, &shift.id, 1_500, "غاز", "u2"))
            .unwrap();

        let closure = db
            .with_mut(|c| close_shift_in(c, &shift.id, 38_600, "u2"))
            .unwrap();

        assert_eq!(closure.expected_minor, 38_900);
        assert_eq!(closure.counted_minor, 38_600);
        assert_eq!(closure.variance_minor, -300);
    }

    #[test]
    fn a_bank_payment_contributes_zero_to_every_drawer_figure() {
        // SC-012, FR-046 — the single most expensive misreading in the feature.
        let db = migrated();
        let shift = db.with(|c| open_shift_in(c, 1_000, "u2")).unwrap();

        sell(&db, 1, &shift.id, 5_000, "cash", None, false);
        sell(&db, 2, &shift.id, 12_000, "bank", Some("b1"), false);
        sell(&db, 3, &shift.id, 4_500, "bank", Some("b2"), false);

        let closure = db
            .with_mut(|c| close_shift_in(c, &shift.id, 6_000, "u2"))
            .unwrap();

        // 1,000 + 5,000 = 6,000. The 16,500 of bank takings is absent.
        assert_eq!(closure.expected_minor, 6_000);
        assert_eq!(closure.variance_minor, 0);

        // …and is reported alongside, per account, never summed.
        assert_eq!(closure.bank_by_account.len(), 2);
        let total_bank: i64 = closure.bank_by_account.iter().map(|b| b.amount_minor).sum();
        assert_eq!(total_bank, 16_500);
        assert_ne!(closure.expected_minor, 6_000 + total_bank);
    }

    #[test]
    fn a_voided_order_contributes_zero_but_is_still_counted() {
        // SC-017 / FR-086. The cash figure drops; the void count does not.
        let db = migrated();
        let shift = db.with(|c| open_shift_in(c, 0, "u2")).unwrap();

        sell(&db, 1, &shift.id, 5_000, "cash", None, false);
        sell(&db, 2, &shift.id, 3_000, "cash", None, true);
        sell(&db, 3, &shift.id, 7_000, "bank", Some("b1"), true);

        let closure = db
            .with_mut(|c| close_shift_in(c, &shift.id, 5_000, "u2"))
            .unwrap();

        assert_eq!(closure.expected_minor, 5_000, "the voided 3,000 was counted");
        assert_eq!(closure.void_count, 2);
        // The voided bank order is gone from the breakout too.
        assert!(closure.bank_by_account.is_empty());

        // Principle III: voiding wrote a row and changed nothing.
        let orders: i64 = db
            .with(|c| Ok(c.query_row("SELECT COUNT(*) FROM orders", [], |r| r.get(0))?))
            .unwrap();
        assert_eq!(orders, 3);
    }

    #[test]
    fn an_order_with_no_payment_refuses_the_close_and_names_it() {
        // FR-045. A corruption guard: no path in the application can produce
        // this, so it is inserted directly to prove the guard exists.
        let db = migrated();
        let shift = db.with(|c| open_shift_in(c, 0, "u2")).unwrap();
        sell(&db, 1, &shift.id, 5_000, "cash", None, false);
        db.with(|c| {
            c.execute(
                "INSERT INTO orders (id, order_number, business_date, shift_id,
                                     subtotal_minor, total_minor, user_id, created_at)
                 VALUES ('o9', 9, '2026-08-16', ?1, 100, 100, 'u2',
                         '2026-08-16T13:00:00')",
                [&shift.id],
            )?;
            Ok(())
        })
        .unwrap();

        let error = db
            .with_mut(|c| close_shift_in(c, &shift.id, 5_000, "u2"))
            .unwrap_err();
        assert_eq!(error.kind(), "IntegrityFailure");
        assert!(error.to_string().contains('9'), "must name the order: {error}");

        // …and the shift is still open. A refused close changes nothing.
        assert!(db.with(open_shift_row).unwrap().is_some());
    }

    #[test]
    fn closing_twice_is_refused_and_the_first_figures_stand() {
        let db = migrated();
        let shift = db.with(|c| open_shift_in(c, 1_000, "u2")).unwrap();
        db.with_mut(|c| close_shift_in(c, &shift.id, 900, "u2"))
            .unwrap();

        let error = db
            .with_mut(|c| close_shift_in(c, &shift.id, 5_000, "u1"))
            .unwrap_err();
        assert_eq!(error.kind(), "Conflict");

        let counted: i64 = db
            .with(|c| {
                Ok(c.query_row(
                    "SELECT counted_cash_minor FROM shifts WHERE id = ?1",
                    [&shift.id],
                    |r| r.get(0),
                )?)
            })
            .unwrap();
        assert_eq!(counted, 900, "the second close overwrote the first");
    }

    #[test]
    fn a_payout_needs_an_amount_and_a_reason() {
        let db = migrated();
        let shift = db.with(|c| open_shift_in(c, 1_000, "u2")).unwrap();

        for (amount, reason) in [(0_i64, "غاز"), (500, "   ")] {
            let error = db
                .with(|c| record_payout_in(c, &shift.id, amount, reason, "u2"))
                .unwrap_err();
            assert_eq!(error.kind(), "Validation");
        }

        let count: i64 = db
            .with(|c| Ok(c.query_row("SELECT COUNT(*) FROM payouts", [], |r| r.get(0))?))
            .unwrap();
        assert_eq!(count, 0);
    }

    #[test]
    fn a_payout_against_a_closed_shift_is_refused() {
        // It would change a figure the cashier has already counted against and
        // handed over.
        let db = migrated();
        let shift = db.with(|c| open_shift_in(c, 1_000, "u2")).unwrap();
        db.with_mut(|c| close_shift_in(c, &shift.id, 1_000, "u2"))
            .unwrap();

        let error = db
            .with(|c| record_payout_in(c, &shift.id, 100, "غاز", "u2"))
            .unwrap_err();
        assert_eq!(error.kind(), "Conflict");
    }

    #[test]
    fn expected_cash_is_never_stored_only_computed() {
        // Principle VI, asserted against the schema itself: a column named for
        // the figure is the failure this test exists to prevent.
        let db = migrated();
        let columns: Vec<String> = db
            .with(|c| {
                let mut statement = c.prepare("SELECT name FROM pragma_table_info('shifts')")?;
                let rows = statement.query_map([], |r| r.get::<_, String>(0))?;
                Ok(rows.collect::<rusqlite::Result<Vec<_>>>()?)
            })
            .unwrap();

        for column in &columns {
            assert!(
                !column.contains("expected") && !column.contains("variance"),
                "shifts.{column} stores a figure Principle VI defines as a formula"
            );
        }
    }

    #[test]
    fn there_is_no_open_shift_on_a_fresh_database() {
        // FR-040 — the till is unavailable, and `None` is how it says so.
        let db = migrated();
        assert!(db.with(open_shift_row).unwrap().is_none());
    }
}
