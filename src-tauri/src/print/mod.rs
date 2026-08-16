/*!
ESC/POS encoding and transport. **Transport only** (Constitution Principle IX).

**Filled in by User Story 6, tasks T184–T193.** The division of labour is
already settled and is restated here because it is the decision most likely to
be quietly reversed by someone reaching for an `escpos` crate:

**TypeScript makes the pixels.** FR-067 makes one renderer the source of both
preview and print, and FR-069 puts Arabic shaping in it — so the canvas lives
in the webview, which is where the text engine that shapes Arabic already is.
`src/lib/receipt/` renders the document at the configured dot width, applies
the one-bit threshold, and packs rows into the ESC/POS bit order: MSB first,
8 horizontal pixels per byte, `ceil(width / 8)` bytes per row, 1 = black.

**Rust prepends the header and transmits. Nothing more.**

```text
GS v 0  m  xL xH  yL yH  [data]
0x1D 0x76 0x30  0x00  xL xH  yL yH
```

`xL/xH` is bytes-per-row little-endian, `yL/yH` the row count. The length is
validated against `ceil(width_dots / 8) * height_dots` and a mismatch returns
`Validation` — a wrong length here prints garbage metres of paper.

That split keeps this layer **unit-testable against a byte fixture** and keeps
an image decoder out of it.

Two transports behind one trait, selected from settings *at send time* so a
change takes effect without a restart (FR-070):

- `transport/network.rs` — `TcpStream` to the configured address on port 9100,
  with short connect and write timeouts. A till must not hang on an unplugged
  printer (FR-076).
- `transport/usb.rs` — Windows spooler raw passthrough against the installed
  queue name, `#[cfg(target_os = "windows")]`, with an `UnsupportedTransport`
  stub elsewhere so `cargo test` still runs off the target platform.

Everything above the trait — rendering, thresholding, packing, the header, the
drawer kick — is identical for both.
*/

pub mod escpos;
pub mod transport;
