use std::path::PathBuf;

/// The development key. It is public, it is in the repository, and it is
/// deliberately obvious.
///
/// A debug build with no `LICENCE_SECRET` configured falls back to this so that
/// `cargo test` and `pnpm dev` work on a clean checkout. A **release** build
/// with no key configured fails below rather than reaching this constant:
/// shipping it would mean one publicly derivable activation code unlocks every
/// install in the field.
const DEV_SECRET: &str = "dev-only-licence-key-not-for-release-0000000000000000000000000000";

fn main() {
    println!("cargo:rerun-if-env-changed=LICENCE_SECRET");

    let repo_env = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .map(|root| root.join(".env"));
    if let Some(path) = &repo_env {
        println!("cargo:rerun-if-changed={}", path.display());
    }

    let release = std::env::var("PROFILE").as_deref() == Ok("release");
    let secret = std::env::var("LICENCE_SECRET")
        .ok()
        .filter(|value| !value.trim().is_empty())
        .or_else(|| repo_env.as_deref().and_then(read_dotenv_secret));

    let secret = match secret {
        Some(secret) => secret,
        None if release => panic!(
            "LICENCE_SECRET is not set.\n\
             \n\
             A release build must be signed with the vendor licence key. Set it in\n\
             the build environment, or in a .env file at the repository root:\n\
             \n\
                 LICENCE_SECRET=<64 hex characters>\n\
             \n\
             Generate one with:\n\
             \n\
                 node -e \"console.log(require('crypto').randomBytes(32).toString('hex'))\"\n\
             \n\
             Building a release with the development key would let one publicly\n\
             derivable code activate every install ever shipped."
        ),
        None => DEV_SECRET.to_string(),
    };

    // The key is compiled in. That is inherent to verifying a licence with no
    // network, and it is documented as an accepted weakness in
    // specs/004-trial-licensing/research.md R3.
    println!("cargo:rustc-env=POS_LICENCE_SECRET={secret}");

    tauri_build::build()
}

/// Read `LICENCE_SECRET` out of a `.env` file.
///
/// Deliberately minimal: `KEY=value`, one per line, `#` comments, optional
/// surrounding quotes. Pulling in a dotenv crate to parse one line of one file
/// is not worth the dependency.
fn read_dotenv_secret(path: &std::path::Path) -> Option<String> {
    let contents = std::fs::read_to_string(path).ok()?;
    for line in contents.lines() {
        let line = line.trim();
        if line.is_empty() || line.starts_with('#') {
            continue;
        }
        let Some((key, value)) = line.split_once('=') else {
            continue;
        };
        if key.trim() != "LICENCE_SECRET" {
            continue;
        }
        let value = value.trim().trim_matches(['"', '\'']).trim();
        if !value.is_empty() {
            return Some(value.to_string());
        }
    }
    None
}
