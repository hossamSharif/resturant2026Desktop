/*!
The network transport — `TcpStream` to the configured address on port 9100
(research.md §2, FR-070).

Port 9100 is the near-universal raw-print convention on network thermal
printers, and it needs no protocol above TCP: the socket *is* the print job.

**This is the only socket in the application** (FR-100, SC-030), and it is on
the local network. Every other capability works with the machine disconnected
from everything.
*/

use std::io::Write;
use std::net::{TcpStream, ToSocketAddrs};

use crate::error::{PosError, PosResult};

use super::{PrinterTransport, TIMEOUT};

/// The conventional raw-print port, used when the setting omits one.
const DEFAULT_PORT: u16 = 9100;

pub struct NetworkPrinter {
    address: String,
}

impl NetworkPrinter {
    pub fn new(address: &str) -> Self {
        Self {
            address: address.to_string(),
        }
    }

    /// `host` or `host:port` → a socket address, defaulting the port.
    ///
    /// An operator typing an IP into a settings field will not type `:9100`,
    /// and requiring it would turn a working printer into a support call.
    fn resolve(&self) -> PosResult<std::net::SocketAddr> {
        let with_port = if self.address.contains(':') {
            self.address.clone()
        } else {
            format!("{}:{DEFAULT_PORT}", self.address)
        };

        with_port
            .to_socket_addrs()
            .map_err(|e| PosError::printer_unreachable(format!("عنوان غير صالح: {e}")))?
            .next()
            .ok_or_else(|| PosError::printer_unreachable("تعذّر تحليل عنوان الطابعة"))
    }
}

impl PrinterTransport for NetworkPrinter {
    fn send(&self, bytes: &[u8]) -> PosResult<()> {
        let address = self.resolve()?;

        /*
         * `connect_timeout`, not `connect`.
         *
         * A plain `connect` to an unplugged printer blocks on the OS default,
         * which on Windows is tens of seconds — and a till frozen for tens of
         * seconds mid-service is exactly what FR-076 and SC-021 exist to
         * prevent. The write timeout is set for the same reason: a printer
         * that accepts the connection and then stops reading is a slower
         * version of the same failure.
         */
        let mut stream = TcpStream::connect_timeout(&address, TIMEOUT)
            .map_err(|e| PosError::printer_unreachable(format!("الشبكة: {e}")))?;

        stream
            .set_write_timeout(Some(TIMEOUT))
            .map_err(|e| PosError::printer_unreachable(format!("الشبكة: {e}")))?;

        stream
            .write_all(bytes)
            .map_err(|e| PosError::printer_unreachable(format!("الإرسال: {e}")))?;

        // Flush before dropping: the stream is closed on drop, and an unflushed
        // buffer at that point is a receipt that never printed with no error
        // to show for it.
        stream
            .flush()
            .map_err(|e| PosError::printer_unreachable(format!("الإرسال: {e}")))?;

        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_bare_host_gets_the_default_port() {
        let printer = NetworkPrinter::new("127.0.0.1");
        assert_eq!(printer.resolve().unwrap().port(), DEFAULT_PORT);
    }

    #[test]
    fn an_explicit_port_is_kept() {
        let printer = NetworkPrinter::new("127.0.0.1:9999");
        assert_eq!(printer.resolve().unwrap().port(), 9999);
    }

    #[test]
    fn a_nonsense_address_is_printer_unreachable_not_a_panic() {
        let printer = NetworkPrinter::new("not a host at all");
        let error = printer.resolve().unwrap_err();
        assert_eq!(error.kind(), "PrinterUnreachable");
    }

    #[test]
    fn an_unreachable_printer_fails_within_the_timeout() {
        /*
         * The property SC-021 actually depends on: the failure is bounded.
         *
         * 203.0.113.0/24 is TEST-NET-3 (RFC 5737) — reserved for documentation
         * and guaranteed not to be routed, so this cannot accidentally reach a
         * real machine on a developer's network or in CI.
         */
        let printer = NetworkPrinter::new("203.0.113.1:9100");
        let started = std::time::Instant::now();
        let error = printer.send(b"hello").unwrap_err();
        assert_eq!(error.kind(), "PrinterUnreachable");
        // Generous against the 3s timeout, because a loaded CI box is slow —
        // the assertion is "bounded", not "exactly three seconds".
        assert!(
            started.elapsed() < TIMEOUT * 3,
            "the till would have blocked for {:?}",
            started.elapsed()
        );
    }

    #[test]
    fn the_failure_message_says_the_sale_is_unaffected() {
        // FR-076 / FR-098. A cashier seeing a printer error mid-service needs
        // to know the money is recorded before anything else.
        let error = NetworkPrinter::new("203.0.113.1:9100")
            .send(b"hello")
            .unwrap_err();
        assert!(error.to_string().contains("البيع مسجّل"));
    }
}
