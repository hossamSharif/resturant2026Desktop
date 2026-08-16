/*!
The USB transport — Windows print-spooler raw passthrough (research.md §2,
FR-070).

**Raw passthrough is the only path that reaches a USB thermal printer without
writing a driver.** The printer is already installed as a Windows queue; the
spooler owns the USB endpoint and this module supplies bytes. It also reaches a
printer shared over Windows printer sharing, which costs nothing to allow and
may save a support call.

The whole of it is `#[cfg(target_os = "windows")]`. The other arm is an honest
`PrinterUnreachable` stub, so the rest of the crate — the encoder, the
transport selection, the print-job queue — still compiles and `cargo test`
still runs off the target platform. **A stub that pretended to succeed would be
worse than no stub at all**: it would make the one path that cannot be tested
without hardware look tested.

> **This path cannot be verified without hardware** (research.md §2, spec
> *Dependencies*). The byte encoding, the header, the drawer kick and the
> transport selection all have `cargo test` coverage against fixtures; "the
> physical printer produced correct output" is T204's manual check against the
> client's actual printer, in both connection modes.
*/

use crate::error::PosResult;

use super::PrinterTransport;

pub struct UsbPrinter {
    queue: String,
}

impl UsbPrinter {
    pub fn new(queue: &str) -> Self {
        Self {
            queue: queue.to_string(),
        }
    }
}

#[cfg(target_os = "windows")]
impl PrinterTransport for UsbPrinter {
    fn send(&self, bytes: &[u8]) -> PosResult<()> {
        windows_impl::send(&self.queue, bytes)
    }
}

#[cfg(not(target_os = "windows"))]
impl PrinterTransport for UsbPrinter {
    fn send(&self, _bytes: &[u8]) -> PosResult<()> {
        Err(crate::error::PosError::printer_unreachable(format!(
            "الطباعة عبر USB متاحة على Windows فقط (الطابعة: {})",
            self.queue
        )))
    }
}

#[cfg(target_os = "windows")]
mod windows_impl {
    use windows::core::{PCWSTR, PWSTR};
    use windows::Win32::Foundation::HANDLE;
    use windows::Win32::Graphics::Printing::{
        ClosePrinter, EndDocPrinter, EndPagePrinter, OpenPrinterW, StartDocPrinterW,
        StartPagePrinter, WritePrinter, DOC_INFO_1W,
    };

    use crate::error::{PosError, PosResult};

    /// A NUL-terminated UTF-16 buffer, kept alive for the duration of the call.
    ///
    /// The `PCWSTR`s below borrow from these `Vec`s. Building one inline and
    /// taking a pointer to it would dangle before the call returns, which is
    /// the classic way this API is got wrong.
    fn wide(value: &str) -> Vec<u16> {
        value.encode_utf16().chain(std::iter::once(0)).collect()
    }

    /// `OpenPrinterW` → `StartDocPrinterW` → `StartPagePrinter` → looped
    /// `WritePrinter` → `EndPagePrinter` → `EndDocPrinter` → `ClosePrinter`.
    ///
    /// **Every handle is released on the failure path.** A leaked printer
    /// handle holds the spool job open, and the symptom — a queue that stops
    /// accepting jobs some hours into a shift — looks nothing like its cause.
    /// The three `close_*` helpers below exist so no early return can skip one.
    pub fn send(queue: &str, bytes: &[u8]) -> PosResult<()> {
        let queue_name = wide(queue);
        let mut handle = HANDLE::default();

        unsafe {
            OpenPrinterW(PCWSTR(queue_name.as_ptr()), &mut handle, None).map_err(|e| {
                PosError::printer_unreachable(format!("تعذّر فتح الطابعة {queue}: {e}"))
            })?;
        }

        let mut doc_name = wide("POS Receipt");
        // `pDatatype` MUST be the wide string "RAW". Anything else hands the
        // bytes to a driver that will try to RENDER them, and ESC/POS is not a
        // page-description language — RAW is what makes the spooler a pipe.
        let mut datatype = wide("RAW");
        let info = DOC_INFO_1W {
            pDocName: PWSTR(doc_name.as_mut_ptr()),
            pOutputFile: PWSTR::null(),
            pDatatype: PWSTR(datatype.as_mut_ptr()),
        };

        /*
         * Level 1, and `pdocinfo` is a TYPED `*const DOC_INFO_1W`.
         *
         * research.md §2 records it as `*const u8`, which was true of the
         * windows-rs generation it was written against; 0.58 types it. Noted
         * rather than silently corrected, because the research note is what a
         * later reader will check this against.
         *
         * The return is a job id, and **0 means failure** — it is not a
         * `Result`, so a `?` here would compile and check nothing.
         */
        let job = unsafe { StartDocPrinterW(handle, 1, &info) };
        if job == 0 {
            close_printer(handle);
            return Err(PosError::printer_unreachable(format!(
                "تعذّر بدء مهمة الطباعة على {queue}"
            )));
        }

        if !unsafe { StartPagePrinter(handle) }.as_bool() {
            close_doc(handle);
            return Err(PosError::printer_unreachable(format!(
                "تعذّر بدء الصفحة على {queue}"
            )));
        }

        /*
         * `WritePrinter` MAY WRITE FEWER BYTES THAN REQUESTED.
         *
         * A short write on the first call is not an error — it is the spooler
         * taking what its buffer had room for. Loop until the slice is
         * drained. A receipt is a few kilobytes, so this normally completes in
         * one pass, and the one time it does not is the one time a
         * non-looping version silently truncates the customer's total.
         *
         * A write that reports success but moves zero bytes would spin
         * forever, so it is treated as a failure.
         */
        let mut remaining = bytes;
        while !remaining.is_empty() {
            let mut written: u32 = 0;
            let ok = unsafe {
                WritePrinter(
                    handle,
                    remaining.as_ptr() as *const core::ffi::c_void,
                    remaining.len() as u32,
                    &mut written,
                )
            };
            if !ok.as_bool() || written == 0 {
                close_page(handle);
                return Err(PosError::printer_unreachable(format!(
                    "توقّف الإرسال إلى {queue}"
                )));
            }
            remaining = &remaining[written as usize..];
        }

        close_page(handle);
        Ok(())
    }

    /// The unwind path, innermost first. Each step is best-effort: there is
    /// nothing useful to do about a failure to close, and reporting one would
    /// replace the real error with a less informative one.
    fn close_page(handle: HANDLE) {
        // `EndPagePrinter` and `EndDocPrinter` return BOOL rather than Result
        // in windows-rs 0.58; the value is deliberately dropped.
        let _ = unsafe { EndPagePrinter(handle) };
        close_doc(handle);
    }

    fn close_doc(handle: HANDLE) {
        let _ = unsafe { EndDocPrinter(handle) };
        close_printer(handle);
    }

    fn close_printer(handle: HANDLE) {
        unsafe {
            let _ = ClosePrinter(handle);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_missing_queue_is_printer_unreachable_and_names_it() {
        /*
         * On Windows this exercises the real `OpenPrinterW` failure path
         * against a queue name that cannot exist; elsewhere it exercises the
         * stub. Either way the contract is the same, which is what makes the
         * assertion worth running on both:
         *
         *   - the kind is `PrinterUnreachable`, never `Internal`, so the
         *     interface shows a retry banner rather than "something went
         *     wrong" (FR-076, FR-098);
         *   - the message names the queue, because the operator's next step is
         *     to check the printer name in settings;
         *   - the message says the sale is unaffected.
         */
        let error = UsbPrinter::new("no-such-queue-ﻻ")
            .send(b"hello")
            .unwrap_err();
        assert_eq!(error.kind(), "PrinterUnreachable");
        assert!(error.to_string().contains("no-such-queue"));
        assert!(error.to_string().contains("البيع مسجّل"));
    }
}
