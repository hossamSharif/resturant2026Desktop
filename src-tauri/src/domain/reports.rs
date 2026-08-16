/*!
Reports — the shift reconciliation, the daily figures, and the product report
(FR-081 … FR-091, Constitution Principle VI).

Four commands, and four properties that bind all of them.

**1. Every one is read-only** (FR-089). Not "does not happen to write" —
*cannot*. There is no `INSERT`, `UPDATE`, or `DELETE` anywhere below, and
`reports_write_zero_rows` asserts it against row counts rather than against
inspection, because a report that quietly wrote something would be indetectable
from the figures it returned.

**2. Every figure reads `v_active_orders`, never `orders`** (FR-086, SC-024).
This is what makes a voided order contribute zero to every number here without
a single query remembering to filter. The one exception is the void count and
the void list, which read `voids` directly — FR-086 requires the count to still
be reported, and a void that vanished from its own count would defeat the
reason the requirement exists.

**3. `gross`, `discounts`, and `net` are three distinct figures** (FR-087),
never two of three, and cash and each bank account stay separately identifiable
(FR-047, FR-088, SC-012). The shapes below cannot express a combined revenue
number, which is deliberate: the type is the guard, not a convention.

**4. Scope is enforced HERE, not in the interface** (FR-090a, SC-009a). A
cashier is offered no shift picker and no date selection — but the absence of a
picker is not a control, and the IPC surface is an alternative route. Every
command below decides for itself.

Nothing in this module recomputes a drawer figure. `expected_cash_minor`,
`cash_sales_minor`, `payouts_minor`, `bank_by_account`, and `void_count` all
live in `domain::shifts` and are called from here, so the close screen and the
shift report cannot disagree about what the shift took (Principle VI).
*/

use rusqlite::Connection;
use serde::Serialize;
use tauri::State;

use crate::db::Db;
use crate::domain::shifts::{
    bank_by_account, cash_sales_minor, expected_cash_minor, payouts_minor, void_count,
    BankByAccount,
};
use crate::domain::users::UserRole;
use crate::error::{PosError, PosResult};

/* ===========================================================================
 * Shapes (contracts/commands.md, Story 7)
 * ======================================================================== */

/// One discounted order on the shift report (FR-081, FR-052).
///
/// `authorized_by` is the administrator's **name**, resolved for reading, and
/// `None` when the discount was at or below the threshold and needed nobody.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DiscountLine {
    pub order_number: i64,
    pub amount_minor: i64,
    pub authorized_by: Option<String>,
}

/// One voided order on the shift report (FR-086).
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VoidLine {
    pub order_number: i64,
    pub reason: String,
    pub voided_by: String,
}

/// FR-081. The document the cashier hands over.
///
/// `counted_cash_minor` and `variance_minor` are `None` on an **open** shift:
/// nothing has been counted yet, and printing a zero variance against an
/// uncounted drawer would read as "the till balances".
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ShiftReport {
    pub opened_at: String,
    pub closed_at: Option<String>,
    pub opened_by: String,
    pub closed_by: Option<String>,
    pub opening_float_minor: i64,
    pub cash_sales_minor: i64,
    pub payouts_minor: i64,
    pub expected_cash_minor: i64,
    pub counted_cash_minor: Option<i64>,
    pub variance_minor: Option<i64>,
    pub bank_by_account: Vec<BankByAccount>,
    pub gross_minor: i64,
    pub discount_total_minor: i64,
    pub net_minor: i64,
    pub discounts: Vec<DiscountLine>,
    pub void_count: i64,
    pub voids: Vec<VoidLine>,
}

/// FR-083. Income split between cash and each bank account, plus the three
/// distinct figures and the two counts.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DailySalesReport {
    pub from: String,
    pub to: String,
    pub cash_minor: i64,
    pub bank_by_account: Vec<BankByAccount>,
    pub gross_minor: i64,
    pub discount_total_minor: i64,
    pub net_minor: i64,
    pub order_count: i64,
    pub average_ticket_minor: i64,
}

/// FR-084. **Quantities here are not money** — `item_id` survives on
/// `order_items` for exactly this grouping and nothing else.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProductLine {
    pub item_id: String,
    pub name_at_sale: String,
    pub category_name_at_sale: String,
    pub qty: i64,
    pub revenue_minor: i64,
}

/// One hour of the day. `hour` is the **local** hour of `orders.created_at`
/// (data-model.md decision 5) — timestamps are stored local precisely so this
/// grouping needs no conversion that could be forgotten in one query.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HourlyLine {
    pub hour: i64,
    pub order_count: i64,
    pub revenue_minor: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProductReport {
    pub from: String,
    pub to: String,
    pub products: Vec<ProductLine>,
    pub hourly: Vec<HourlyLine>,
}

/// FR-085. The administrator's list of shifts to pick a report from.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ShiftSummary {
    pub id: String,
    pub opened_at: String,
    pub closed_at: Option<String>,
    pub opened_by: String,
    pub closed_by: Option<String>,
    pub variance_minor: Option<i64>,
}

/* ===========================================================================
 * Scope — FR-090a, SC-009a
 * ======================================================================== */

/// The caller's role, or `Unauthorized` for an unknown or inactive user.
///
/// Deliberately not `NotFound`: telling a caller which of the two it is tells
/// an attacker at an unattended till which half to keep guessing — the same
/// reasoning as `domain::require_admin`, which this cannot reuse because it
/// takes a `Db` and every function here already holds a `Connection`.
fn role_of(connection: &Connection, user_id: &str) -> PosResult<UserRole> {
    let row: Option<(String, i64)> = connection
        .query_row(
            "SELECT role, is_active FROM users WHERE id = ?1",
            [user_id],
            |row| Ok((row.get::<_, String>(0)?, row.get::<_, i64>(1)?)),
        )
        .ok();

    match row {
        Some((role, active)) if active != 0 => UserRole::parse(&role),
        _ => Err(PosError::unauthorized()),
    }
}

/// The three period reports are administrator-only, **outright** (FR-090a).
///
/// Not "the cashier sees a narrower range" — a cashier reaches zero of them, by
/// any route. SC-009a is asserted against this function, not against a hidden
/// navigation entry.
fn require_admin_role(connection: &Connection, user_id: &str) -> PosResult<()> {
    match role_of(connection, user_id)? {
        UserRole::Admin => Ok(()),
        UserRole::Cashier => Err(PosError::unauthorized()),
    }
}

/// May this caller read this shift's report?
///
/// An administrator: any shift. A cashier: **their own open shift, or the
/// shift they just closed** — the handover document they are holding — and
/// nothing else. "Just closed" is the most recently closed shift in the
/// database, which on a single-till installation is the one they closed
/// moments ago; yesterday's shift, or another cashier's, is `Unauthorized`.
///
/// "Most recently closed" breaks ties on `rowid`, not on `closed_at` alone.
/// Timestamps are stored to the second (decision 5), so two shifts closed
/// inside the same second would otherwise BOTH match the maximum and a cashier
/// would reach one they should not.
fn require_shift_scope(
    connection: &Connection,
    shift_id: &str,
    user_id: &str,
) -> PosResult<()> {
    if role_of(connection, user_id)? == UserRole::Admin {
        return Ok(());
    }

    let permitted: Option<i64> = connection
        .query_row(
            "SELECT 1
               FROM shifts s
              WHERE s.id = ?1
                AND (
                      (s.closed_at IS NULL AND s.opened_by_user_id = ?2)
                   OR (s.closed_by_user_id = ?2
                       AND s.id = (SELECT id FROM shifts
                                    WHERE closed_at IS NOT NULL
                                    ORDER BY closed_at DESC, rowid DESC
                                    LIMIT 1))
                )",
            rusqlite::params![shift_id, user_id],
            |row| row.get(0),
        )
        .ok();

    permitted.map(|_| ()).ok_or_else(PosError::unauthorized)
}

/* ===========================================================================
 * The figures — every one of them over `v_active_orders`
 * ======================================================================== */

/// `gross`, `discounts`, `net`, and the order count over one WHERE clause.
///
/// Returned as four figures rather than a struct with a `total`, because
/// FR-087 requires all three to be shown and a fourth combined number is the
/// thing that gets shown instead.
fn totals(connection: &Connection, clause: &str, arg: &[&dyn rusqlite::ToSql]) -> PosResult<(i64, i64, i64, i64)> {
    let sql = format!(
        "SELECT COALESCE(SUM(o.subtotal_minor), 0),
                COALESCE(SUM(o.discount_amount_minor), 0),
                COALESCE(SUM(o.total_minor), 0),
                COUNT(*)
           FROM v_active_orders o
          WHERE {clause}"
    );
    Ok(connection.query_row(&sql, arg, |row| {
        Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?))
    })?)
}

/// FR-052 — the discounted orders, with whoever authorized each one.
fn discount_lines(connection: &Connection, shift_id: &str) -> PosResult<Vec<DiscountLine>> {
    let mut statement = connection.prepare(
        "SELECT o.order_number, o.discount_amount_minor, u.name
           FROM v_active_orders o
           LEFT JOIN users u ON u.id = o.discount_authorized_by_user_id
          WHERE o.shift_id = ?1 AND o.discount_amount_minor > 0
          ORDER BY o.order_number",
    )?;
    let rows = statement.query_map([shift_id], |row| {
        Ok(DiscountLine {
            order_number: row.get(0)?,
            amount_minor: row.get(1)?,
            authorized_by: row.get(2)?,
        })
    })?;
    Ok(rows.collect::<rusqlite::Result<Vec<_>>>()?)
}

/// FR-086 — the voided orders themselves, one of the two documented readers of
/// `orders` rather than `v_active_orders` in this module.
fn void_lines(connection: &Connection, shift_id: &str) -> PosResult<Vec<VoidLine>> {
    let mut statement = connection.prepare(
        "SELECT o.order_number, v.reason, u.name
           FROM voids v
           JOIN orders o ON o.id = v.order_id
           JOIN users u  ON u.id = v.voided_by_user_id
          WHERE o.shift_id = ?1
          ORDER BY o.order_number",
    )?;
    let rows = statement.query_map([shift_id], |row| {
        Ok(VoidLine {
            order_number: row.get(0)?,
            reason: row.get(1)?,
            voided_by: row.get(2)?,
        })
    })?;
    Ok(rows.collect::<rusqlite::Result<Vec<_>>>()?)
}

/// Cash taken over a date range, per `orders.business_date`.
///
/// `business_date` rather than `created_at`, because decision 1 stores the
/// business date explicitly so a sale at 00:10 on a shift that opened yesterday
/// files under the date it belongs to without any string slicing here.
fn cash_over_range(connection: &Connection, from: &str, to: &str) -> PosResult<i64> {
    Ok(connection.query_row(
        "SELECT COALESCE(SUM(p.amount_minor), 0)
           FROM payments p
           JOIN v_active_orders o ON o.id = p.order_id
          WHERE o.business_date BETWEEN ?1 AND ?2 AND p.method = 'cash'",
        [from, to],
        |row| row.get(0),
    )?)
}

fn bank_over_range(
    connection: &Connection,
    from: &str,
    to: &str,
) -> PosResult<Vec<BankByAccount>> {
    let mut statement = connection.prepare(
        "SELECT b.id, b.display_name, COALESCE(SUM(p.amount_minor), 0)
           FROM payments p
           JOIN v_active_orders o ON o.id = p.order_id
           JOIN bank_accounts b   ON b.id = p.bank_account_id
          WHERE o.business_date BETWEEN ?1 AND ?2 AND p.method = 'bank'
          GROUP BY b.id, b.display_name
          ORDER BY b.display_name",
    )?;
    let rows = statement.query_map([from, to], |row| {
        Ok(BankByAccount {
            account_id: row.get(0)?,
            display_name: row.get(1)?,
            amount_minor: row.get(2)?,
        })
    })?;
    Ok(rows.collect::<rusqlite::Result<Vec<_>>>()?)
}

/// Net ÷ orders, **half-up to the whole pound** (FR-093a).
///
/// Zero orders is zero, not a division by zero and not an error: an empty
/// period is a designed zero state, never a failure (FR-091, SC-025).
fn average_ticket(net_minor: i64, order_count: i64) -> i64 {
    if order_count == 0 {
        return 0;
    }
    (net_minor * 2 + order_count) / (order_count * 2)
}

/* ===========================================================================
 * The four commands
 * ======================================================================== */

pub fn shift_report_in(
    connection: &Connection,
    shift_id: &str,
    user_id: &str,
) -> PosResult<ShiftReport> {
    require_shift_scope(connection, shift_id, user_id)?;

    let (opened_at, closed_at, opened_by, closed_by, opening_float_minor, counted) = connection
        .query_row(
            "SELECT s.opened_at, s.closed_at, o.name, c.name,
                    s.opening_float_minor, s.counted_cash_minor
               FROM shifts s
               JOIN users o      ON o.id = s.opened_by_user_id
               LEFT JOIN users c ON c.id = s.closed_by_user_id
              WHERE s.id = ?1",
            [shift_id],
            |row| {
                Ok((
                    row.get::<_, String>(0)?,
                    row.get::<_, Option<String>>(1)?,
                    row.get::<_, String>(2)?,
                    row.get::<_, Option<String>>(3)?,
                    row.get::<_, i64>(4)?,
                    row.get::<_, Option<i64>>(5)?,
                ))
            },
        )
        .map_err(|_| PosError::not_found("الوردية"))?;

    // Every drawer figure comes from `domain::shifts`, so this report and the
    // close screen cannot disagree (Principle VI).
    let expected = expected_cash_minor(connection, shift_id)?;
    let (gross_minor, discount_total_minor, net_minor, _) =
        totals(connection, "o.shift_id = ?1", &[&shift_id])?;

    Ok(ShiftReport {
        opened_at,
        closed_at,
        opened_by,
        closed_by,
        opening_float_minor,
        cash_sales_minor: cash_sales_minor(connection, shift_id)?,
        payouts_minor: payouts_minor(connection, shift_id)?,
        expected_cash_minor: expected,
        counted_cash_minor: counted,
        // `None` while the drawer is uncounted — a zero here would read as a
        // till that balances.
        variance_minor: counted.map(|counted| counted - expected),
        bank_by_account: bank_by_account(connection, shift_id)?,
        gross_minor,
        discount_total_minor,
        net_minor,
        discounts: discount_lines(connection, shift_id)?,
        void_count: void_count(connection, shift_id)?,
        voids: void_lines(connection, shift_id)?,
    })
}

pub fn daily_sales_report_in(
    connection: &Connection,
    from: &str,
    to: &str,
    user_id: &str,
) -> PosResult<DailySalesReport> {
    require_admin_role(connection, user_id)?;

    let (gross_minor, discount_total_minor, net_minor, order_count) = totals(
        connection,
        "o.business_date BETWEEN ?1 AND ?2",
        &[&from, &to],
    )?;

    Ok(DailySalesReport {
        from: from.to_string(),
        to: to.to_string(),
        cash_minor: cash_over_range(connection, from, to)?,
        bank_by_account: bank_over_range(connection, from, to)?,
        gross_minor,
        discount_total_minor,
        net_minor,
        order_count,
        average_ticket_minor: average_ticket(net_minor, order_count),
    })
}

pub fn product_report_in(
    connection: &Connection,
    from: &str,
    to: &str,
    user_id: &str,
) -> PosResult<ProductReport> {
    require_admin_role(connection, user_id)?;

    /*
     * Grouped by `item_id` and `category_name_at_sale`, per the contract.
     *
     * `MAX(oi.rowid)` is doing real work: SQLite resolves the other bare
     * columns from the row that produced the max, so `name_at_sale` is the
     * MOST RECENT name the item sold under. Grouping by the name instead would
     * split a renamed item into two lines, which is the exact failure
     * `item_id` survives on `order_items` to prevent.
     */
    let mut statement = connection.prepare(
        "SELECT oi.item_id, oi.name_at_sale, oi.category_name_at_sale,
                SUM(oi.qty), SUM(oi.line_total_minor), MAX(oi.rowid)
           FROM order_items oi
           JOIN v_active_orders o ON o.id = oi.order_id
          WHERE o.business_date BETWEEN ?1 AND ?2
          GROUP BY oi.item_id, oi.category_name_at_sale
          ORDER BY SUM(oi.qty) DESC, oi.name_at_sale",
    )?;
    let products = statement
        .query_map([from, to], |row| {
            Ok(ProductLine {
                item_id: row.get(0)?,
                name_at_sale: row.get(1)?,
                category_name_at_sale: row.get(2)?,
                qty: row.get(3)?,
                revenue_minor: row.get(4)?,
            })
        })?
        .collect::<rusqlite::Result<Vec<_>>>()?;

    // The LOCAL hour, read straight off the stored string — timestamps are
    // stored local (decision 5) precisely so there is no conversion here.
    let mut statement = connection.prepare(
        "SELECT CAST(strftime('%H', o.created_at) AS INTEGER),
                COUNT(*), COALESCE(SUM(o.total_minor), 0)
           FROM v_active_orders o
          WHERE o.business_date BETWEEN ?1 AND ?2
          GROUP BY 1
          ORDER BY 1",
    )?;
    let hourly = statement
        .query_map([from, to], |row| {
            Ok(HourlyLine {
                hour: row.get(0)?,
                order_count: row.get(1)?,
                revenue_minor: row.get(2)?,
            })
        })?
        .collect::<rusqlite::Result<Vec<_>>>()?;

    Ok(ProductReport {
        from: from.to_string(),
        to: to.to_string(),
        products,
        hourly,
    })
}

pub fn list_shifts_in(
    connection: &Connection,
    from: &str,
    to: &str,
    user_id: &str,
) -> PosResult<Vec<ShiftSummary>> {
    require_admin_role(connection, user_id)?;

    let mut statement = connection.prepare(
        "SELECT s.id, s.opened_at, s.closed_at, o.name, c.name, s.counted_cash_minor
           FROM shifts s
           JOIN users o      ON o.id = s.opened_by_user_id
           LEFT JOIN users c ON c.id = s.closed_by_user_id
          WHERE substr(s.opened_at, 1, 10) BETWEEN ?1 AND ?2
          ORDER BY s.opened_at DESC",
    )?;
    let rows = statement
        .query_map([from, to], |row| {
            Ok((
                row.get::<_, String>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, Option<String>>(2)?,
                row.get::<_, String>(3)?,
                row.get::<_, Option<String>>(4)?,
                row.get::<_, Option<i64>>(5)?,
            ))
        })?
        .collect::<rusqlite::Result<Vec<_>>>()?;

    let mut summaries = Vec::with_capacity(rows.len());
    for (id, opened_at, closed_at, opened_by, closed_by, counted) in rows {
        // Computed, never stored (Principle VI) — the same formula the close
        // screen and `shift_report` use, so all three agree by construction.
        let variance_minor = match counted {
            Some(counted) => Some(counted - expected_cash_minor(connection, &id)?),
            None => None,
        };
        summaries.push(ShiftSummary {
            id,
            opened_at,
            closed_at,
            opened_by,
            closed_by,
            variance_minor,
        });
    }
    Ok(summaries)
}

/* ===========================================================================
 * Commands
 * ======================================================================== */

/// FR-081, FR-090a. A cashier reaches their own shift and nothing else.
#[tauri::command]
pub fn shift_report(
    db: State<'_, Db>,
    shift_id: String,
    user_id: String,
) -> PosResult<ShiftReport> {
    db.with(|c| shift_report_in(c, &shift_id, &user_id))
}

/// FR-083, FR-085. Administrator only.
#[tauri::command]
pub fn daily_sales_report(
    db: State<'_, Db>,
    from: String,
    to: String,
    user_id: String,
) -> PosResult<DailySalesReport> {
    db.with(|c| daily_sales_report_in(c, &from, &to, &user_id))
}

/// FR-084, FR-085. Administrator only.
#[tauri::command]
pub fn product_report(
    db: State<'_, Db>,
    from: String,
    to: String,
    user_id: String,
) -> PosResult<ProductReport> {
    db.with(|c| product_report_in(c, &from, &to, &user_id))
}

/// FR-085, FR-090a. Administrator only — this is the shift picker, and a
/// cashier is offered none.
#[tauri::command]
pub fn list_shifts(
    db: State<'_, Db>,
    from: String,
    to: String,
    user_id: String,
) -> PosResult<Vec<ShiftSummary>> {
    db.with(|c| list_shifts_in(c, &from, &to, &user_id))
}

/* ===========================================================================
 * Tests — T211, T213
 * ======================================================================== */

#[cfg(test)]
mod tests {
    use super::*;
    use crate::domain::shifts::{close_shift_in, open_shift_in, record_payout_in};

    /* -----------------------------------------------------------------------
     * The seeded fixture day — T212, the Rust half
     *
     * The same day as `tests/fixtures/seedDay.ts`, figure for figure, and the
     * reason both exist is SC-023: the three reports are reconciled against
     * HAND-CALCULATED numbers, not against whatever this code happens to
     * produce. The hand calculation is written out in `expectations` below.
     * -------------------------------------------------------------------- */

    const DAY: &str = "2026-08-16";

    fn migrated() -> Db {
        let db = Db::open_in_memory().unwrap();
        db.with_mut(crate::db::migrations::run).unwrap();
        db.with(|c| {
            c.execute_batch(
                "INSERT INTO users (id, name, role, pin_hash)
                   VALUES ('admin', 'حسن', 'admin', 'x'),
                          ('cash1', 'فاطمة', 'cashier', 'x'),
                          ('cash2', 'عمر', 'cashier', 'x');
                 INSERT INTO categories (id, name, display_order)
                   VALUES ('c1', 'مشويات', 1), ('c2', 'مشروبات', 2);
                 INSERT INTO items (id, name, price_minor, category_id)
                   VALUES ('i1', 'شواية', 5000, 'c1'),
                          ('i2', 'دجاج', 3000, 'c1'),
                          ('i3', 'عصير', 1000, 'c2');
                 INSERT INTO bank_accounts (id, display_name, account_identifier)
                   VALUES ('b1', 'بنك الخرطوم', '4471'),
                          ('b2', 'بنك أم درمان', '9903');",
            )?;
            Ok(())
        })
        .unwrap();
        db
    }

    /// One order with its lines and its single payment, written directly.
    ///
    /// Direct SQL rather than `commit_order`, deliberately: this fixture has to
    /// be able to place an order at a chosen hour of the day for the hourly
    /// breakdown, and `commit_order` correctly uses the wall clock.
    #[allow(clippy::too_many_arguments)]
    fn sell(
        db: &Db,
        number: i64,
        shift_id: &str,
        hour: &str,
        lines: &[(&str, &str, &str, i64, i64)],
        discount: Option<(&str, i64, i64, Option<&str>)>,
        method: &str,
        account: Option<&str>,
        voided: bool,
    ) {
        let order_id = format!("o{number}");
        let created = format!("{DAY}T{hour}:00:00");
        let subtotal: i64 = lines.iter().map(|(_, _, _, qty, unit)| qty * unit).sum();
        let (discount_type, discount_value, discount_amount, authorizer) = match discount {
            Some((kind, value, amount, by)) => (Some(kind), Some(value), amount, by),
            None => (None, None, 0, None),
        };
        let total = subtotal - discount_amount;

        db.with(|c| {
            c.execute(
                "INSERT INTO orders (id, order_number, business_date, shift_id,
                                     subtotal_minor, discount_type, discount_value,
                                     discount_amount_minor,
                                     discount_authorized_by_user_id,
                                     total_minor, user_id, created_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, 'cash1', ?11)",
                rusqlite::params![
                    order_id, number, DAY, shift_id, subtotal, discount_type,
                    discount_value, discount_amount, authorizer, total, created
                ],
            )?;
            for (index, (item_id, name, category, qty, unit)) in lines.iter().enumerate() {
                c.execute(
                    "INSERT INTO order_items (id, order_id, item_id, name_at_sale,
                                              unit_price_at_sale_minor,
                                              category_name_at_sale, qty,
                                              line_total_minor)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
                    rusqlite::params![
                        format!("l{number}-{index}"),
                        order_id,
                        item_id,
                        name,
                        unit,
                        category,
                        qty,
                        qty * unit
                    ],
                )?;
            }
            c.execute(
                "INSERT INTO payments (id, order_id, method, amount_minor,
                                       bank_account_id, reference_no, created_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
                rusqlite::params![
                    format!("p{number}"),
                    order_id,
                    method,
                    total,
                    account,
                    account.map(|_| format!("REF-{number}")),
                    created
                ],
            )?;
            if voided {
                c.execute(
                    "INSERT INTO voids (id, order_id, reason, voided_by_user_id, voided_at)
                     VALUES (?1, ?2, 'طلب خاطئ', 'admin', ?3)",
                    rusqlite::params![format!("v{number}"), order_id, created],
                )?;
            }
            Ok(())
        })
        .unwrap();
    }

    /// The seeded fixture day (T212, quickstart.md *The seeded fixture day*).
    ///
    /// Six orders on one shift, opened with a 2,000 float:
    ///
    /// | # | hour | lines                    | subtotal | discount | total | paid |
    /// |---|------|--------------------------|---------:|---------:|------:|------|
    /// | 1 | 12   | 2× شواية                 |   10,000 |        0 | 10,000| cash |
    /// | 2 | 12   | 1× شواية, 3× عصير         |    8,000 |        0 |  8,000| bank b1 |
    /// | 3 | 13   | 2× دجاج                  |    6,000 |  600 10% |  5,400| cash |
    /// | 4 | 13   | 1× عصير                  |    1,000 |        0 |  1,000| bank b2 |
    /// | 5 | 14   | 4× دجاج                  |   12,000 | 2,000 amt| 10,000| cash |
    /// | 6 | 14   | 1× شواية                 |    5,000 |        0 |  5,000| cash | VOIDED
    ///
    /// One payout of 1,500. Counted cash 25,900.
    fn seeded_day(db: &Db) -> String {
        let shift = db.with(|c| open_shift_in(c, 2_000, "cash1")).unwrap().id;

        sell(db, 1, &shift, "12", &[("i1", "شواية", "مشويات", 2, 5_000)],
             None, "cash", None, false);
        sell(db, 2, &shift, "12",
             &[("i1", "شواية", "مشويات", 1, 5_000), ("i3", "عصير", "مشروبات", 3, 1_000)],
             None, "bank", Some("b1"), false);
        sell(db, 3, &shift, "13", &[("i2", "دجاج", "مشويات", 2, 3_000)],
             Some(("percent", 10, 600, None)), "cash", None, false);
        sell(db, 4, &shift, "13", &[("i3", "عصير", "مشروبات", 1, 1_000)],
             None, "bank", Some("b2"), false);
        sell(db, 5, &shift, "14", &[("i2", "دجاج", "مشويات", 4, 3_000)],
             Some(("amount", 2_000, 2_000, Some("admin"))), "cash", None, false);
        sell(db, 6, &shift, "14", &[("i1", "شواية", "مشويات", 1, 5_000)],
             None, "cash", None, true);

        db.with(|c| record_payout_in(c, &shift, 1_500, "غاز", "cash1"))
            .unwrap();
        shift
    }

    /* -----------------------------------------------------------------------
     * T213 — reconciliation against hand-calculated figures (SC-023)
     * -------------------------------------------------------------------- */

    #[test]
    fn the_shift_report_matches_the_hand_calculated_fixture_day() {
        // Hand-calculated from the table above, active orders only:
        //   cash sales   10,000 + 5,400 + 10,000            = 25,400
        //   expected      2,000 float + 25,400 − 1,500       = 25,900
        //   bank          b1 8,000, b2 1,000                 =  9,000 (never merged)
        //   gross        10,000 + 8,000 + 6,000 + 1,000 + 12,000 = 37,000
        //   discounts       600 + 2,000                      =  2,600
        //   net          37,000 − 2,600                      = 34,400
        // The voided order 6 contributes to none of them; its count does.
        let db = migrated();
        let shift = seeded_day(&db);
        db.with_mut(|c| close_shift_in(c, &shift, 25_900, "cash1"))
            .unwrap();

        let report = db.with(|c| shift_report_in(c, &shift, "admin")).unwrap();

        assert_eq!(report.cash_sales_minor, 25_400);
        assert_eq!(report.payouts_minor, 1_500);
        assert_eq!(report.expected_cash_minor, 25_900);
        assert_eq!(report.counted_cash_minor, Some(25_900));
        assert_eq!(report.variance_minor, Some(0));

        assert_eq!(report.gross_minor, 37_000);
        assert_eq!(report.discount_total_minor, 2_600);
        assert_eq!(report.net_minor, 34_400);
        // FR-087 — three distinct figures, and the arithmetic between them holds.
        assert_eq!(report.gross_minor - report.discount_total_minor, report.net_minor);

        // FR-047, SC-012 — per account, never summed into the drawer.
        assert_eq!(report.bank_by_account.len(), 2);
        let bank_total: i64 = report.bank_by_account.iter().map(|b| b.amount_minor).sum();
        assert_eq!(bank_total, 9_000);
        assert_ne!(report.expected_cash_minor, 25_900 + bank_total);

        // FR-052 — both discounts listed, and only the over-threshold one names
        // an authorizer.
        assert_eq!(report.discounts.len(), 2);
        assert_eq!(report.discounts[0].order_number, 3);
        assert_eq!(report.discounts[0].authorized_by, None);
        assert_eq!(report.discounts[1].amount_minor, 2_000);
        assert_eq!(report.discounts[1].authorized_by.as_deref(), Some("حسن"));

        // FR-086 — the void contributed zero and is still reported.
        assert_eq!(report.void_count, 1);
        assert_eq!(report.voids.len(), 1);
        assert_eq!(report.voids[0].order_number, 6);
        assert_eq!(report.voids[0].voided_by, "حسن");

        assert_eq!(report.opened_by, "فاطمة");
        assert_eq!(report.closed_by.as_deref(), Some("فاطمة"));
    }

    #[test]
    fn the_daily_sales_report_matches_the_hand_calculated_fixture_day() {
        // Same day, same hand calculation:
        //   cash 25,400 · bank b1 8,000 + b2 1,000 · gross 37,000
        //   discounts 2,600 · net 34,400 · 5 active orders
        //   average ticket 34,400 / 5 = 6,880 exactly
        let db = migrated();
        seeded_day(&db);

        let report = db
            .with(|c| daily_sales_report_in(c, DAY, DAY, "admin"))
            .unwrap();

        assert_eq!(report.cash_minor, 25_400);
        assert_eq!(report.bank_by_account.len(), 2);
        assert_eq!(report.bank_by_account[0].amount_minor + report.bank_by_account[1].amount_minor, 9_000);
        assert_eq!(report.gross_minor, 37_000);
        assert_eq!(report.discount_total_minor, 2_600);
        assert_eq!(report.net_minor, 34_400);
        assert_eq!(report.order_count, 5);
        assert_eq!(report.average_ticket_minor, 6_880);

        // FR-088 — cash and bank are never one figure. 25,400 + 9,000 = 34,400
        // is the net, and the report reaches it as two separately named
        // components rather than reporting only the sum.
        assert_eq!(report.cash_minor + 9_000, report.net_minor);
    }

    #[test]
    fn the_product_report_matches_the_hand_calculated_fixture_day() {
        // Active orders only:
        //   شواية  2 + 1        = 3  → 15,000
        //   دجاج   2 + 4        = 6  → 18,000
        //   عصير   3 + 1        = 4  →  4,000
        // The voided order's 1× شواية is absent from both figures.
        // Hourly, by local hour of created_at, on order totals:
        //   12 → 2 orders, 10,000 + 8,000 = 18,000
        //   13 → 2 orders,  5,400 + 1,000 =  6,400
        //   14 → 1 order,                    10,000
        let db = migrated();
        seeded_day(&db);

        let report = db.with(|c| product_report_in(c, DAY, DAY, "admin")).unwrap();

        assert_eq!(report.products.len(), 3);
        let chicken = report
            .products
            .iter()
            .find(|p| p.item_id == "i2")
            .expect("دجاج missing");
        assert_eq!(chicken.qty, 6);
        assert_eq!(chicken.revenue_minor, 18_000);
        assert_eq!(chicken.category_name_at_sale, "مشويات");

        let grill = report.products.iter().find(|p| p.item_id == "i1").unwrap();
        assert_eq!(grill.qty, 3, "the voided order's line was counted");
        assert_eq!(grill.revenue_minor, 15_000);

        assert_eq!(
            report.hourly,
            vec![
                HourlyLine { hour: 12, order_count: 2, revenue_minor: 18_000 },
                HourlyLine { hour: 13, order_count: 2, revenue_minor: 6_400 },
                HourlyLine { hour: 14, order_count: 1, revenue_minor: 10_000 },
            ]
        );
    }

    /* -----------------------------------------------------------------------
     * T211 — read-only, and `v_active_orders` everywhere (FR-089, SC-024)
     * -------------------------------------------------------------------- */

    #[test]
    fn every_report_writes_zero_rows() {
        // FR-089 asserted against row counts rather than against inspection: a
        // report that quietly wrote something would be invisible in the figures
        // it returned.
        let db = migrated();
        let shift = seeded_day(&db);

        let tables = [
            "orders", "order_items", "payments", "voids", "payouts", "shifts",
            "users", "items", "categories", "bank_accounts", "print_jobs",
            "settings",
        ];
        let counts = |db: &Db| -> Vec<i64> {
            tables
                .iter()
                .map(|table| {
                    db.with(|c| {
                        Ok(c.query_row(
                            &format!("SELECT COUNT(*) FROM {table}"),
                            [],
                            |r| r.get(0),
                        )?)
                    })
                    .unwrap()
                })
                .collect()
        };

        let before = counts(&db);
        db.with(|c| shift_report_in(c, &shift, "admin")).unwrap();
        db.with(|c| daily_sales_report_in(c, DAY, DAY, "admin")).unwrap();
        db.with(|c| product_report_in(c, DAY, DAY, "admin")).unwrap();
        db.with(|c| list_shifts_in(c, DAY, DAY, "admin")).unwrap();
        assert_eq!(counts(&db), before, "a report changed the database");
    }

    #[test]
    fn a_shift_where_everything_was_voided_reads_all_zeros_with_a_void_count() {
        // SC-025 and SC-024 in one: the zero state is a designed screen, and
        // the void count is the one figure that is NOT zero.
        let db = migrated();
        let shift = db.with(|c| open_shift_in(c, 1_000, "cash1")).unwrap().id;
        sell(&db, 1, &shift, "12", &[("i1", "شواية", "مشويات", 1, 5_000)],
             None, "cash", None, true);
        sell(&db, 2, &shift, "13", &[("i3", "عصير", "مشروبات", 2, 1_000)],
             None, "bank", Some("b1"), true);

        let report = db.with(|c| shift_report_in(c, &shift, "admin")).unwrap();
        assert_eq!(report.cash_sales_minor, 0);
        assert_eq!(report.gross_minor, 0);
        assert_eq!(report.discount_total_minor, 0);
        assert_eq!(report.net_minor, 0);
        assert!(report.bank_by_account.is_empty());
        assert_eq!(report.expected_cash_minor, 1_000, "only the float remains");
        assert_eq!(report.void_count, 2, "the count is not zero");

        // …and the product report over that day sells nothing.
        let products = db.with(|c| product_report_in(c, DAY, DAY, "admin")).unwrap();
        assert!(products.products.is_empty());
        assert!(products.hourly.is_empty());
    }

    #[test]
    fn an_empty_period_is_zeros_and_not_an_error() {
        // FR-091. A period with no sales is a designed screen, never a refusal.
        let db = migrated();
        let daily = db
            .with(|c| daily_sales_report_in(c, "2020-01-01", "2020-01-31", "admin"))
            .unwrap();
        assert_eq!(daily.gross_minor, 0);
        assert_eq!(daily.order_count, 0);
        assert_eq!(daily.average_ticket_minor, 0, "no division by zero");
        assert!(daily.bank_by_account.is_empty());

        let shifts = db
            .with(|c| list_shifts_in(c, "2020-01-01", "2020-01-31", "admin"))
            .unwrap();
        assert!(shifts.is_empty());
    }

    /* -----------------------------------------------------------------------
     * T210 — scope, enforced in the command (FR-090a, SC-009a)
     * -------------------------------------------------------------------- */

    #[test]
    fn a_cashier_reaches_no_period_report_and_no_shift_list() {
        // Outright, not narrowed. The interface offers no date selection, but
        // the interface is not the control — this is.
        let db = migrated();
        seeded_day(&db);

        for error in [
            db.with(|c| daily_sales_report_in(c, DAY, DAY, "cash1")).unwrap_err(),
            db.with(|c| product_report_in(c, DAY, DAY, "cash1")).unwrap_err(),
            db.with(|c| list_shifts_in(c, DAY, DAY, "cash1")).unwrap_err(),
        ] {
            assert_eq!(error.kind(), "Unauthorized");
        }
    }

    #[test]
    fn a_cashier_reaches_their_own_open_shift_and_no_other() {
        let db = migrated();
        let shift = seeded_day(&db);

        // Their own open shift: permitted.
        db.with(|c| shift_report_in(c, &shift, "cash1")).unwrap();

        // Another cashier's: refused, even though it is the same shift row.
        let error = db.with(|c| shift_report_in(c, &shift, "cash2")).unwrap_err();
        assert_eq!(error.kind(), "Unauthorized");

        // An administrator: permitted.
        db.with(|c| shift_report_in(c, &shift, "admin")).unwrap();
    }

    #[test]
    fn a_cashier_keeps_the_shift_they_just_closed_and_loses_the_one_before() {
        // The handover document stays reachable; yesterday's does not.
        let db = migrated();
        let first = db.with(|c| open_shift_in(c, 0, "cash1")).unwrap().id;
        db.with_mut(|c| close_shift_in(c, &first, 0, "cash1")).unwrap();

        let second = db.with(|c| open_shift_in(c, 0, "cash1")).unwrap().id;
        db.with_mut(|c| close_shift_in(c, &second, 0, "cash1")).unwrap();

        db.with(|c| shift_report_in(c, &second, "cash1")).unwrap();

        let error = db.with(|c| shift_report_in(c, &first, "cash1")).unwrap_err();
        assert_eq!(
            error.kind(),
            "Unauthorized",
            "a cashier reached a shift older than the one they just closed"
        );
    }

    #[test]
    fn an_unknown_or_inactive_caller_is_unauthorized_not_not_found() {
        // The same reasoning as `domain::require_admin`: which of the two it is
        // tells an attacker at an unattended till which half to keep guessing.
        let db = migrated();
        let shift = seeded_day(&db);
        db.with(|c| {
            c.execute("UPDATE users SET is_active = 0 WHERE id = 'cash1'", [])?;
            Ok(())
        })
        .unwrap();

        for user in ["nobody", "cash1"] {
            let error = db.with(|c| shift_report_in(c, &shift, user)).unwrap_err();
            assert_eq!(error.kind(), "Unauthorized");
        }
    }

    #[test]
    fn an_open_shift_reports_no_counted_cash_and_no_variance() {
        // A zero variance against an uncounted drawer would read as a till that
        // balances. `None` is the honest answer.
        let db = migrated();
        let shift = seeded_day(&db);

        let report = db.with(|c| shift_report_in(c, &shift, "admin")).unwrap();
        assert_eq!(report.counted_cash_minor, None);
        assert_eq!(report.variance_minor, None);
        assert_eq!(report.closed_at, None);
        assert_eq!(report.closed_by, None);
    }

    #[test]
    fn list_shifts_computes_variance_and_never_reads_a_stored_one() {
        let db = migrated();
        let shift = seeded_day(&db);
        db.with_mut(|c| close_shift_in(c, &shift, 25_600, "cash1"))
            .unwrap();

        let shifts = db.with(|c| list_shifts_in(c, DAY, DAY, "admin")).unwrap();
        assert_eq!(shifts.len(), 1);
        // 25,600 counted − 25,900 expected = −300, hand-calculated.
        assert_eq!(shifts[0].variance_minor, Some(-300));
        assert_eq!(shifts[0].opened_by, "فاطمة");
    }

    #[test]
    fn a_renamed_item_stays_one_line_under_its_most_recent_name() {
        // Why `item_id` survives on `order_items` at all. Grouping by the
        // snapshot name would split the item in two and silently halve every
        // quantity the owner reads.
        let db = migrated();
        let shift = db.with(|c| open_shift_in(c, 0, "cash1")).unwrap().id;
        sell(&db, 1, &shift, "12", &[("i1", "شواية", "مشويات", 2, 5_000)],
             None, "cash", None, false);
        sell(&db, 2, &shift, "13", &[("i1", "شواية كبيرة", "مشويات", 1, 6_000)],
             None, "cash", None, false);

        let report = db.with(|c| product_report_in(c, DAY, DAY, "admin")).unwrap();
        assert_eq!(report.products.len(), 1);
        assert_eq!(report.products[0].qty, 3);
        assert_eq!(report.products[0].revenue_minor, 16_000);
        assert_eq!(report.products[0].name_at_sale, "شواية كبيرة");
    }

    #[test]
    fn the_average_ticket_rounds_half_up_to_the_whole_pound() {
        // FR-093a — one minor unit is one whole pound, so there is no fraction
        // to carry and the rounding has to be decided somewhere. Here.
        assert_eq!(average_ticket(0, 0), 0);
        assert_eq!(average_ticket(10, 4), 3); // 2.5 → 3
        assert_eq!(average_ticket(9, 4), 2); // 2.25 → 2
        assert_eq!(average_ticket(34_400, 5), 6_880);
    }
}
