/*!
One trait, two implementations, selected from settings **at send time**
(FR-070, research.md §2).

At send time, not at startup: an operator who fixes a wrong printer address in
settings expects the next receipt to go to the right place, not the next
launch. There is no cached transport anywhere in this module for that reason.

Everything above this trait — rendering, thresholding, packing, the `GS v 0`
header, and the drawer kick — is identical for both. **Only the transport
differs**, which is the whole point of the split: the byte stream is proved
once against a fixture in `escpos.rs`, and neither implementation below can
change it.
*/

pub mod network;
pub mod usb;

use rusqlite::Connection;

use crate::domain::settings;
use crate::error::{PosError, PosResult};

/// How long a till is willing to wait for a printer, connecting or writing.
///
/// **Short, and that is the requirement rather than a tuning choice.** FR-076
/// and SC-021 say the till stays fully usable when the printer is unreachable,
/// and a socket blocking on a default timeout is the most common way a POS
/// freezes mid-service. Three seconds is long enough for a printer on the same
/// switch and short enough that an unplugged one is an inconvenience rather
/// than an outage.
pub const TIMEOUT: std::time::Duration = std::time::Duration::from_secs(3);

pub trait PrinterTransport {
    /// Send the encoded bytes. Failure is always `PrinterUnreachable`, and the
    /// sale is unaffected — it was committed by a different command that has
    /// already returned (FR-076).
    fn send(&self, bytes: &[u8]) -> PosResult<()>;
}

/// Which transport, and where.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Destination {
    /// `host:port`. Port 9100 is assumed when the setting omits one.
    Network(String),
    /// The installed Windows queue name.
    Usb(String),
}

/// Read the configured destination. Called on every send (FR-070).
pub fn destination(connection: &Connection) -> PosResult<Destination> {
    let address = settings::get(connection, settings::PRINTER_ADDRESS)?
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty())
        .ok_or_else(|| {
            PosError::printer_unreachable("لم يُضبط عنوان الطابعة في الإعدادات")
        })?;

    let kind = settings::get(connection, settings::PRINTER_CONNECTION)?
        .unwrap_or_else(|| "network".to_string());

    match kind.trim() {
        "usb" => Ok(Destination::Usb(address)),
        // Anything unrecognised reads as network, which is the seeded default
        // and the arm that fails cleanly on every platform.
        _ => Ok(Destination::Network(address)),
    }
}

/// Build the transport for a destination.
pub fn for_destination(destination: &Destination) -> Box<dyn PrinterTransport> {
    match destination {
        Destination::Network(address) => Box::new(network::NetworkPrinter::new(address)),
        Destination::Usb(queue) => Box::new(usb::UsbPrinter::new(queue)),
    }
}

/// Encode and send, reading the destination from settings at this moment.
pub fn send(connection: &Connection, bytes: &[u8]) -> PosResult<()> {
    for_destination(&destination(connection)?).send(bytes)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::Db;

    fn migrated() -> Db {
        let db = Db::open_in_memory().unwrap();
        db.with_mut(crate::db::migrations::run).unwrap();
        db
    }

    fn set(db: &Db, key: &str, value: &str) {
        db.with(|c| {
            c.execute(
                "UPDATE settings SET value = ?1 WHERE key = ?2",
                rusqlite::params![value, key],
            )?;
            Ok(())
        })
        .unwrap();
    }

    #[test]
    fn an_unset_address_is_printer_unreachable_not_internal() {
        // The seeded default. The message has to send the operator to the
        // settings screen rather than reading as "something went wrong".
        let db = migrated();
        let error = db.with(|c| destination(c)).unwrap_err();
        assert_eq!(error.kind(), "PrinterUnreachable");
        assert!(error.to_string().contains("الإعدادات"));
    }

    #[test]
    fn the_destination_is_read_from_settings_every_time() {
        // FR-070 — a change takes effect without a restart, which is only true
        // if nothing caches it.
        let db = migrated();
        set(&db, "printer_address", "192.168.1.50:9100");

        assert_eq!(
            db.with(|c| destination(c)).unwrap(),
            Destination::Network("192.168.1.50:9100".into())
        );

        set(&db, "printer_connection", "usb");
        set(&db, "printer_address", "POS-80");
        assert_eq!(
            db.with(|c| destination(c)).unwrap(),
            Destination::Usb("POS-80".into())
        );
    }

    #[test]
    fn an_unrecognised_connection_type_falls_back_to_network() {
        // The arm that fails cleanly on every platform, rather than the one
        // that is a stub off Windows.
        let db = migrated();
        set(&db, "printer_address", "192.168.1.50");
        set(&db, "printer_connection", "bluetooth");
        assert!(matches!(
            db.with(|c| destination(c)).unwrap(),
            Destination::Network(_)
        ));
    }

    #[test]
    fn a_whitespace_address_counts_as_unset() {
        let db = migrated();
        set(&db, "printer_address", "   ");
        assert_eq!(
            db.with(|c| destination(c)).unwrap_err().kind(),
            "PrinterUnreachable"
        );
    }
}
