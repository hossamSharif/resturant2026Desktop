/*!
The application: builder, managed state, command registration.

Everything the binary does is here, so that `cargo test` can reach it — see
`main.rs` for why that split exists.

The one piece of policy in this file: **the database connection is opened once,
at setup, and managed by Tauri.** A command that opened its own connection
would defeat two decisions that depend on there being exactly one — the
`one_open_shift` partial unique index and the in-transaction order-number
assignment (data-model.md decisions 2 and 4) — because both reason about a
single writer.
*/

pub mod auth;
pub mod db;
pub mod domain;
pub mod error;
pub mod print;

use std::time::Duration;

use tauri::Manager;

use db::{paths::DataPaths, Db};

/// How often the nightly timer wakes to ask *is there a backup for today?*
///
/// Fifteen minutes, and the coarseness is deliberate. The trigger is a **check,
/// not a schedule** (research.md §3): it does not need to fire *at* the
/// configured time, it needs to notice that the configured time has passed on a
/// day with no backup yet. A tighter interval would wake more often to answer
/// the same question.
const BACKUP_TICK: Duration = Duration::from_secs(15 * 60);

/// Build and run the application.
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let paths = DataPaths::resolve()?;
            let db = Db::open(paths)?;

            /*
             * Migrations are NOT run here.
             *
             * contracts/commands.md fixes the startup sequence, and step 1 is
             * the frontend calling `run_migrations`. That is deliberate: the
             * interface has to be able to show what happened — which versions
             * applied, or which one failed — and a migration that ran before
             * any window existed can only report into a log nobody at the
             * restaurant will read.
             *
             * The same reasoning puts `run_backup` at step 2 rather than here.
             */
            app.manage(db);

            spawn_backup_timer(app.handle().clone());
            Ok(())
        })
        /*
         * The command surface. Every entry corresponds to a row in
         * contracts/commands.md, and that document is the WHOLE surface: if a
         * capability is not registered here, the frontend cannot reach it.
         *
         * There is no `execute` and no `query`. No command takes an SQL
         * string (Principle I). Adding one is a violation, not a shortcut.
         *
         * Populated story by story.
         */
        .invoke_handler(tauri::generate_handler![
            // --- Story 1: persistence, settings, backup ---------------------
            domain::system::run_migrations,
            domain::system::get_first_run_state,
            domain::system::complete_first_run,
            domain::system::run_backup,
            domain::system::list_backups,
            domain::system::get_data_directory,
            domain::settings::get_settings,
            domain::settings::set_setting,
            // Read-only menu. Filed under Story 2 in the contract, implemented
            // here because FR-014 needs the till to render stored records.
            domain::menu::list_categories,
            domain::menu::list_items,
            // --- Story 2: menu and money destinations -----------------------
            domain::menu::save_category,
            domain::menu::reorder_categories,
            domain::menu::set_category_active,
            domain::menu::save_item,
            domain::menu::set_item_active,
            domain::menu::set_item_available,
            domain::images::store_image,
            domain::banking::list_bank_accounts,
            domain::banking::save_bank_account,
            domain::banking::set_bank_account_active,
            // --- Story 3: people and access ---------------------------------
            domain::users::list_active_users,
            domain::users::list_users,
            domain::users::save_user,
            domain::users::reset_pin,
            domain::users::set_user_active,
            domain::users::sign_in,
            domain::users::authorize_admin,
            // --- Story 4: shifts and the cash drawer ------------------------
            domain::shifts::get_open_shift,
            domain::shifts::open_shift,
            domain::shifts::record_payout,
            domain::shifts::close_shift,
            // --- Story 5: selling -------------------------------------------
            // 004 — the commercial gate. `get_licence_state` is a read;
            // `activate_licence` is the one mutation that changes what the shop
            // is entitled to, and re-verifies its authorizer in Rust.
            domain::licence::get_licence_state,
            domain::licence::activate_licence,
            domain::licence::mark_licence_warned,
            domain::orders::commit_order,
            domain::orders::list_shift_orders,
            domain::orders::get_order,
            domain::orders::void_order,
            // --- Story 6: printing ------------------------------------------
            domain::printing::enqueue_print_job,
            domain::printing::send_print_job,
            domain::printing::list_print_jobs,
            domain::printing::discard_print_job,
            domain::printing::test_printer,
            // --- Story 7: reports -------------------------------------------
            // All four are read-only (FR-089), and all four enforce their own
            // scope (FR-090a) — the interface's absent picker is not a control.
            domain::reports::shift_report,
            domain::reports::daily_sales_report,
            domain::reports::product_report,
            domain::reports::list_shifts,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

/*
 * FR-009a's three trigger points, wired.
 *
 *   1. LAUNCH        — the frontend, at step 2 of the startup sequence.
 *   2. NIGHTLY TIMER — here.
 *   3. SHIFT CLOSE   — `close_shift` (T131, Story 4).
 *
 * Whichever fires first on a given day takes the backup; the others ask *is
 * there one for today?*, find one, and return `Skipped`. That is what makes
 * SC-002a — "every day the application was used ends with exactly one backup" —
 * true on a machine that is routinely powered off overnight, which a
 * cron-style scheduler could not do: a scheduler answers "run at 23:30", and
 * the days it gets wrong are exactly the days FR-009a exists to cover.
 */
fn spawn_backup_timer(app: tauri::AppHandle) {
    std::thread::spawn(move || loop {
        std::thread::sleep(BACKUP_TICK);

        let Some(db) = app.try_state::<Db>() else {
            continue;
        };

        if !nightly_time_has_passed(&db) {
            continue;
        }

        /*
         * The outcome is deliberately dropped. FR-013 makes an unwritable
         * destination non-fatal, and this is a background thread with no screen
         * to report to — the interface surfaces the warning from the launch
         * call and from `list_backups` on the settings screen. Panicking or
         * logging loudly here would be noise on a machine nobody is watching.
         */
        let _ = domain::system::take_backup(&db, false);
    });
}

/// Has the configured nightly time passed today?
///
/// A malformed or absent setting reads as "yes", which is the safe direction:
/// the check that follows is itself idempotent, so the worst case is a backup
/// taken earlier in the day than configured. The unsafe direction would be a
/// day with no backup at all.
fn nightly_time_has_passed(db: &Db) -> bool {
    use chrono::{Local, NaiveTime, Timelike};

    let configured = db
        .with(|c| domain::settings::get(c, domain::settings::BACKUP_NIGHTLY_TIME))
        .ok()
        .flatten();

    let Some(target) = configured
        .as_deref()
        .and_then(|value| NaiveTime::parse_from_str(value.trim(), "%H:%M").ok())
    else {
        return true;
    };

    let now = Local::now().time();
    now.num_seconds_from_midnight() >= target.num_seconds_from_midnight()
}
