/*!
Item photographs and the logo (FR-020, FR-021, SC-005, Constitution XII).

**Zero image bytes reach the database.** `store_image` resizes, encodes WebP,
writes a file to the data directory, and returns **the filename only**;
`items.image_filename` and the `logo_filename` setting hold that and nothing
else. A blob column would put megabytes of photographs in the file the backup
copies page by page, and would make the restore procedure's "the images are not
in the backup" caveat (quickstart.md step 6) impossible to state honestly.

The logo goes through the same path and the same rules as an item, per the
spec's assumption — one resize, one encoder, one directory.
*/

use std::path::Path;

use serde::Deserialize;
use tauri::State;

use crate::db::Db;
use crate::domain::new_id;
use crate::error::{PosError, PosResult};

/// Principle XII. Both dimensions, after which the aspect ratio is preserved.
const MAX_EDGE: u32 = 400;

/// A ceiling on the *encoded input*, checked before anything is decoded.
///
/// A decoder is the largest piece of untrusted-input handling in this
/// application, and a 400×400 output says nothing about the cost of getting
/// there — a 30,000 × 30,000 PNG decodes to ~3.6 GB of pixels before a single
/// resize happens. Refusing early is cheaper than surviving it.
const MAX_INPUT_BYTES: usize = 12 * 1024 * 1024;

/// The same idea in pixels, since a small file can still declare huge
/// dimensions. Checked against the header before the pixels are read.
const MAX_INPUT_PIXELS: u64 = 50_000_000;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
pub enum ImagePurpose {
    Item,
    Logo,
}

impl ImagePurpose {
    fn prefix(self) -> &'static str {
        match self {
            Self::Item => "item",
            Self::Logo => "logo",
        }
    }
}

/// Resize to at most 400×400, encode WebP, write, and return the filename.
///
/// Rejects oversized and unsupported input rather than storing it raw (the
/// spec's edge case). "Rejects" is the operative word: there is no path here
/// that writes the caller's bytes to disk unchanged, so a `.exe` renamed to
/// `.png` fails to decode and never lands.
pub fn store(
    directory: &Path,
    bytes: &[u8],
    purpose: ImagePurpose,
) -> PosResult<String> {
    if bytes.is_empty() {
        return Err(PosError::validation("لم يتم اختيار صورة.".to_string()));
    }
    if bytes.len() > MAX_INPUT_BYTES {
        return Err(PosError::validation(
            "الصورة كبيرة جدًا. اختر صورة أصغر من 12 ميجابايت.".to_string(),
        ));
    }

    // Decode from memory with the format sniffed from content, never from a
    // filename — the caller does not send one, deliberately.
    let reader = image::ImageReader::new(std::io::Cursor::new(bytes))
        .with_guessed_format()
        .map_err(|_| PosError::validation("تعذّرت قراءة الصورة.".to_string()))?;

    if let Ok(Some((width, height))) = reader.into_dimensions().map(Some) {
        if u64::from(width) * u64::from(height) > MAX_INPUT_PIXELS {
            return Err(PosError::validation(
                "أبعاد الصورة كبيرة جدًا. اختر صورة أصغر.".to_string(),
            ));
        }
    }

    let decoded = image::ImageReader::new(std::io::Cursor::new(bytes))
        .with_guessed_format()
        .map_err(|_| PosError::validation("تعذّرت قراءة الصورة.".to_string()))?
        .decode()
        .map_err(|_| {
            PosError::validation(
                "صيغة الصورة غير مدعومة. استخدم JPG أو PNG أو WebP.".to_string(),
            )
        })?;

    /*
     * Shrink only, and the guard is explicit rather than implied.
     *
     * `thumbnail` preserves the aspect ratio but fits to the bounds given — it
     * will happily scale a 200×150 photograph UP to 400×300, which is a bigger
     * file that looks worse than the original. The `cargo test` caught this
     * against a comment claiming the opposite.
     */
    let resized = if decoded.width() > MAX_EDGE || decoded.height() > MAX_EDGE {
        decoded.thumbnail(MAX_EDGE, MAX_EDGE)
    } else {
        decoded
    };

    std::fs::create_dir_all(directory)
        .map_err(|e| PosError::internal(format!("تهيئة مجلد الصور ({e})")))?;

    let filename = format!("{}-{}.webp", purpose.prefix(), new_id());
    let path = directory.join(&filename);

    /*
     * Written via the encoder to a temp buffer and then to disk in one go,
     * rather than streamed: a partially written file under a name the database
     * already references would render as a broken image on the till, and the
     * card's designed no-image state (FR-021) would never be reached because
     * the filename is present.
     */
    let mut encoded = std::io::Cursor::new(Vec::new());
    resized
        .write_to(&mut encoded, image::ImageFormat::WebP)
        .map_err(|_| PosError::internal("ترميز الصورة".to_string()))?;

    std::fs::write(&path, encoded.into_inner())
        .map_err(|e| PosError::internal(format!("حفظ الصورة ({e})")))?;

    Ok(filename)
}

#[tauri::command]
pub fn store_image(
    db: State<'_, Db>,
    bytes: Vec<u8>,
    purpose: ImagePurpose,
    user_id: String,
) -> PosResult<String> {
    crate::domain::require_admin(&db, &user_id)?;
    let directory = db.paths().images();
    store(&directory, &bytes, purpose)
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A real PNG, encoded here rather than checked in as a fixture, so the
    /// test has no binary dependency.
    fn png(width: u32, height: u32) -> Vec<u8> {
        let buffer = image::RgbImage::from_fn(width, height, |x, y| {
            image::Rgb([(x % 256) as u8, (y % 256) as u8, 128])
        });
        let mut out = std::io::Cursor::new(Vec::new());
        image::DynamicImage::ImageRgb8(buffer)
            .write_to(&mut out, image::ImageFormat::Png)
            .unwrap();
        out.into_inner()
    }

    #[test]
    fn an_oversized_image_is_resized_rather_than_stored_raw() {
        // SC-005 / Principle XII: at most 400x400 reaches disk.
        let temp = tempfile::tempdir().unwrap();
        let filename = store(temp.path(), &png(1200, 900), ImagePurpose::Item).unwrap();

        let written = image::open(temp.path().join(&filename)).unwrap();
        assert!(written.width() <= MAX_EDGE, "width {}", written.width());
        assert!(written.height() <= MAX_EDGE, "height {}", written.height());
        // Aspect ratio preserved: 1200x900 is 4:3, so the long edge is capped.
        assert_eq!(written.width(), MAX_EDGE);
    }

    #[test]
    fn a_small_image_is_not_blown_up() {
        let temp = tempfile::tempdir().unwrap();
        let filename = store(temp.path(), &png(200, 150), ImagePurpose::Item).unwrap();
        let written = image::open(temp.path().join(&filename)).unwrap();
        assert_eq!((written.width(), written.height()), (200, 150));
    }

    #[test]
    fn the_stored_file_is_webp_and_the_return_is_a_filename_only() {
        // Principle XII: the row holds a filename, never a path and never bytes.
        let temp = tempfile::tempdir().unwrap();
        let filename = store(temp.path(), &png(500, 500), ImagePurpose::Item).unwrap();

        assert!(filename.ends_with(".webp"), "{filename}");
        assert!(!filename.contains('/'), "a path was returned: {filename}");
        assert!(!filename.contains('\\'), "a path was returned: {filename}");
        assert!(temp.path().join(&filename).is_file());

        // The bytes on disk really are WebP, not a renamed PNG.
        let header = std::fs::read(temp.path().join(&filename)).unwrap();
        assert_eq!(&header[0..4], b"RIFF");
        assert_eq!(&header[8..12], b"WEBP");
    }

    #[test]
    fn the_logo_goes_through_the_same_path_with_a_distinguishable_name() {
        let temp = tempfile::tempdir().unwrap();
        let item = store(temp.path(), &png(500, 500), ImagePurpose::Item).unwrap();
        let logo = store(temp.path(), &png(500, 500), ImagePurpose::Logo).unwrap();

        assert!(item.starts_with("item-"));
        assert!(logo.starts_with("logo-"));
        assert!(logo.ends_with(".webp"));
    }

    #[test]
    fn unsupported_input_is_refused_rather_than_stored() {
        // The spec's edge case. A .exe renamed .png must not land on disk.
        let temp = tempfile::tempdir().unwrap();
        let err = store(temp.path(), b"MZ\x90\x00 not an image at all", ImagePurpose::Item)
            .unwrap_err();

        assert_eq!(err.kind(), "Validation");
        assert_eq!(
            std::fs::read_dir(temp.path()).map(|d| d.count()).unwrap_or(0),
            0,
            "something was written for input that could not be decoded"
        );
    }

    #[test]
    fn empty_input_is_refused() {
        let temp = tempfile::tempdir().unwrap();
        let err = store(temp.path(), &[], ImagePurpose::Item).unwrap_err();
        assert_eq!(err.kind(), "Validation");
    }

    #[test]
    fn an_input_over_the_byte_ceiling_is_refused_before_decoding() {
        // The decoder is the largest piece of untrusted-input handling here.
        // A 400x400 output says nothing about the cost of reaching it.
        let temp = tempfile::tempdir().unwrap();
        let huge = vec![0u8; MAX_INPUT_BYTES + 1];
        let err = store(temp.path(), &huge, ImagePurpose::Item).unwrap_err();
        assert_eq!(err.kind(), "Validation");
    }

    #[test]
    fn two_stores_do_not_collide() {
        let temp = tempfile::tempdir().unwrap();
        let a = store(temp.path(), &png(100, 100), ImagePurpose::Item).unwrap();
        let b = store(temp.path(), &png(100, 100), ImagePurpose::Item).unwrap();
        assert_ne!(a, b);
        assert!(temp.path().join(a).is_file());
        assert!(temp.path().join(b).is_file());
    }
}
