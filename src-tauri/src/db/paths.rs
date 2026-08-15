/*!
Where the application's data lives (research.md §4, quickstart.md
*Where the data lives*).

One resolver, one rule: **`POS_DATA_DIR` wins over the platform path.**

That override is not a developer convenience bolted on afterwards — test
layer 2 depends on it. Each layer-2 spec launches the built application against
a throwaway directory, and without the override those specs would either
destroy the developer's own database or not be repeatable, and the migration
spec would have nowhere to plant its old-schema fixture.

Deliberately free of any `tauri::AppHandle`. `cargo test` constructs these
paths against a `tempfile::TempDir` with no application running, and a resolver
that needed a handle could not be reached from there.
*/

use std::path::{Path, PathBuf};

/// Matches `identifier` in `tauri.conf.json`. The platform data directory is
/// named for it, so the two must not drift.
const APP_IDENTIFIER: &str = "com.resturant2026.till";

/// The environment variable that overrides everything below it.
pub const DATA_DIR_ENV: &str = "POS_DATA_DIR";

/// The one SQLite file (Constitution Principle I — single terminal, single file).
const DATABASE_FILENAME: &str = "pos.db";

/// Item photographs and the logo, as WebP files. **Zero image bytes go in the
/// database** (Principle XII, SC-005) — the row holds a filename and this is
/// the directory that filename resolves against.
const IMAGES_DIRNAME: &str = "images";

/// Where `run_backup` writes when no `backup_path` setting is configured.
/// A backup beside the database is better than no backup; the settings screen
/// exists so the operator can point it at removable media.
const DEFAULT_BACKUPS_DIRNAME: &str = "backups";

/// The resolved data directory, and the paths that hang off it.
///
/// Resolved once at startup and held in managed state, rather than recomputed
/// per command — a command that resolved its own path could disagree with the
/// one that opened the connection.
#[derive(Debug, Clone)]
pub struct DataPaths {
    root: PathBuf,
}

impl DataPaths {
    /// Resolve from the environment.
    ///
    /// Order, and it matters:
    ///
    /// 1. `POS_DATA_DIR` if set and non-empty — layer 2 and any throwaway run.
    /// 2. `%APPDATA%\com.resturant2026.till` on Windows, the target platform.
    /// 3. `$XDG_DATA_HOME` or `$HOME/.local/share`, so the suite runs on a
    ///    developer machine that is not the till.
    ///
    /// An empty `POS_DATA_DIR` is treated as unset. A variable exported as `""`
    /// by a shell script would otherwise resolve the whole application to the
    /// filesystem root, which is the kind of failure that only shows up on
    /// someone else's machine.
    pub fn resolve() -> Result<Self, std::io::Error> {
        if let Some(override_path) = std::env::var_os(DATA_DIR_ENV) {
            let path = PathBuf::from(override_path);
            if !path.as_os_str().is_empty() {
                return Ok(Self::at(path));
            }
        }
        Ok(Self::at(platform_data_dir()?.join(APP_IDENTIFIER)))
    }

    /// Root at an explicit directory. The constructor `cargo test` uses.
    pub fn at(root: impl Into<PathBuf>) -> Self {
        Self { root: root.into() }
    }

    /// The data directory itself. Shown on the settings screen, because step 2
    /// of the restore procedure (quickstart.md, FR-012) asks the operator to
    /// find it — and a procedure that begins "locate a directory we never told
    /// you about" is not a procedure.
    pub fn root(&self) -> &Path {
        &self.root
    }

    pub fn database(&self) -> PathBuf {
        self.root.join(DATABASE_FILENAME)
    }

    pub fn images(&self) -> PathBuf {
        self.root.join(IMAGES_DIRNAME)
    }

    /// The configured `backup_path` setting, or the default beside the
    /// database. Passed in rather than read here, because settings live behind
    /// the connection this module is upstream of.
    pub fn backups(&self, configured: Option<&str>) -> PathBuf {
        match configured.map(str::trim).filter(|s| !s.is_empty()) {
            Some(path) => PathBuf::from(path),
            None => self.root.join(DEFAULT_BACKUPS_DIRNAME),
        }
    }

    /// Create the data and image directories if they are absent.
    ///
    /// **Not the backup directory.** An unwritable or absent backup
    /// destination is a warning, never a failure (FR-013), and creating it
    /// eagerly here would turn a removable drive that happens to be unplugged
    /// into a directory silently made on the internal disk — which looks like
    /// a working backup and is not one.
    pub fn ensure(&self) -> Result<(), std::io::Error> {
        std::fs::create_dir_all(&self.root)?;
        std::fs::create_dir_all(self.images())?;
        Ok(())
    }
}

fn platform_data_dir() -> Result<PathBuf, std::io::Error> {
    #[cfg(target_os = "windows")]
    {
        if let Some(appdata) = std::env::var_os("APPDATA") {
            if !appdata.is_empty() {
                return Ok(PathBuf::from(appdata));
            }
        }
    }

    #[cfg(not(target_os = "windows"))]
    {
        if let Some(xdg) = std::env::var_os("XDG_DATA_HOME") {
            if !xdg.is_empty() {
                return Ok(PathBuf::from(xdg));
            }
        }
        if let Some(home) = std::env::var_os("HOME") {
            if !home.is_empty() {
                return Ok(PathBuf::from(home).join(".local").join("share"));
            }
        }
    }

    Err(std::io::Error::new(
        std::io::ErrorKind::NotFound,
        format!(
            "no platform data directory could be resolved; \
             set {DATA_DIR_ENV} to choose one explicitly"
        ),
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_database_and_images_sit_under_the_root() {
        let paths = DataPaths::at("/tmp/pos-scratch");
        assert!(paths.database().ends_with("pos.db"));
        assert!(paths.images().ends_with("images"));
        assert!(paths.database().starts_with(paths.root()));
        assert!(paths.images().starts_with(paths.root()));
    }

    #[test]
    fn a_configured_backup_path_is_used_verbatim() {
        // The operator points this at removable media. Rooting it under the
        // data directory would put the backup on the same disk as the thing it
        // is a backup of.
        let paths = DataPaths::at("/tmp/pos-scratch");
        assert_eq!(
            paths.backups(Some("E:\\pos-backups")),
            PathBuf::from("E:\\pos-backups")
        );
    }

    #[test]
    fn an_absent_or_blank_backup_path_falls_back_beside_the_database() {
        let paths = DataPaths::at("/tmp/pos-scratch");
        let expected = paths.root().join("backups");
        assert_eq!(paths.backups(None), expected);
        assert_eq!(paths.backups(Some("")), expected);
        assert_eq!(paths.backups(Some("   ")), expected);
    }

    #[test]
    fn ensure_creates_the_data_and_image_directories_but_not_backups() {
        let temp = tempfile::tempdir().unwrap();
        let paths = DataPaths::at(temp.path().join("nested").join("deeper"));

        paths.ensure().unwrap();

        assert!(paths.root().is_dir());
        assert!(paths.images().is_dir());
        // FR-013: an unplugged backup drive must not be silently replaced by a
        // directory on the internal disk that looks like it is working.
        assert!(!paths.backups(None).exists());
    }
}
