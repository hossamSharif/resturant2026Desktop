// Prevents an additional console window on Windows in release.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

/*
 * The binary is a shim and stays one.
 *
 * Everything real lives in the library (`lib.rs`), for one reason that matters:
 * `cargo test` cannot reach a binary crate's internals, and this feature's
 * native layer carries the claims that only `cargo test` can pin — Argon2id and
 * the persisted lockout (SC-007, SC-008), migration ordering and idempotency
 * (SC-002), the backup round-trip (SC-003), ESC/POS bytes, and the commit
 * rollback that proves SC-018.
 *
 * A `main.rs` that grew those inline would put them out of reach of the suite
 * that is supposed to hold them.
 */
fn main() {
    resturant2026_lib::run();
}
