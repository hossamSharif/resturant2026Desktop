/*!
The module root every command group hangs from.

One module per group, and **every transaction opens and closes inside one
command** in one of them (contracts/commands.md rule 2, Constitution Principle
I). The frontend never holds a transaction across an `invoke`, because a
reloaded webview cannot strand what it cannot hold — that is the whole reason
for the v1.1.0 amendment.

There is no `execute` command and no `query` command. **No command takes an SQL
string.** Adding one is a Principle I violation, not a shortcut.

This file itself carries only what every group needs: the two clock helpers and
the id generator. Anything larger belongs in a group module.
*/

pub mod banking;
pub mod images;
pub mod licence;
pub mod menu;
pub mod orders;
pub mod printing;
pub mod reports;
pub mod settings;
pub mod shifts;
pub mod system;
pub mod users;

use chrono::Local;

use crate::db::Db;
use crate::domain::users::UserRole;
use crate::error::{PosError, PosResult};

/// T101 — the role guard, in one place (FR-035, SC-009).
///
/// **Role enforcement is server-side, and this is where it lives.** The
/// interface also hides administrative destinations (T117), but hiding is the
/// courtesy and this is the control: FR-035 says a restricted section must not
/// be reachable "by any alternative route", and **the IPC surface is an
/// alternative route**. A cashier who reaches `save_item` — by a bug, by a
/// stale screen, or by driving the webview directly — gets `Unauthorized`.
///
/// Written once and applied across every administrative command rather than
/// re-implemented per command, because six copies of one rule is five chances
/// for it to drift.
///
/// An unknown or inactive `user_id` is `Unauthorized`, not `NotFound`: telling
/// a caller which of the two it is tells an attacker at an unattended till
/// which half to keep guessing.
pub fn require_admin(db: &Db, user_id: &str) -> PosResult<()> {
    let role: Option<(String, i64)> = db.with(|connection| {
        Ok(connection
            .query_row(
                "SELECT role, is_active FROM users WHERE id = ?1",
                [user_id],
                |row| Ok((row.get::<_, String>(0)?, row.get::<_, i64>(1)?)),
            )
            .ok())
    })?;

    match role {
        Some((role, active)) if active != 0 && UserRole::parse(&role)? == UserRole::Admin => {
            Ok(())
        }
        _ => Err(PosError::unauthorized()),
    }
}

/// A local ISO-8601 timestamp, `YYYY-MM-DDTHH:MM:SS`.
///
/// **Local, not UTC** (data-model.md decision 5). FR-084's hourly breakdown
/// groups by local hour; the application runs on one machine, in one zone,
/// with no DST. Storing UTC would buy nothing and would introduce a conversion
/// at every report boundary — a conversion that can be forgotten in exactly
/// one query and produce figures that are subtly wrong.
///
/// Seconds precision, no fractional part and no offset suffix: the string is
/// compared and sorted as text, and a varying-length suffix breaks that.
pub fn now_local() -> String {
    Local::now().format("%Y-%m-%dT%H:%M:%S").to_string()
}

/// Today's local calendar date, `YYYY-MM-DD`.
///
/// This is `orders.business_date`, which is stored **explicitly** rather than
/// derived from `created_at` (decision 1). A shift is not a day and a day is
/// not a shift: order numbering and report grouping key on the date, shift
/// totals and reconciliation key on the shift, and one shift can span two
/// dates across midnight.
pub fn today_local() -> String {
    Local::now().format("%Y-%m-%d").to_string()
}

/// A fresh row id.
///
/// Every primary key in data-model.md is TEXT, not an integer. Nothing in this
/// schema wants a monotonic key — and `orders.order_number`, the one number a
/// human reads, is deliberately *not* one of these: it is assigned inside the
/// commit transaction so a rollback cannot consume it (decision 2).
pub fn new_id() -> String {
    uuid::Uuid::new_v4().to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_timestamp_is_local_iso_8601_to_the_second() {
        let stamp = now_local();
        assert_eq!(stamp.len(), 19, "unexpected timestamp shape: {stamp}");
        assert_eq!(&stamp[4..5], "-");
        assert_eq!(&stamp[10..11], "T");
        assert_eq!(&stamp[13..14], ":");
        // No offset suffix and no fractional seconds — the string is sorted
        // and compared as text, and a varying-length suffix breaks that.
        assert!(!stamp.contains('+'));
        assert!(!stamp.contains('.'));
        assert!(!stamp.ends_with('Z'));
    }

    #[test]
    fn a_business_date_is_the_first_ten_characters_of_a_timestamp() {
        // They must agree, or an order committed at 23:59:59 could be filed
        // under a date its own timestamp contradicts.
        assert_eq!(today_local(), now_local()[..10]);
    }

    #[test]
    fn ids_are_unique() {
        let a = new_id();
        let b = new_id();
        assert_ne!(a, b);
        assert_eq!(a.len(), 36);
    }
}
