/*!
The licence anchor: a signed copy of the entitlement fields, held outside the
database (004 FR-037, FR-038).

**Why this exists.** The trial counter lives in `pos.db`. Deleting that file
grants twenty more free orders, and uninstalling the application is a two-click
way to delete it. Without an anchor the whole feature is defeated by a
reinstall. With one, the effective state is whichever of the two sources is
further advanced, so removing either alone changes nothing.

**Why `HKCU` and not `HKLM`.** `HKLM` would survive a Windows user account
change, but writing to it needs elevation this application does not have and
should not ask for. The narrowing costs nothing real: `pos.db` lives under
`%APPDATA%`, which is already per-user, so a new Windows account was always
getting a fresh install.

**Why it is signed.** Without a signature the anchor is a registry value anyone
can edit to claim an activation. With one, an anchor that does not verify is
**disregarded** — see the next paragraph, which is the important one.

**Why a bad anchor is never an error.** A failed signature, an unreadable key,
a value from another machine: every one of them resolves to "there is no
anchor", and the database's own state governs. Nothing here ever returns an
error the operator has to resolve, and nothing here can stop the application
starting or a sale committing. A licensing mechanism that locks a paying shop
out of its till because a registry value got corrupted has cost the vendor more
than the piracy it prevented (research.md R4).

**Why the write is outside the transaction.** A registry write cannot join a
SQLite transaction. The order is: commit the sale, then sync best-effort. A
database briefly ahead of its anchor is the normal state between those two
steps, and the merge rule in `licence::state_in` resolves it on the next read.
*/

use crate::domain::licence::anchor_signature;

/// The entitlement fields, and only those.
///
/// Deliberately a **partial** copy — no activation history, no failed-attempt
/// count, no warning flag. Those are recoverable or unimportant. Entitlement is
/// neither, and every field duplicated here is a field that can disagree with
/// the database.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Anchor {
    pub install_id: String,
    pub term: i64,
    pub trial_orders_used: i64,
    pub expires_on: Option<String>,
}

/// `HKCU\Software\com.resturant2026.till`, matching `paths::APP_IDENTIFIER`.
#[cfg(all(target_os = "windows", not(test)))]
const SUBKEY: &str = "Software\\com.resturant2026.till";

/// One `REG_SZ` value rather than five.
///
/// Five values is five things to read, five that can be individually absent,
/// and five to keep a signature over. One string is read or it is not.
#[cfg(all(target_os = "windows", not(test)))]
const VALUE_NAME: &str = "st";

impl Anchor {
    /// `install_id|term|used|expires|sig`.
    ///
    /// `|` is safe as a separator: a UUID cannot contain one, and every other
    /// field is an integer or a `YYYY-MM-DD` date.
    fn encode(&self, secret: &str) -> String {
        format!(
            "{}|{}|{}|{}|{}",
            self.install_id,
            self.term,
            self.trial_orders_used,
            self.expires_on.as_deref().unwrap_or(""),
            anchor_signature(
                secret,
                &self.install_id,
                self.term,
                self.trial_orders_used,
                self.expires_on.as_deref(),
            )
        )
    }

    /// The inverse, returning `None` for anything that is not a well-formed,
    /// correctly signed anchor.
    ///
    /// Every failure is `None`. There is no error path, by design — see the
    /// module documentation.
    fn decode(secret: &str, raw: &str) -> Option<Self> {
        let parts: Vec<&str> = raw.split('|').collect();
        if parts.len() != 5 {
            return None;
        }
        let install_id = parts[0].to_string();
        let term: i64 = parts[1].parse().ok()?;
        let trial_orders_used: i64 = parts[2].parse().ok()?;
        let expires_on = if parts[3].is_empty() {
            None
        } else {
            Some(parts[3].to_string())
        };

        if install_id.is_empty() || term < 0 || trial_orders_used < 0 {
            return None;
        }

        let expected = anchor_signature(
            secret,
            &install_id,
            term,
            trial_orders_used,
            expires_on.as_deref(),
        );
        if !constant_time_eq(&expected, parts[4]) {
            return None;
        }

        Some(Self {
            install_id,
            term,
            trial_orders_used,
            expires_on,
        })
    }
}

fn constant_time_eq(a: &str, b: &str) -> bool {
    if a.len() != b.len() {
        return false;
    }
    a.bytes()
        .zip(b.bytes())
        .fold(0u8, |acc, (x, y)| acc | (x ^ y))
        == 0
}

/// The anchor for this install, if there is a valid one.
///
/// `install_id` is checked by the caller, not here: an anchor belonging to a
/// different install is well-formed and correctly signed, it simply is not
/// ours. That is the restored-backup-from-another-machine case, and
/// `licence::state_in` owns the decision.
pub fn read(secret: &str) -> Option<Anchor> {
    platform::read_raw().and_then(|raw| Anchor::decode(secret, &raw))
}

/// Write the anchor, best-effort.
///
/// **The return value is deliberately `()`.** There is no caller that should
/// behave differently on failure, and making it a `Result` invites a `?` on the
/// commit path — which would mean a registry permission problem could refuse a
/// sale. That is the one outcome this module must never produce.
pub fn write(secret: &str, anchor: &Anchor) {
    platform::write_raw(&anchor.encode(secret));
}

/// The machine identity a code is bound to (004 FR-025).
///
/// `HKLM\SOFTWARE\Microsoft\Cryptography\MachineGuid` is written by Windows at
/// installation and does **not** travel with a copied `%APPDATA%` directory,
/// which is precisely the property wanted: a shop that copies its data folder
/// to a second till gets a different request code there, and the first till's
/// activation does not verify.
///
/// An empty string when it cannot be read. `licence::machine_key` accepts that
/// and degrades to the install identity alone (FR-040) rather than refusing to
/// start — a licensing feature must not be able to stop a till from opening.
pub fn machine_guid() -> String {
    platform::machine_guid()
}

#[cfg(all(target_os = "windows", not(test)))]
mod platform {
    use windows::core::PCWSTR;
    use windows::Win32::Foundation::ERROR_SUCCESS;
    use windows::Win32::System::Registry::{
        RegCloseKey, RegCreateKeyExW, RegOpenKeyExW, RegQueryValueExW, RegSetValueExW, HKEY,
        HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE, KEY_READ, KEY_WRITE, REG_OPTION_NON_VOLATILE,
        REG_SZ,
    };

    use super::{SUBKEY, VALUE_NAME};

    /// A NUL-terminated UTF-16 buffer, kept alive for the duration of the call.
    ///
    /// The `PCWSTR`s below borrow from these `Vec`s. Building one inline and
    /// taking a pointer to it would dangle before the call returns — the same
    /// hazard the USB transport documents.
    fn wide(value: &str) -> Vec<u16> {
        value.encode_utf16().chain(std::iter::once(0)).collect()
    }

    /// Read one `REG_SZ` value. `None` on any failure whatsoever.
    fn read_string(root: HKEY, subkey: &str, name: &str) -> Option<String> {
        let subkey_w = wide(subkey);
        let name_w = wide(name);

        unsafe {
            let mut key = HKEY::default();
            if RegOpenKeyExW(
                root,
                PCWSTR(subkey_w.as_ptr()),
                0,
                KEY_READ,
                &mut key,
            ) != ERROR_SUCCESS
            {
                return None;
            }

            // Two passes: ask for the size, then read. The value is a few
            // dozen bytes, but guessing a buffer size against an API that
            // tells you is how buffers get overrun.
            let mut size: u32 = 0;
            let status = RegQueryValueExW(
                key,
                PCWSTR(name_w.as_ptr()),
                None,
                None,
                None,
                Some(&mut size),
            );
            if status != ERROR_SUCCESS || size == 0 {
                let _ = RegCloseKey(key);
                return None;
            }

            let mut buffer = vec![0u8; size as usize];
            let status = RegQueryValueExW(
                key,
                PCWSTR(name_w.as_ptr()),
                None,
                None,
                Some(buffer.as_mut_ptr()),
                Some(&mut size),
            );
            let _ = RegCloseKey(key);

            if status != ERROR_SUCCESS {
                return None;
            }

            // Sliced rather than truncated in place. The second call can report
            // fewer bytes than the first reserved, so only what was written is
            // decoded — and a slice says that more plainly than a mutation.
            let written = &buffer[..(size as usize).min(buffer.len())];
            let units: Vec<u16> = written
                .chunks_exact(2)
                .map(|pair| u16::from_le_bytes([pair[0], pair[1]]))
                .collect();
            let units = match units.iter().position(|&u| u == 0) {
                Some(end) => &units[..end],
                None => &units[..],
            };
            String::from_utf16(units).ok()
        }
    }

    pub fn read_raw() -> Option<String> {
        read_string(HKEY_CURRENT_USER, SUBKEY, VALUE_NAME)
    }

    /// Create the key if absent and write the value. Every failure is silent —
    /// see the note on `super::write`.
    pub fn write_raw(raw: &str) {
        let subkey_w = wide(SUBKEY);
        let name_w = wide(VALUE_NAME);
        let value_w = wide(raw);

        unsafe {
            let mut key = HKEY::default();
            if RegCreateKeyExW(
                HKEY_CURRENT_USER,
                PCWSTR(subkey_w.as_ptr()),
                0,
                PCWSTR::null(),
                REG_OPTION_NON_VOLATILE,
                KEY_WRITE,
                None,
                &mut key,
                None,
            ) != ERROR_SUCCESS
            {
                return;
            }

            let bytes: Vec<u8> = value_w.iter().flat_map(|u| u.to_le_bytes()).collect();
            let _ = RegSetValueExW(
                key,
                PCWSTR(name_w.as_ptr()),
                0,
                REG_SZ,
                Some(&bytes),
            );
            let _ = RegCloseKey(key);
        }
    }

    pub fn machine_guid() -> String {
        read_string(
            HKEY_LOCAL_MACHINE,
            "SOFTWARE\\Microsoft\\Cryptography",
            "MachineGuid",
        )
        .unwrap_or_default()
    }
}

/// Off Windows the anchor does not exist.
///
/// **Honest, not pretending.** `read_raw` returns `None`, so the database
/// governs alone, and `write_raw` does nothing. The encode, decode and merge
/// logic — which is where the requirements actually live — is
/// platform-independent and fully covered either way. A stub that pretended to
/// store something would make the one path that needs a real machine look
/// tested when it is not.
#[cfg(all(not(target_os = "windows"), not(test)))]
mod platform {
    pub fn read_raw() -> Option<String> {
        None
    }

    pub fn write_raw(_raw: &str) {}

    pub fn machine_guid() -> String {
        String::new()
    }
}

/// Under test the anchor is in memory, on every platform.
///
/// **Tests must not write to the developer's registry.** `cargo test` runs the
/// commit path hundreds of times; against the real `HKCU` that would leave test
/// install identities behind on the machine of whoever ran it, and would make
/// the suite's behaviour depend on what a previous run left there.
///
/// It is a real store rather than a no-op, so the merge rule in
/// `licence::resolve` — the reinstall-survival requirement, FR-037 — is
/// exercised for what it is. Thread-local so parallel tests cannot see each
/// other's anchors.
///
/// What this does **not** cover is the Win32 round-trip itself. That is
/// verified by step 3 and step 5 of the manual checks in quickstart.md, and
/// there is no way to cover it here without a real registry.
#[cfg(test)]
mod platform {
    use std::cell::RefCell;

    thread_local! {
        static STORE: RefCell<Option<String>> = const { RefCell::new(None) };
    }

    /// A fixed identity, so a request code derived in a test is reproducible.
    pub const TEST_MACHINE_GUID: &str = "test-machine-0000-0000-000000000000";

    pub fn read_raw() -> Option<String> {
        STORE.with(|store| store.borrow().clone())
    }

    pub fn write_raw(raw: &str) {
        STORE.with(|store| *store.borrow_mut() = Some(raw.to_string()));
    }

    pub fn machine_guid() -> String {
        TEST_MACHINE_GUID.to_string()
    }

    /// Return this thread to a machine that has never run the application.
    ///
    /// Every test touching licence state must call this first, or it inherits
    /// whatever the previous test on this thread left behind — which is exactly
    /// the reinstall-survival behaviour, and would look like a flaky failure
    /// rather than the feature working.
    pub fn clear() {
        STORE.with(|store| *store.borrow_mut() = None);
    }
}

/// Test-only: forget any anchor on this thread. See `platform::clear`.
#[cfg(test)]
pub fn clear_for_tests() {
    platform::clear();
}

#[cfg(test)]
mod tests {
    use super::*;

    const SECRET: &str = "test-key-do-not-use";

    fn sample() -> Anchor {
        Anchor {
            install_id: "0f8fad5b-d9cb-469f-a165-70867728950e".to_string(),
            term: 1,
            trial_orders_used: 20,
            expires_on: Some("2027-08-26".to_string()),
        }
    }

    #[test]
    fn an_anchor_round_trips() {
        let anchor = sample();
        let encoded = anchor.encode(SECRET);
        assert_eq!(Anchor::decode(SECRET, &encoded), Some(anchor));
    }

    #[test]
    fn a_trial_anchor_round_trips_with_no_expiry() {
        let anchor = Anchor {
            install_id: "0f8fad5b-d9cb-469f-a165-70867728950e".to_string(),
            term: 0,
            trial_orders_used: 7,
            expires_on: None,
        };
        let encoded = anchor.encode(SECRET);
        assert_eq!(Anchor::decode(SECRET, &encoded), Some(anchor));
    }

    /// FR-038, and the reason the anchor is signed at all: without this, the
    /// anchor is a registry value anyone can edit to claim a licence.
    #[test]
    fn an_edited_anchor_is_disregarded() {
        let encoded = sample().encode(SECRET);

        // Grant a longer term.
        let tampered = encoded.replace("|1|20|", "|9|20|");
        assert_ne!(tampered, encoded, "the test did not actually edit anything");
        assert_eq!(Anchor::decode(SECRET, &tampered), None);

        // Give the free orders back.
        let tampered = encoded.replace("|20|", "|0|");
        assert_eq!(Anchor::decode(SECRET, &tampered), None);

        // Extend the expiry.
        let tampered = encoded.replace("2027-08-26", "2099-01-01");
        assert_eq!(Anchor::decode(SECRET, &tampered), None);
    }

    #[test]
    fn an_anchor_signed_with_another_key_is_disregarded() {
        let encoded = sample().encode("some-other-vendors-key");
        assert_eq!(Anchor::decode(SECRET, &encoded), None);
    }

    #[test]
    fn malformed_anchors_are_disregarded_rather_than_erroring() {
        // Every one of these resolves to "there is no anchor". None of them is
        // an error the operator has to resolve, and none can stop a sale.
        for raw in [
            "",
            "not-an-anchor",
            "a|b|c|d|e",
            "id|1|20|2027-08-26",              // too few fields
            "id|1|20|2027-08-26|sig|extra",    // too many
            "id|-1|20||deadbeef",              // negative term
            "id|1|-5||deadbeef",               // negative count
            "|1|20||deadbeef",                 // no install id
        ] {
            assert_eq!(Anchor::decode(SECRET, raw), None, "accepted: {raw:?}");
        }
    }

    #[test]
    fn the_signature_covers_every_field() {
        // A signature over a subset would let the uncovered fields be edited
        // freely, which is the same as not signing at all.
        let base = sample();
        let signature = |a: &Anchor| a.encode(SECRET).rsplit('|').next().unwrap().to_string();
        let original = signature(&base);

        for changed in [
            Anchor { install_id: "other".into(), ..base.clone() },
            Anchor { term: 2, ..base.clone() },
            Anchor { trial_orders_used: 19, ..base.clone() },
            Anchor { expires_on: None, ..base.clone() },
        ] {
            assert_ne!(signature(&changed), original, "unsigned field: {changed:?}");
        }
    }

    #[test]
    fn the_anchor_store_round_trips_under_test() {
        // Under test the store is in memory (see `platform`), so the merge rule
        // in `licence::resolve` is exercised without touching the registry of
        // whoever ran the suite. The Win32 round-trip itself is quickstart.md's
        // manual step 3.
        super::clear_for_tests();
        assert_eq!(read(SECRET), None);

        write(SECRET, &sample());
        assert_eq!(read(SECRET), Some(sample()));

        super::clear_for_tests();
        assert_eq!(read(SECRET), None);
    }
}
