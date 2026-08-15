/*!
Bank accounts — the destinations a transfer can land in (FR-023, FR-024).

The one property that shapes this module: **a deactivated account stops being
selectable at payment time but never stops resolving.** A payment made last
month names an account by foreign key, and the shift report that covers last
month has to print its display name. That is exactly why the account is a row
and `payments.bank_account_id` is an FK rather than a copied string — and it is
the one place in the schema where Principle IV's snapshot rule deliberately
does *not* apply, because an account's identity is stable in a way a menu
price is not.
*/

use rusqlite::{Connection, Row};
use serde::{Deserialize, Serialize};
use tauri::State;

use crate::db::Db;
use crate::domain::new_id;
use crate::error::{PosError, PosResult};

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BankAccount {
    pub id: String,
    pub display_name: String,
    pub account_identifier: String,
    pub is_active: bool,
}

impl BankAccount {
    pub const COLUMNS: &'static str = "id, display_name, account_identifier, is_active";

    pub fn from_row(row: &Row<'_>) -> rusqlite::Result<Self> {
        Ok(Self {
            id: row.get(0)?,
            display_name: row.get(1)?,
            account_identifier: row.get(2)?,
            is_active: row.get::<_, i64>(3)? != 0,
        })
    }
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BankAccountInput {
    pub id: Option<String>,
    pub display_name: String,
    pub account_identifier: String,
}

fn fetch(connection: &Connection, id: &str) -> PosResult<BankAccount> {
    let sql = format!(
        "SELECT {} FROM bank_accounts WHERE id = ?1",
        BankAccount::COLUMNS
    );
    connection
        .query_row(&sql, [id], BankAccount::from_row)
        .map_err(|_| PosError::not_found("الحساب البنكي"))
}

/// FR-023, FR-024.
///
/// `include_inactive: false` is what the payment screen calls — only an active
/// account is selectable. The administrative screen passes `true`, because
/// FR-025 means deactivated rows exist forever and that screen is where they
/// are managed.
pub fn list_in(
    connection: &Connection,
    include_inactive: bool,
) -> PosResult<Vec<BankAccount>> {
    let sql = format!(
        "SELECT {} FROM bank_accounts {} ORDER BY display_name",
        BankAccount::COLUMNS,
        if include_inactive { "" } else { "WHERE is_active = 1" },
    );
    let mut statement = connection.prepare(&sql)?;
    let rows = statement.query_map([], BankAccount::from_row)?;
    Ok(rows.collect::<rusqlite::Result<Vec<_>>>()?)
}

/// FR-023. Upsert: `None` id inserts, `Some(id)` updates.
pub fn save_in(
    connection: &Connection,
    input: &BankAccountInput,
) -> PosResult<BankAccount> {
    let display_name = input.display_name.trim();
    if display_name.is_empty() {
        return Err(PosError::validation("اكتب اسم الحساب.".to_string()));
    }
    let identifier = input.account_identifier.trim();
    if identifier.is_empty() {
        return Err(PosError::validation("اكتب رقم الحساب.".to_string()));
    }

    let id = match &input.id {
        Some(id) => {
            let changed = connection.execute(
                "UPDATE bank_accounts SET display_name = ?1, account_identifier = ?2
                 WHERE id = ?3",
                rusqlite::params![display_name, identifier, id],
            )?;
            if changed == 0 {
                return Err(PosError::not_found("الحساب البنكي"));
            }
            id.clone()
        }
        None => {
            let id = new_id();
            connection.execute(
                "INSERT INTO bank_accounts (id, display_name, account_identifier)
                 VALUES (?1, ?2, ?3)",
                rusqlite::params![id, display_name, identifier],
            )?;
            id
        }
    };

    fetch(connection, &id)
}

/// FR-024, FR-025 — deactivation, never deletion.
///
/// There is deliberately no guard against deactivating the last account. Unlike
/// FR-036's last administrator — which would lock everyone out of the system —
/// a restaurant with no active bank account is a restaurant that takes cash,
/// which is a legitimate way to trade.
pub fn set_active_in(
    connection: &Connection,
    id: &str,
    active: bool,
) -> PosResult<BankAccount> {
    let changed = connection.execute(
        "UPDATE bank_accounts SET is_active = ?1 WHERE id = ?2",
        rusqlite::params![i64::from(active), id],
    )?;
    if changed == 0 {
        return Err(PosError::not_found("الحساب البنكي"));
    }
    fetch(connection, id)
}

/* ===========================================================================
 * Commands
 * ======================================================================== */

#[tauri::command]
pub fn list_bank_accounts(
    db: State<'_, Db>,
    include_inactive: bool,
) -> PosResult<Vec<BankAccount>> {
    db.with(|c| list_in(c, include_inactive))
}

#[tauri::command]
pub fn save_bank_account(
    db: State<'_, Db>,
    account: BankAccountInput,
    user_id: String,
) -> PosResult<BankAccount> {
    crate::domain::require_admin(&db, &user_id)?;
    db.with(|c| save_in(c, &account))
}

#[tauri::command]
pub fn set_bank_account_active(
    db: State<'_, Db>,
    id: String,
    active: bool,
    user_id: String,
) -> PosResult<BankAccount> {
    crate::domain::require_admin(&db, &user_id)?;
    db.with(|c| set_active_in(c, &id, active))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn migrated() -> Db {
        let db = Db::open_in_memory().unwrap();
        db.with_mut(crate::db::migrations::run).unwrap();
        db
    }

    fn seed(db: &Db) -> String {
        db.with(|c| {
            save_in(
                c,
                &BankAccountInput {
                    id: None,
                    display_name: "بنك الخرطوم".into(),
                    account_identifier: "4471".into(),
                },
            )
        })
        .unwrap()
        .id
    }

    #[test]
    fn an_account_round_trips() {
        let db = migrated();
        let id = seed(&db);
        let accounts = db.with(|c| list_in(c, false)).unwrap();
        assert_eq!(accounts.len(), 1);
        assert_eq!(accounts[0].id, id);
        assert!(accounts[0].is_active);
    }

    #[test]
    fn a_deactivated_account_leaves_the_payment_list_but_still_resolves() {
        // FR-024 — the property the whole module is shaped around. A payment
        // made last month names this account, and the report covering last
        // month has to print its name.
        let db = migrated();
        let id = seed(&db);

        db.with(|c| set_active_in(c, &id, false)).unwrap();

        assert!(db.with(|c| list_in(c, false)).unwrap().is_empty());
        let all = db.with(|c| list_in(c, true)).unwrap();
        assert_eq!(all.len(), 1);
        assert!(!all[0].is_active);
        assert_eq!(all[0].display_name, "بنك الخرطوم");
    }

    #[test]
    fn a_historical_payment_still_joins_to_a_deactivated_account() {
        // The claim above, proved through the FK rather than through the list.
        let db = migrated();
        let id = seed(&db);
        db.with(|c| {
            c.execute_batch(
                "INSERT INTO users (id, name, role, pin_hash)
                   VALUES ('u1','مدير','admin','x');
                 INSERT INTO shifts (id, opening_float_minor, opened_by_user_id, opened_at)
                   VALUES ('s1', 0, 'u1', '2026-08-15T08:00:00');
                 INSERT INTO orders
                   (id, order_number, business_date, shift_id, subtotal_minor,
                    total_minor, user_id, created_at)
                   VALUES ('o1', 1, '2026-08-15', 's1', 500, 500, 'u1',
                           '2026-08-15T09:00:00');",
            )?;
            c.execute(
                "INSERT INTO payments
                   (id, order_id, method, amount_minor, bank_account_id,
                    reference_no, created_at)
                 VALUES ('p1','o1','bank',500,?1,'REF-9','2026-08-15T09:00:00')",
                [&id],
            )?;
            Ok(())
        })
        .unwrap();

        db.with(|c| set_active_in(c, &id, false)).unwrap();

        let name: String = db
            .with(|c| {
                Ok(c.query_row(
                    "SELECT b.display_name FROM payments p
                     JOIN bank_accounts b ON b.id = p.bank_account_id
                     WHERE p.id = 'p1'",
                    [],
                    |r| r.get(0),
                )?)
            })
            .unwrap();
        assert_eq!(name, "بنك الخرطوم");
    }

    #[test]
    fn a_blank_name_or_identifier_is_refused() {
        let db = migrated();
        for (name, identifier) in [("  ", "4471"), ("بنك", "  ")] {
            let err = db
                .with(|c| {
                    save_in(
                        c,
                        &BankAccountInput {
                            id: None,
                            display_name: name.into(),
                            account_identifier: identifier.into(),
                        },
                    )
                })
                .unwrap_err();
            assert_eq!(err.kind(), "Validation");
        }
    }

    #[test]
    fn there_is_no_delete_path_only_deactivation() {
        // FR-025 / SC-006. Asserted as an absence at the module surface, which
        // is where the contract makes the claim.
        let db = migrated();
        let id = seed(&db);
        db.with(|c| set_active_in(c, &id, false)).unwrap();

        let rows: i64 = db
            .with(|c| Ok(c.query_row("SELECT COUNT(*) FROM bank_accounts", [], |r| r.get(0))?))
            .unwrap();
        assert_eq!(rows, 1, "deactivation removed a row");
    }
}
