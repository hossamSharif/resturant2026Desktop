/*!
ESC/POS encoding — the header, the length check, and the drawer kick.

**This module makes no pixels.** TypeScript renders the document, applies the
one-bit threshold, and packs the rows (FR-067, FR-069, Principle IX); Rust
prepends `GS v 0` and transmits. That split is what keeps this layer
unit-testable against a byte fixture and keeps an image decoder out of the
native side — and it is the decision most likely to be quietly reversed by
someone reaching for an `escpos` crate.

Everything here is pure: bytes in, bytes out, no I/O and no settings. The
transport is `print::transport`.
*/

use crate::error::{PosError, PosResult};

/// `GS v 0 m` — print raster bit image, mode 0 (normal, no scaling).
const GS_V_0: [u8; 4] = [0x1D, 0x76, 0x30, 0x00];

/// `ESC p m t1 t2` — pulse the drawer kick connector (FR-074).
///
/// `m = 0` is pin 2, which is the connector every till drawer in this class
/// uses. `t1 = 0x19` and `t2 = 0xFA` are the on and off pulse widths in 2 ms
/// units — 50 ms on, 500 ms off. Those are the values in `contracts/commands.md`
/// and they are the conventional ones: too short and a stiff solenoid does not
/// throw, too long and it stays energised and gets hot.
const ESC_P: [u8; 5] = [0x1B, 0x70, 0x00, 0x19, 0xFA];

/// Bytes per raster row, for a document `width_dots` wide.
///
/// Eight horizontal pixels per byte, rounded UP — a row that is not a multiple
/// of eight is padded, which is why this is the only place the arithmetic
/// lives. `ceil(width / 8)` written as integer arithmetic.
pub const fn bytes_per_row(width_dots: u32) -> u32 {
    width_dots.div_ceil(8)
}

/// The raster as TypeScript packed it (contracts/commands.md).
///
/// Bit order: MSB first, 8 horizontal pixels per byte, 1 = black.
#[derive(Debug, Clone, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PrintRaster {
    pub bytes: Vec<u8>,
    pub width_dots: u32,
    pub height_dots: u32,
}

/// Wrap a raster in its `GS v 0` header, optionally followed by a drawer kick.
///
/// ```text
/// GS v 0  m  xL xH  yL yH  [data]
/// 0x1D 0x76 0x30  0x00  xL xH  yL yH
/// ```
///
/// `xL/xH` is **bytes per row**, little-endian — not pixels, which is the
/// single easiest thing to get wrong here and would produce a document eight
/// times too wide. `yL/yH` is the row count.
///
/// **The length is validated** (FR-068). A mismatch between
/// `bytes.len()` and `bytes_per_row(width) * height` means the printer will
/// read the following bytes as raster data and keep going — which prints
/// garbage until the roll runs out. `Validation` is cheap; a roll of paper is
/// not.
pub fn encode(raster: &PrintRaster, kick_drawer: bool) -> PosResult<Vec<u8>> {
    if raster.width_dots == 0 || raster.height_dots == 0 {
        return Err(PosError::validation(
            "لا يوجد محتوى للطباعة.".to_string(),
        ));
    }

    let row_bytes = bytes_per_row(raster.width_dots);
    let expected = row_bytes as usize * raster.height_dots as usize;
    if raster.bytes.len() != expected {
        return Err(PosError::validation(format!(
            "بيانات الطباعة غير مكتملة ({} بايت بدل {expected}). أعد المحاولة.",
            raster.bytes.len()
        )));
    }

    // The printer's own limit on each little-endian pair.
    if row_bytes > u16::from(u16::MAX) as u32 || raster.height_dots > u32::from(u16::MAX) {
        return Err(PosError::validation(
            "المستند أكبر من قدرة الطابعة.".to_string(),
        ));
    }

    let mut out = Vec::with_capacity(GS_V_0.len() + 4 + raster.bytes.len() + ESC_P.len());
    out.extend_from_slice(&GS_V_0);
    out.extend_from_slice(&(row_bytes as u16).to_le_bytes());
    out.extend_from_slice(&(raster.height_dots as u16).to_le_bytes());
    out.extend_from_slice(&raster.bytes);

    /*
     * The kick goes AFTER the raster, not before (FR-074).
     *
     * Before, the drawer opens while the receipt is still feeding and the
     * cashier reaches into a drawer with the customer's receipt not yet in
     * their hand. After, the paper is out and the drawer opens as they take
     * it — which is the sequence the physical act actually has.
     */
    if kick_drawer {
        out.extend_from_slice(&ESC_P);
    }

    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A 16×2 raster: two full bytes per row, two rows. Small enough to write
    /// the expected bytes out by hand, which is the point of a fixture.
    fn fixture() -> PrintRaster {
        PrintRaster {
            //  row 0: 1010_1010 0101_0101
            //  row 1: 1111_0000 0000_1111
            bytes: vec![0xAA, 0x55, 0xF0, 0x0F],
            width_dots: 16,
            height_dots: 2,
        }
    }

    #[test]
    fn the_header_is_gs_v_0_with_bytes_per_row_little_endian() {
        let out = encode(&fixture(), false).unwrap();
        assert_eq!(
            out,
            vec![
                0x1D, 0x76, 0x30, 0x00, // GS v 0, mode 0
                0x02, 0x00, // xL xH — TWO BYTES per row, not sixteen dots
                0x02, 0x00, // yL yH — two rows
                0xAA, 0x55, 0xF0, 0x0F, // the raster, untouched
            ]
        );
    }

    #[test]
    fn the_width_field_is_bytes_not_pixels() {
        // The single easiest thing to get wrong: a document eight times too
        // wide prints as noise and looks like a rendering fault.
        let raster = PrintRaster {
            bytes: vec![0; 72 * 3],
            width_dots: 576, // 80 mm
            height_dots: 3,
        };
        let out = encode(&raster, false).unwrap();
        assert_eq!(&out[4..6], &[72, 0], "576 dots is 72 bytes per row");
        assert_ne!(&out[4..6], &[64, 2], "the width was sent in dots");
    }

    #[test]
    fn a_width_that_is_not_a_multiple_of_eight_rounds_up() {
        // 384 is 48 exactly; 385 needs a 49th byte with seven padding bits.
        assert_eq!(bytes_per_row(384), 48);
        assert_eq!(bytes_per_row(385), 49);
        assert_eq!(bytes_per_row(1), 1);
    }

    #[test]
    fn the_drawer_kick_follows_the_raster() {
        // FR-074. After, so the paper is out as the drawer opens.
        let out = encode(&fixture(), true).unwrap();
        assert_eq!(&out[out.len() - 5..], &[0x1B, 0x70, 0x00, 0x19, 0xFA]);
        // …and the raster is still the last thing before it.
        assert_eq!(&out[out.len() - 9..out.len() - 5], &[0xAA, 0x55, 0xF0, 0x0F]);
    }

    #[test]
    fn no_kick_means_no_trailing_bytes() {
        let with = encode(&fixture(), true).unwrap();
        let without = encode(&fixture(), false).unwrap();
        assert_eq!(with.len(), without.len() + 5);
        assert_eq!(&with[..without.len()], &without[..]);
    }

    #[test]
    fn a_length_mismatch_is_refused_rather_than_sent() {
        // FR-068. A wrong length prints garbage metres of paper, so it is
        // checked rather than trusted.
        for bytes in [vec![0xAA, 0x55, 0xF0], vec![0xAA, 0x55, 0xF0, 0x0F, 0x00]] {
            let raster = PrintRaster {
                bytes,
                width_dots: 16,
                height_dots: 2,
            };
            let error = encode(&raster, false).unwrap_err();
            assert_eq!(error.kind(), "Validation");
            // FR-098 — the message says what is wrong AND what to do.
            assert!(error.to_string().contains("أعد المحاولة"));
        }
    }

    #[test]
    fn an_empty_document_is_refused() {
        let raster = PrintRaster {
            bytes: vec![],
            width_dots: 0,
            height_dots: 0,
        };
        assert_eq!(encode(&raster, false).unwrap_err().kind(), "Validation");
    }

    #[test]
    fn a_tall_receipt_encodes_without_clipping() {
        // FR-080 — a long order simply produces a taller canvas, and thermal
        // paper is continuous. 2,000 rows at 80 mm is roughly 25 cm of receipt.
        let raster = PrintRaster {
            bytes: vec![0; 72 * 2_000],
            width_dots: 576,
            height_dots: 2_000,
        };
        let out = encode(&raster, false).unwrap();
        assert_eq!(&out[6..8], &2_000_u16.to_le_bytes());
        assert_eq!(out.len(), 8 + 72 * 2_000);
    }
}
