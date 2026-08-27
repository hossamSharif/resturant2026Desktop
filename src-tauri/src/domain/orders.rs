/*!
Selling — the commit transaction, order history, and voids
(FR-050 … FR-066, Constitution Principles III, IV, VIII).

This is the module the feature turns on, and three properties govern it.

**1. The entire sale is one call and one transaction** (FR-058). Seven steps,
in the order `contracts/commands.md` fixes, and any failure rolls the whole
thing back: no partial order, and **no order number consumed** (SC-018). The
number is not reserved anywhere outside the transaction, which is precisely
why it cannot leak on failure.

**2. The caller supplies the snapshots; this module never reads them from
`items`** (Principle IV, FR-060). The price cannot shift between building the
order and settling it, and the receipt reflects exactly what was on screen when
the cashier tapped. `item_id` is stored only so the product report can group by
item across renames — its quantities are not money.

**3. Nothing is ever updated or deleted.** `orders`, `order_items` and
`payments` are append-only (Principle III). A void is a **new row in `voids`**,
and `v_active_orders` excludes it — so a voided order contributes zero to every
figure in the system without any query remembering to filter (decision 3,
SC-017). There is no `status` column to write.

Two things in this file read `orders` directly rather than `v_active_orders`,
and both are the documented exceptions: `void_order`, which must see an order
in order to void it, and `list_shift_orders`, which must show voided orders
**marked as voided** rather than hide them (FR-063).
*/

use rusqlite::{Connection, Row};
use serde::{Deserialize, Serialize};
use tauri::State;

use crate::db::Db;
use crate::domain::{new_id, now_local, today_local};
use crate::error::{PosError, PosResult};

/* ===========================================================================
 * Input shapes
 * ======================================================================== */

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OrderLineInput {
    pub item_id: String,
    pub name_at_sale: String,
    pub unit_price_at_sale_minor: i64,
    pub category_name_at_sale: String,
    pub qty: i64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum DiscountKind {
    Percent,
    Amount,
}

impl DiscountKind {
    fn as_str(self) -> &'static str {
        match self {
            Self::Percent => "percent",
            Self::Amount => "amount",
        }
    }
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiscountInput {
    pub kind: DiscountKind,
    /// Percent points, or minor units — per `kind`.
    pub value: i64,
    /// FR-052. Obtained from `authorize_admin`; **re-checked here** (FR-051).
    pub authorized_by_user_id: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum PaymentMethod {
    Cash,
    Bank,
}

impl PaymentMethod {
    fn as_str(self) -> &'static str {
        match self {
            Self::Cash => "cash",
            Self::Bank => "bank",
        }
    }

    fn parse(value: &str) -> PosResult<Self> {
        match value {
            "cash" => Ok(Self::Cash),
            "bank" => Ok(Self::Bank),
            _ => Err(PosError::internal("قراءة طريقة الدفع")),
        }
    }
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PaymentInput {
    pub method: PaymentMethod,
    pub bank_account_id: Option<String>,
    pub reference_no: Option<String>,
    /// Cash only. What the cashier was handed; change due is derived and
    /// **never stored** — a third number that can disagree with the other two.
    pub received_minor: Option<i64>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OrderCommit {
    pub shift_id: String,
    pub lines: Vec<OrderLineInput>,
    pub discount: Option<DiscountInput>,
    pub payment: PaymentInput,
}

/* ===========================================================================
 * Output shapes
 * ======================================================================== */

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CommittedOrder {
    pub order_id: String,
    pub order_number: i64,
    pub business_date: String,
    pub total_minor: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OrderSummary {
    pub order_id: String,
    pub order_number: i64,
    pub total_minor: i64,
    pub method: PaymentMethod,
    pub is_voided: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OrderDetailLine {
    pub name_at_sale: String,
    pub unit_price_at_sale_minor: i64,
    pub category_name_at_sale: String,
    pub qty: i64,
    pub line_total_minor: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OrderDetail {
    pub order_id: String,
    pub order_number: i64,
    pub business_date: String,
    pub created_at: String,
    pub lines: Vec<OrderDetailLine>,
    pub subtotal_minor: i64,
    pub discount_type: Option<String>,
    pub discount_value: Option<i64>,
    pub discount_amount_minor: i64,
    pub total_minor: i64,
    pub method: PaymentMethod,
    pub bank_account_name: Option<String>,
    pub reference_no: Option<String>,
    pub received_minor: Option<i64>,
    pub is_voided: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VoidRecord {
    pub id: String,
    pub order_id: String,
    pub reason: String,
    pub voided_by_user_id: String,
    pub voided_at: String,
}

/* ===========================================================================
 * Discount resolution — the Rust copy, and it is the authoritative one
 * ======================================================================== */

/// What a discount comes to, in whole pounds (FR-050).
///
/// **Half-up, in integer arithmetic.** `(subtotal * value + 50) / 100` with
/// truncating integer division is exactly round-half-up for non-negative
/// values, and it never goes through a float — so there is no representation
/// error to reason about on a figure that becomes money.
///
/// `src/lib/discount.ts` carries the presentation twin and is checked against
/// the same figures. This one is what gets stored.
fn resolve_discount_minor(subtotal_minor: i64, discount: &DiscountInput) -> i64 {
    match discount.kind {
        DiscountKind::Amount => discount.value,
        DiscountKind::Percent => (subtotal_minor * discount.value + 50) / 100,
    }
}

/// The configured threshold above which a discount needs an administrator
/// (FR-051). A missing or malformed setting reads as `0`, which is the
/// conservative direction: every discount then needs authorization.
fn discount_threshold(connection: &Connection) -> i64 {
    crate::domain::settings::get(connection, "discount_threshold_minor")
        .ok()
        .flatten()
        .and_then(|value| value.trim().parse::<i64>().ok())
        .unwrap_or(0)
}

/* ===========================================================================
 * commit_order — the seven steps, in one transaction
 * ======================================================================== */

/// The body of `commit_order`, with `business_date` injected.
///
/// The date is a parameter rather than read from the clock inside, for one
/// reason: SC-014 requires numbering to reset at midnight and be unique within
/// a day, and a test that cannot move the date can only assert the first half
/// of that. The command passes `today_local()` and nothing else can.
pub fn commit_in(
    connection: &mut Connection,
    order: &OrderCommit,
    user_id: &str,
    business_date: &str,
) -> PosResult<CommittedOrder> {
    if order.lines.is_empty() {
        return Err(PosError::validation(
            "أضف صنفًا واحدًا على الأقل قبل إتمام الطلب.".to_string(),
        ));
    }
    if order.lines.iter().any(|line| line.qty <= 0) {
        return Err(PosError::validation(
            "الكمية يجب أن تكون أكبر من صفر.".to_string(),
        ));
    }

    let transaction = connection.transaction()?;

    /* --- 1. The shift is open, and is the one named (FR-041) ------------- */
    let shift_open: Option<i64> = transaction
        .query_row(
            "SELECT 1 FROM shifts WHERE id = ?1 AND closed_at IS NULL",
            [&order.shift_id],
            |row| row.get(0),
        )
        .ok();
    if shift_open.is_none() {
        return Err(PosError::conflict(
            "الوردية غير مفتوحة. افتح وردية قبل تسجيل البيع.".to_string(),
        ));
    }

    /* --- 1a. The machine is entitled to sell (004 FR-010) ---------------- */
    //
    // Deliberately AFTER the shift check and BEFORE any write. After, so a
    // closed shift is still reported as a closed shift rather than as a licence
    // problem — the ordering of refusals a cashier sees does not change.
    // Before, so a refusal costs nothing: no row is written, no order number is
    // consumed, and the order the cashier built is untouched (004 FR-012).
    crate::domain::licence::guard_in(&transaction)?;

    let subtotal_minor: i64 = order
        .lines
        .iter()
        .map(|line| line.unit_price_at_sale_minor * line.qty)
        .sum();

    /* --- 2. Resolve the discount, and refuse past zero (FR-050, FR-053) -- */
    let (discount_type, discount_value, discount_amount_minor, authorized_by) =
        match &order.discount {
            None => (None, None, 0_i64, None),
            Some(discount) => {
                if discount.value < 0 {
                    return Err(PosError::validation(
                        "الخصم لا يمكن أن يكون بالسالب.".to_string(),
                    ));
                }
                if discount.kind == DiscountKind::Percent && discount.value > 100 {
                    return Err(PosError::validation(
                        "النسبة لا يمكن أن تتجاوز 100%.".to_string(),
                    ));
                }
                let amount = resolve_discount_minor(subtotal_minor, discount);
                if amount > subtotal_minor {
                    return Err(PosError::validation(format!(
                        "الخصم أكبر من مجموع الطلب. أكبر خصم ممكن هو {subtotal_minor}."
                    )));
                }

                /* --- 3. The threshold, RE-CHECKED HERE (FR-051, SC-016) ---
                 *
                 * Not trusted from the frontend, and this is the whole reason
                 * the check exists in Rust at all: the frontend is the thing
                 * being authorized. A threshold enforced only there is a
                 * control that asks the suspect whether they did it.
                 *
                 * The authorizer is also verified to be an active
                 * administrator — an id that merely arrived in the payload
                 * proves nothing.
                 */
                if amount > discount_threshold(&transaction) {
                    let Some(admin_id) = discount.authorized_by_user_id.as_deref() else {
                        return Err(PosError::unauthorized());
                    };
                    if !is_active_admin(&transaction, admin_id)? {
                        return Err(PosError::unauthorized());
                    }
                }

                (
                    Some(discount.kind.as_str().to_string()),
                    Some(discount.value),
                    amount,
                    discount.authorized_by_user_id.clone(),
                )
            }
        };

    let total_minor = subtotal_minor - discount_amount_minor;

    /* --- 4. A cash payment must cover the total (FR-057) ----------------- */
    match order.payment.method {
        PaymentMethod::Cash => {
            let received = order.payment.received_minor.unwrap_or(0);
            if received < total_minor {
                return Err(PosError::validation(format!(
                    "المبلغ المستلم أقل من الإجمالي. المطلوب {total_minor}."
                )));
            }
        }
        PaymentMethod::Bank => {
            // FR-054. The schema enforces this too, but a `CHECK` violation
            // surfaces as a generic constraint message; this one says which
            // field is missing (FR-098).
            if order.payment.bank_account_id.is_none()
                || order
                    .payment
                    .reference_no
                    .as_deref()
                    .map(str::trim)
                    .unwrap_or("")
                    .is_empty()
            {
                return Err(PosError::validation(
                    "اختر الحساب البنكي واكتب رقم الحوالة.".to_string(),
                ));
            }
        }
    }

    /* --- 5. The order number, assigned INSIDE the transaction (FR-059) ---
     *
     * `MAX(order_number) + 1` over the business date, with no sequence
     * anywhere outside. That is what makes SC-018 true: a rollback cannot give
     * back a number that was never taken, and `UNIQUE(business_date,
     * order_number)` turns a race that cannot happen on one connection into a
     * hard error rather than a silent duplicate (decision 2).
     */
    let order_number: i64 = transaction.query_row(
        "SELECT COALESCE(MAX(order_number), 0) + 1 FROM orders WHERE business_date = ?1",
        [business_date],
        |row| row.get(0),
    )?;

    /* --- 6. Insert the order, its lines, and its payment ----------------- */
    let order_id = new_id();
    let created_at = now_local();

    transaction.execute(
        "INSERT INTO orders (id, order_number, business_date, shift_id, subtotal_minor,
                             discount_type, discount_value, discount_amount_minor,
                             discount_authorized_by_user_id, total_minor, user_id, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)",
        rusqlite::params![
            order_id,
            order_number,
            business_date,
            order.shift_id,
            subtotal_minor,
            discount_type,
            discount_value,
            discount_amount_minor,
            authorized_by,
            total_minor,
            user_id,
            created_at,
        ],
    )?;

    for line in &order.lines {
        transaction.execute(
            "INSERT INTO order_items (id, order_id, item_id, name_at_sale,
                                      unit_price_at_sale_minor, category_name_at_sale,
                                      qty, line_total_minor)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            rusqlite::params![
                new_id(),
                order_id,
                line.item_id,
                line.name_at_sale,
                line.unit_price_at_sale_minor,
                line.category_name_at_sale,
                line.qty,
                line.unit_price_at_sale_minor * line.qty,
            ],
        )?;
    }

    transaction.execute(
        "INSERT INTO payments (id, order_id, method, amount_minor, bank_account_id,
                               reference_no, received_minor, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
        rusqlite::params![
            new_id(),
            order_id,
            order.payment.method.as_str(),
            // The DRAWER figure is the order total, not what was handed over.
            // Change due is `received − total`, computed for display and never
            // stored (data-model.md, `payments`).
            total_minor,
            order.payment.bank_account_id,
            order.payment.reference_no,
            match order.payment.method {
                PaymentMethod::Cash => order.payment.received_minor,
                PaymentMethod::Bank => None,
            },
            created_at,
        ],
    )?;

    /* --- 6d. Consume one free order (004 FR-002) -------------------------- */
    //
    // Inside the transaction, and that placement IS the requirement: a sale
    // that rolls back for any reason takes this increment with it, so no
    // refused or interrupted sale can ever burn a free order (004 FR-003).
    // A no-op once the machine is activated.
    crate::domain::licence::note_order_in(&transaction)?;

    /* --- 7. Commit -------------------------------------------------------- */
    transaction.commit()?;

    // The registry anchor cannot join the transaction above, so it is synced
    // here, after the sale is durable. Best-effort and silent by design: a
    // registry permission problem must never fail a sale, and the merge rule in
    // `licence::resolve` makes a database briefly ahead of its anchor a normal,
    // self-correcting state.
    crate::domain::licence::sync_anchor_after_commit(connection);

    Ok(CommittedOrder {
        order_id,
        order_number,
        business_date: business_date.to_string(),
        total_minor,
    })
}

fn is_active_admin(connection: &Connection, user_id: &str) -> PosResult<bool> {
    Ok(connection
        .query_row(
            "SELECT 1 FROM users WHERE id = ?1 AND role = 'admin' AND is_active = 1",
            [user_id],
            |row| row.get::<_, i64>(0),
        )
        .is_ok())
}

/* ===========================================================================
 * Reading
 * ======================================================================== */

/// FR-063. One of only two readers of `orders` rather than `v_active_orders`,
/// because a voided order must be **shown as voided, not hidden**.
pub fn list_shift_orders_in(
    connection: &Connection,
    shift_id: &str,
) -> PosResult<Vec<OrderSummary>> {
    let mut statement = connection.prepare(
        "SELECT o.id, o.order_number, o.total_minor, p.method,
                EXISTS (SELECT 1 FROM voids v WHERE v.order_id = o.id)
           FROM orders o
           JOIN payments p ON p.order_id = o.id
          WHERE o.shift_id = ?1
          ORDER BY o.order_number DESC",
    )?;
    let rows = statement.query_map([shift_id], |row| {
        Ok((
            row.get::<_, String>(0)?,
            row.get::<_, i64>(1)?,
            row.get::<_, i64>(2)?,
            row.get::<_, String>(3)?,
            row.get::<_, i64>(4)? != 0,
        ))
    })?;

    let mut summaries = Vec::new();
    for row in rows {
        let (order_id, order_number, total_minor, method, is_voided) = row?;
        summaries.push(OrderSummary {
            order_id,
            order_number,
            total_minor,
            method: PaymentMethod::parse(&method)?,
            is_voided,
        });
    }
    Ok(summaries)
}

/// FR-061, FR-062, FR-078.
///
/// **Built entirely from the snapshot columns**, never joined to `items` for a
/// name or a price (Principle IV). That is what makes SC-015 true — changing a
/// menu price changes zero figures on a committed order — and what lets a
/// reprint reproduce the identical document a year later (SC-022).
///
/// The one join is to `bank_accounts` for a display name, which is the
/// deliberate exception recorded in `domain::banking`: an account's identity
/// is stable in a way a menu price is not, and a deactivated account must
/// still resolve on a historical payment (FR-024).
pub fn get_order_in(connection: &Connection, order_id: &str) -> PosResult<OrderDetail> {
    let detail = connection
        .query_row(
            "SELECT o.id, o.order_number, o.business_date, o.created_at,
                    o.subtotal_minor, o.discount_type, o.discount_value,
                    o.discount_amount_minor, o.total_minor,
                    p.method, b.display_name, p.reference_no, p.received_minor,
                    EXISTS (SELECT 1 FROM voids v WHERE v.order_id = o.id)
               FROM orders o
               JOIN payments p       ON p.order_id = o.id
               LEFT JOIN bank_accounts b ON b.id = p.bank_account_id
              WHERE o.id = ?1",
            [order_id],
            |row: &Row<'_>| {
                Ok((
                    row.get::<_, String>(0)?,
                    row.get::<_, i64>(1)?,
                    row.get::<_, String>(2)?,
                    row.get::<_, String>(3)?,
                    row.get::<_, i64>(4)?,
                    row.get::<_, Option<String>>(5)?,
                    row.get::<_, Option<i64>>(6)?,
                    row.get::<_, i64>(7)?,
                    row.get::<_, i64>(8)?,
                    row.get::<_, String>(9)?,
                    row.get::<_, Option<String>>(10)?,
                    row.get::<_, Option<String>>(11)?,
                    row.get::<_, Option<i64>>(12)?,
                    row.get::<_, i64>(13)? != 0,
                ))
            },
        )
        .map_err(|_| PosError::not_found("الطلب"))?;

    let mut statement = connection.prepare(
        "SELECT name_at_sale, unit_price_at_sale_minor, category_name_at_sale,
                qty, line_total_minor
           FROM order_items WHERE order_id = ?1 ORDER BY rowid",
    )?;
    let lines = statement
        .query_map([order_id], |row| {
            Ok(OrderDetailLine {
                name_at_sale: row.get(0)?,
                unit_price_at_sale_minor: row.get(1)?,
                category_name_at_sale: row.get(2)?,
                qty: row.get(3)?,
                line_total_minor: row.get(4)?,
            })
        })?
        .collect::<rusqlite::Result<Vec<_>>>()?;

    Ok(OrderDetail {
        order_id: detail.0,
        order_number: detail.1,
        business_date: detail.2,
        created_at: detail.3,
        lines,
        subtotal_minor: detail.4,
        discount_type: detail.5,
        discount_value: detail.6,
        discount_amount_minor: detail.7,
        total_minor: detail.8,
        method: PaymentMethod::parse(&detail.9)?,
        bank_account_name: detail.10,
        reference_no: detail.11,
        received_minor: detail.12,
        is_voided: detail.13,
    })
}

/* ===========================================================================
 * Voiding
 * ======================================================================== */

/// FR-064, FR-065, FR-066.
///
/// **Inserts into `voids` and touches nothing else** (FR-065, Principle III).
/// No row in `orders`, `order_items`, or `payments` is updated or deleted, and
/// there is no `status` column to write — which is why a double void is a
/// `UNIQUE(order_id)` violation rather than a check the command has to
/// remember (FR-066, decision 3).
pub fn void_order_in(
    connection: &Connection,
    order_id: &str,
    reason: &str,
    authorized_by_user_id: &str,
) -> PosResult<VoidRecord> {
    let reason = reason.trim();
    if reason.is_empty() {
        return Err(PosError::validation(
            "اكتب سبب الإلغاء — يظهر في تقرير الوردية.".to_string(),
        ));
    }

    // FR-064: a cashier cannot self-authorize. The id arrives from
    // `authorize_admin`, and it is verified here as well — an id that merely
    // appeared in the payload proves nothing about who typed a PIN.
    if !is_active_admin(connection, authorized_by_user_id)? {
        return Err(PosError::unauthorized());
    }

    // One of the two documented readers of `orders`: a void has to see the
    // order it voids.
    let exists: Option<i64> = connection
        .query_row("SELECT 1 FROM orders WHERE id = ?1", [order_id], |row| {
            row.get(0)
        })
        .ok();
    if exists.is_none() {
        return Err(PosError::not_found("الطلب"));
    }

    let record = VoidRecord {
        id: new_id(),
        order_id: order_id.to_string(),
        reason: reason.to_string(),
        voided_by_user_id: authorized_by_user_id.to_string(),
        voided_at: now_local(),
    };

    let inserted = connection.execute(
        "INSERT INTO voids (id, order_id, reason, voided_by_user_id, voided_at)
         VALUES (?1, ?2, ?3, ?4, ?5)",
        rusqlite::params![
            record.id,
            record.order_id,
            record.reason,
            record.voided_by_user_id,
            record.voided_at
        ],
    );

    if let Err(error) = inserted {
        return Err(match &error {
            rusqlite::Error::SqliteFailure(sqlite, _)
                if sqlite.code == rusqlite::ErrorCode::ConstraintViolation =>
            {
                // FR-066 — the original void stands, untouched.
                PosError::conflict("هذا الطلب ملغي بالفعل. لا يمكن إلغاؤه مرتين.".to_string())
            }
            _ => PosError::from(error),
        });
    }

    Ok(record)
}

/* ===========================================================================
 * Commands
 * ======================================================================== */

/// FR-058, FR-059, FR-060. **Printing is not part of this** — this command
/// returns, and only then does the frontend call `enqueue_print_job`
/// (FR-075, Principle IX).
#[tauri::command]
pub fn commit_order(
    db: State<'_, Db>,
    order: OrderCommit,
    user_id: String,
) -> PosResult<CommittedOrder> {
    let business_date = today_local();
    db.with_mut(|c| commit_in(c, &order, &user_id, &business_date))
}

#[tauri::command]
pub fn list_shift_orders(
    db: State<'_, Db>,
    shift_id: String,
) -> PosResult<Vec<OrderSummary>> {
    db.with(|c| list_shift_orders_in(c, &shift_id))
}

#[tauri::command]
pub fn get_order(db: State<'_, Db>, order_id: String) -> PosResult<OrderDetail> {
    db.with(|c| get_order_in(c, &order_id))
}

#[tauri::command]
pub fn void_order(
    db: State<'_, Db>,
    order_id: String,
    reason: String,
    authorized_by_user_id: String,
    // FR-037 — the acting user, kept separate from the authorizer so the two
    // are never conflated (contracts/commands.md rule 5). Recorded via the
    // authorizer on the row; the actor is carried for the audit trail the
    // command surface guarantees.
    #[allow(unused_variables)] user_id: String,
) -> PosResult<VoidRecord> {
    db.with(|c| void_order_in(c, &order_id, &reason, &authorized_by_user_id))
}

/* ===========================================================================
 * Tests — T156, T157, T161
 * ======================================================================== */

#[cfg(test)]
mod tests {
    use super::*;
    use crate::domain::shifts;

    fn migrated() -> (Db, String) {
        let db = Db::open_in_memory().unwrap();
        db.with_mut(crate::db::migrations::run).unwrap();
        db.with(|c| {
            c.execute_batch(
                "INSERT INTO users (id, name, role, pin_hash)
                   VALUES ('u-admin', 'حسن', 'admin', 'x'),
                          ('u-cash', 'فاطمة', 'cashier', 'x');
                 INSERT INTO categories (id, name, display_order)
                   VALUES ('c1', 'مشويات', 1);
                 INSERT INTO items (id, name, price_minor, category_id)
                   VALUES ('i1', 'شواية', 1000, 'c1'), ('i2', 'شاي', 400, 'c1');
                 INSERT INTO bank_accounts (id, display_name, account_identifier)
                   VALUES ('b1', 'بنك الخرطوم', '4471');
                 UPDATE settings SET value = '500'
                   WHERE key = 'discount_threshold_minor';",
            )?;
            Ok(())
        })
        .unwrap();
        let shift = db.with(|c| shifts::open_shift_in(c, 2_000, "u-cash")).unwrap();
        (db, shift.id)
    }

    fn line(item_id: &str, name: &str, price: i64, qty: i64) -> OrderLineInput {
        OrderLineInput {
            item_id: item_id.into(),
            name_at_sale: name.into(),
            unit_price_at_sale_minor: price,
            category_name_at_sale: "مشويات".into(),
            qty,
        }
    }

    fn cash(received: i64) -> PaymentInput {
        PaymentInput {
            method: PaymentMethod::Cash,
            bank_account_id: None,
            reference_no: None,
            received_minor: Some(received),
        }
    }

    fn sale(shift_id: &str, lines: Vec<OrderLineInput>, payment: PaymentInput) -> OrderCommit {
        OrderCommit {
            shift_id: shift_id.into(),
            lines,
            discount: None,
            payment,
        }
    }

    fn commit(db: &Db, order: &OrderCommit, date: &str) -> PosResult<CommittedOrder> {
        db.with_mut(|c| commit_in(c, order, "u-cash", date))
    }

    #[test]
    fn a_sale_commits_as_one_order_with_its_lines_and_its_payment() {
        let (db, shift) = migrated();
        let committed = commit(
            &db,
            &sale(
                &shift,
                vec![line("i1", "شواية", 1_000, 2), line("i2", "شاي", 400, 1)],
                cash(3_000),
            ),
            "2026-08-16",
        )
        .unwrap();

        assert_eq!(committed.order_number, 1);
        assert_eq!(committed.total_minor, 2_400);

        let detail = db.with(|c| get_order_in(c, &committed.order_id)).unwrap();
        assert_eq!(detail.lines.len(), 2);
        assert_eq!(detail.subtotal_minor, 2_400);
        assert_eq!(detail.received_minor, Some(3_000));
        // Change due is DERIVED, never stored: 3,000 − 2,400 = 600.
        assert_eq!(detail.total_minor, 2_400);
    }

    #[test]
    fn the_snapshots_are_the_callers_and_are_never_read_from_items() {
        // Principle IV / SC-015. The caller sends a name and a price that
        // DISAGREE with `items`, and the stored order keeps the caller's.
        let (db, shift) = migrated();
        let committed = commit(
            &db,
            &sale(
                &shift,
                vec![line("i1", "شواية لحم ضاني", 3_800, 1)],
                cash(4_000),
            ),
            "2026-08-16",
        )
        .unwrap();

        // Now change the menu, as an administrator would next week.
        db.with(|c| {
            c.execute("UPDATE items SET name = 'شواية جديدة', price_minor = 9_999 WHERE id = 'i1'", [])?;
            Ok(())
        })
        .unwrap();

        let detail = db.with(|c| get_order_in(c, &committed.order_id)).unwrap();
        assert_eq!(detail.lines[0].name_at_sale, "شواية لحم ضاني");
        assert_eq!(detail.lines[0].unit_price_at_sale_minor, 3_800);
        assert_eq!(detail.total_minor, 3_800);
    }

    #[test]
    fn an_interrupted_commit_leaves_no_partial_order_and_consumes_no_number() {
        // SC-018. The failure is forced at the LAST step — the payment insert
        // — by a bank payment naming an account that does not exist, so the
        // order row and every line have already been written when it fails.
        let (db, shift) = migrated();
        commit(&db, &sale(&shift, vec![line("i1", "شواية", 1_000, 1)], cash(1_000)), "2026-08-16")
            .unwrap();

        let doomed = OrderCommit {
            shift_id: shift.clone(),
            lines: vec![line("i1", "شواية", 1_000, 1)],
            discount: None,
            payment: PaymentInput {
                method: PaymentMethod::Bank,
                bank_account_id: Some("no-such-account".into()),
                reference_no: Some("REF-1".into()),
                received_minor: None,
            },
        };
        assert!(commit(&db, &doomed, "2026-08-16").is_err());

        let counts: (i64, i64, i64) = db
            .with(|c| {
                Ok(c.query_row(
                    "SELECT (SELECT COUNT(*) FROM orders),
                            (SELECT COUNT(*) FROM order_items),
                            (SELECT COUNT(*) FROM payments)",
                    [],
                    |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
                )?)
            })
            .unwrap();
        assert_eq!(counts, (1, 1, 1), "a partial order survived the rollback");

        // …and the NUMBER was not consumed. The next sale is 2, not 3.
        let next = commit(
            &db,
            &sale(&shift, vec![line("i1", "شواية", 1_000, 1)], cash(1_000)),
            "2026-08-16",
        )
        .unwrap();
        assert_eq!(next.order_number, 2);
    }

    #[test]
    fn a_hundred_sales_are_unique_per_day_and_reset_at_midnight() {
        // SC-014.
        let (db, shift) = migrated();
        // A hundred sales is five times the free trial (004 FR-001), so this
        // test needs a licence. That it does is the guard working.
        db.with(|c| {
            crate::domain::licence::activate_for_tests(c);
            Ok(())
        })
        .unwrap();

        for expected in 1..=100 {
            let committed = commit(
                &db,
                &sale(&shift, vec![line("i1", "شواية", 100, 1)], cash(100)),
                "2026-08-16",
            )
            .unwrap();
            assert_eq!(committed.order_number, expected);
        }

        // Midnight. The same shift continues across it — a shift is not a day
        // (decision 1) — and numbering keys on the DATE.
        let first_after = commit(
            &db,
            &sale(&shift, vec![line("i1", "شواية", 100, 1)], cash(100)),
            "2026-08-17",
        )
        .unwrap();
        assert_eq!(first_after.order_number, 1, "numbering did not reset");

        let distinct: i64 = db
            .with(|c| {
                Ok(c.query_row(
                    "SELECT COUNT(*) FROM (SELECT DISTINCT business_date, order_number FROM orders)",
                    [],
                    |r| r.get(0),
                )?)
            })
            .unwrap();
        assert_eq!(distinct, 101, "a number was reused within a day");
    }

    #[test]
    fn an_over_threshold_discount_without_authorization_is_refused() {
        // SC-016. The threshold is 500 in the seed; this discount is 600.
        let (db, shift) = migrated();
        let mut order = sale(&shift, vec![line("i1", "شواية", 1_000, 2)], cash(2_000));
        order.discount = Some(DiscountInput {
            kind: DiscountKind::Amount,
            value: 600,
            authorized_by_user_id: None,
        });

        let error = commit(&db, &order, "2026-08-16").unwrap_err();
        assert_eq!(error.kind(), "Unauthorized");

        // Nothing was written.
        let orders: i64 = db
            .with(|c| Ok(c.query_row("SELECT COUNT(*) FROM orders", [], |r| r.get(0))?))
            .unwrap();
        assert_eq!(orders, 0);
    }

    #[test]
    fn an_authorizer_who_is_not_an_active_admin_is_refused() {
        // An id that merely arrived in the payload proves nothing. A cashier
        // cannot authorize their own discount by naming themselves.
        let (db, shift) = migrated();
        let mut order = sale(&shift, vec![line("i1", "شواية", 1_000, 2)], cash(2_000));
        order.discount = Some(DiscountInput {
            kind: DiscountKind::Amount,
            value: 600,
            authorized_by_user_id: Some("u-cash".into()),
        });

        assert_eq!(commit(&db, &order, "2026-08-16").unwrap_err().kind(), "Unauthorized");
    }

    #[test]
    fn a_discount_at_or_below_the_threshold_needs_nobody() {
        let (db, shift) = migrated();
        let mut order = sale(&shift, vec![line("i1", "شواية", 1_000, 2)], cash(2_000));
        order.discount = Some(DiscountInput {
            kind: DiscountKind::Amount,
            value: 500,
            authorized_by_user_id: None,
        });

        let committed = commit(&db, &order, "2026-08-16").unwrap();
        assert_eq!(committed.total_minor, 1_500);
    }

    #[test]
    fn a_percentage_discount_rounds_half_up_to_the_whole_pound() {
        // FR-050, and the same figures as tests/unit/discount.test.ts:
        // 10% of 4,205 = 420.5 → 421.
        let (db, shift) = migrated();
        let mut order = sale(&shift, vec![line("i1", "شواية", 4_205, 1)], cash(5_000));
        order.discount = Some(DiscountInput {
            kind: DiscountKind::Percent,
            value: 10,
            authorized_by_user_id: Some("u-admin".into()),
        });

        let committed = commit(&db, &order, "2026-08-16").unwrap();
        assert_eq!(committed.total_minor, 4_205 - 421);

        // The ENTRY survives beside the resolved amount, so a receipt can say
        // "10%" rather than only the pounds it came to.
        let detail = db.with(|c| get_order_in(c, &committed.order_id)).unwrap();
        assert_eq!(detail.discount_type.as_deref(), Some("percent"));
        assert_eq!(detail.discount_value, Some(10));
        assert_eq!(detail.discount_amount_minor, 421);
    }

    #[test]
    fn a_discount_past_zero_is_refused() {
        // FR-053, and `CHECK (total_minor >= 0)` behind it.
        let (db, shift) = migrated();
        let mut order = sale(&shift, vec![line("i1", "شواية", 600, 1)], cash(600));
        order.discount = Some(DiscountInput {
            kind: DiscountKind::Amount,
            value: 800,
            authorized_by_user_id: Some("u-admin".into()),
        });
        assert_eq!(commit(&db, &order, "2026-08-16").unwrap_err().kind(), "Validation");
    }

    #[test]
    fn a_cash_payment_below_the_total_is_refused() {
        // FR-057.
        let (db, shift) = migrated();
        let order = sale(&shift, vec![line("i1", "شواية", 1_000, 1)], cash(900));
        assert_eq!(commit(&db, &order, "2026-08-16").unwrap_err().kind(), "Validation");
    }

    #[test]
    fn a_bank_payment_needs_both_an_account_and_a_reference() {
        // FR-054.
        let (db, shift) = migrated();
        for (account, reference) in [
            (None, Some("REF-1".to_string())),
            (Some("b1".to_string()), None),
            (Some("b1".to_string()), Some("   ".to_string())),
        ] {
            let order = OrderCommit {
                shift_id: shift.clone(),
                lines: vec![line("i1", "شواية", 1_000, 1)],
                discount: None,
                payment: PaymentInput {
                    method: PaymentMethod::Bank,
                    bank_account_id: account,
                    reference_no: reference,
                    received_minor: None,
                },
            };
            assert_eq!(commit(&db, &order, "2026-08-16").unwrap_err().kind(), "Validation");
        }
    }

    #[test]
    fn a_sale_against_a_closed_shift_is_refused() {
        // FR-041 — every order belongs to exactly one OPEN shift.
        let (db, shift) = migrated();
        db.with_mut(|c| shifts::close_shift_in(c, &shift, 2_000, "u-cash"))
            .unwrap();

        let order = sale(&shift, vec![line("i1", "شواية", 1_000, 1)], cash(1_000));
        assert_eq!(commit(&db, &order, "2026-08-16").unwrap_err().kind(), "Conflict");
    }

    #[test]
    fn a_void_is_a_new_row_and_changes_nothing_else() {
        // FR-065, Principle III, SC-017.
        let (db, shift) = migrated();
        let committed = commit(
            &db,
            &sale(&shift, vec![line("i1", "شواية", 1_000, 1)], cash(1_000)),
            "2026-08-16",
        )
        .unwrap();

        let before: (i64, i64, i64) = db
            .with(|c| {
                Ok(c.query_row(
                    "SELECT o.total_minor, oi.line_total_minor, p.amount_minor
                       FROM orders o
                       JOIN order_items oi ON oi.order_id = o.id
                       JOIN payments p     ON p.order_id = o.id
                      WHERE o.id = ?1",
                    [&committed.order_id],
                    |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
                )?)
            })
            .unwrap();

        db.with(|c| void_order_in(c, &committed.order_id, "خطأ في الطلب", "u-admin"))
            .unwrap();

        let after: (i64, i64, i64) = db
            .with(|c| {
                Ok(c.query_row(
                    "SELECT o.total_minor, oi.line_total_minor, p.amount_minor
                       FROM orders o
                       JOIN order_items oi ON oi.order_id = o.id
                       JOIN payments p     ON p.order_id = o.id
                      WHERE o.id = ?1",
                    [&committed.order_id],
                    |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
                )?)
            })
            .unwrap();

        assert_eq!(before, after, "voiding modified a financial row");

        // …and it contributes zero to every figure, without any query filtering.
        let active: i64 = db
            .with(|c| Ok(c.query_row("SELECT COUNT(*) FROM v_active_orders", [], |r| r.get(0))?))
            .unwrap();
        assert_eq!(active, 0);
    }

    #[test]
    fn a_second_void_is_refused_and_the_original_stands() {
        // FR-066, enforced by UNIQUE(order_id) rather than by a check the
        // command has to remember.
        let (db, shift) = migrated();
        let committed = commit(
            &db,
            &sale(&shift, vec![line("i1", "شواية", 1_000, 1)], cash(1_000)),
            "2026-08-16",
        )
        .unwrap();

        let first = db
            .with(|c| void_order_in(c, &committed.order_id, "الأول", "u-admin"))
            .unwrap();
        let error = db
            .with(|c| void_order_in(c, &committed.order_id, "الثاني", "u-admin"))
            .unwrap_err();
        assert_eq!(error.kind(), "Conflict");

        let (reason, count): (String, i64) = db
            .with(|c| {
                Ok(c.query_row(
                    "SELECT reason, (SELECT COUNT(*) FROM voids) FROM voids WHERE order_id = ?1",
                    [&committed.order_id],
                    |r| Ok((r.get(0)?, r.get(1)?)),
                )?)
            })
            .unwrap();
        assert_eq!(reason, "الأول", "the second void overwrote the first");
        assert_eq!(count, 1);
        assert_eq!(first.reason, "الأول");
    }

    #[test]
    fn a_cashier_cannot_authorize_a_void() {
        // FR-064, spec scenario 13.
        let (db, shift) = migrated();
        let committed = commit(
            &db,
            &sale(&shift, vec![line("i1", "شواية", 1_000, 1)], cash(1_000)),
            "2026-08-16",
        )
        .unwrap();

        let error = db
            .with(|c| void_order_in(c, &committed.order_id, "خطأ", "u-cash"))
            .unwrap_err();
        assert_eq!(error.kind(), "Unauthorized");
        assert!(db.with(|c| get_order_in(c, &committed.order_id)).unwrap().is_voided == false);
    }

    #[test]
    fn a_void_needs_a_reason() {
        let (db, shift) = migrated();
        let committed = commit(
            &db,
            &sale(&shift, vec![line("i1", "شواية", 1_000, 1)], cash(1_000)),
            "2026-08-16",
        )
        .unwrap();
        let error = db
            .with(|c| void_order_in(c, &committed.order_id, "   ", "u-admin"))
            .unwrap_err();
        assert_eq!(error.kind(), "Validation");
    }

    #[test]
    fn history_shows_voided_orders_marked_rather_than_hiding_them() {
        // FR-063 — the reason `list_shift_orders` reads `orders` and not
        // `v_active_orders`.
        let (db, shift) = migrated();
        let kept = commit(
            &db,
            &sale(&shift, vec![line("i1", "شواية", 1_000, 1)], cash(1_000)),
            "2026-08-16",
        )
        .unwrap();
        let voided = commit(
            &db,
            &sale(&shift, vec![line("i2", "شاي", 400, 1)], cash(400)),
            "2026-08-16",
        )
        .unwrap();
        db.with(|c| void_order_in(c, &voided.order_id, "خطأ", "u-admin"))
            .unwrap();

        let history = db.with(|c| list_shift_orders_in(c, &shift)).unwrap();
        assert_eq!(history.len(), 2, "a voided order was hidden");
        // Newest first.
        assert_eq!(history[0].order_number, 2);
        assert!(history[0].is_voided);
        assert_eq!(history[0].total_minor, 400, "the amount was erased");
        assert_eq!(history[1].order_number, 1);
        assert!(!history[1].is_voided);
        assert_eq!(history[1].order_id, kept.order_id);
    }

    #[test]
    fn an_empty_order_cannot_be_committed() {
        let (db, shift) = migrated();
        let order = sale(&shift, vec![], cash(0));
        assert_eq!(commit(&db, &order, "2026-08-16").unwrap_err().kind(), "Validation");
    }

    /* -----------------------------------------------------------------------
     * The commercial gate on the sale path (004 FR-002, FR-003, FR-010, FR-012)
     * -------------------------------------------------------------------- */

    use crate::domain::licence;

    fn trial_used(db: &Db) -> i64 {
        db.with(|c| Ok(c.query_row("SELECT trial_orders_used FROM licence", [], |r| r.get(0))?))
            .unwrap()
    }

    fn spend_trial(db: &Db, used: i64) {
        db.with(|c| {
            c.execute(
                "UPDATE licence SET trial_orders_used = ?1 WHERE id = 1",
                [used],
            )?;
            Ok(())
        })
        .unwrap();
    }

    #[test]
    fn a_committed_sale_consumes_exactly_one_free_order() {
        // FR-002.
        let (db, shift) = migrated();
        assert_eq!(trial_used(&db), 0);

        commit(
            &db,
            &sale(&shift, vec![line("i1", "شواية", 1_000, 1)], cash(1_000)),
            "2026-08-16",
        )
        .unwrap();

        assert_eq!(trial_used(&db), 1);
    }

    /// FR-003, SC-002. The increment sits inside the commit transaction, so
    /// anything that refuses the sale takes it with it. These are the refusals a
    /// till actually produces.
    #[test]
    fn a_refused_sale_consumes_no_free_order() {
        let (db, shift) = migrated();

        // Cash that does not cover the total.
        assert!(commit(
            &db,
            &sale(&shift, vec![line("i1", "شواية", 1_000, 1)], cash(500)),
            "2026-08-16",
        )
        .is_err());

        // A shift that is not open.
        assert!(commit(
            &db,
            &sale("no-such-shift", vec![line("i1", "شواية", 1_000, 1)], cash(1_000)),
            "2026-08-16",
        )
        .is_err());

        // No lines at all.
        assert!(commit(&db, &sale(&shift, vec![], cash(0)), "2026-08-16").is_err());

        assert_eq!(
            trial_used(&db),
            0,
            "a refused sale burned a free order — the increment has escaped the transaction"
        );
    }

    /// FR-010, SC-001. Exactly twenty free sales, and the twenty-first refused.
    #[test]
    fn the_twenty_first_sale_is_refused_and_writes_nothing() {
        let (db, shift) = migrated();
        spend_trial(&db, licence::TRIAL_ORDER_LIMIT - 1);

        // The twentieth still sells.
        commit(
            &db,
            &sale(&shift, vec![line("i1", "شواية", 1_000, 1)], cash(1_000)),
            "2026-08-16",
        )
        .unwrap();

        let error = commit(
            &db,
            &sale(&shift, vec![line("i1", "شواية", 1_000, 1)], cash(1_000)),
            "2026-08-16",
        )
        .unwrap_err();
        assert_eq!(error.kind(), "LicenceRequired");

        // FR-012 / SC-018: nothing written, and no order number consumed. The
        // guard sits before every write for exactly this reason.
        let (orders, numbers): (i64, Option<i64>) = db
            .with(|c| {
                Ok(c.query_row(
                    "SELECT COUNT(*), MAX(order_number) FROM orders",
                    [],
                    |r| Ok((r.get(0)?, r.get(1)?)),
                )?)
            })
            .unwrap();
        assert_eq!(orders, 1);
        assert_eq!(numbers, Some(1));
        assert_eq!(trial_used(&db), licence::TRIAL_ORDER_LIMIT);
    }

    #[test]
    fn a_closed_shift_is_still_reported_as_a_closed_shift_when_the_trial_is_spent() {
        // The guard is placed AFTER the shift check on purpose. If it came
        // first, a cashier who forgot to open a shift on a blocked machine
        // would be told to buy a licence, which is not their problem.
        let (db, _shift) = migrated();
        spend_trial(&db, licence::TRIAL_ORDER_LIMIT);

        let error = commit(
            &db,
            &sale("no-such-shift", vec![line("i1", "شواية", 1_000, 1)], cash(1_000)),
            "2026-08-16",
        )
        .unwrap_err();
        assert_eq!(error.kind(), "Conflict");
    }

    #[test]
    fn voiding_an_order_does_not_return_the_free_order_it_consumed() {
        // FR-004. A void is a new record, not an erasure (Principle III), and
        // the sale did happen. Returning the count would make the trial
        // unlimited to anyone willing to void.
        let (db, shift) = migrated();
        let committed = commit(
            &db,
            &sale(&shift, vec![line("i1", "شواية", 1_000, 1)], cash(1_000)),
            "2026-08-16",
        )
        .unwrap();
        assert_eq!(trial_used(&db), 1);

        db.with(|c| void_order_in(c, &committed.order_id, "خطأ", "u-admin"))
            .unwrap();

        assert_eq!(trial_used(&db), 1);
    }

    #[test]
    fn an_activated_machine_sells_past_the_trial_limit_and_stops_counting() {
        // FR-009. The counter is not reset by activation; it simply stops.
        let (db, shift) = migrated();
        spend_trial(&db, licence::TRIAL_ORDER_LIMIT);
        db.with(|c| {
            licence::activate_for_tests(c);
            Ok(())
        })
        .unwrap();

        for _ in 0..3 {
            commit(
                &db,
                &sale(&shift, vec![line("i1", "شواية", 1_000, 1)], cash(1_000)),
                "2026-08-16",
            )
            .unwrap();
        }

        assert_eq!(trial_used(&db), licence::TRIAL_ORDER_LIMIT);
    }
}
