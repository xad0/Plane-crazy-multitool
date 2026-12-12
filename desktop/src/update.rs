//! Finds a newer release on GitHub and swaps it in. No UI dependency.

use std::error::Error;
use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use std::time::Duration;

use sha2::{Digest, Sha256};
use ureq::tls::{RootCerts, TlsConfig};

const RELEASES: &str = "https://github.com/xad0/Plane-crazy-multitool/releases";
/// Far above the size of a build, so only something wrong reaches it.
const LARGEST: u64 = 200 * 1024 * 1024;

pub type Result<T> = std::result::Result<T, Box<dyn Error + Send + Sync>>;

/// The release file that is this program on its own, if releases carry one.
pub const ASSET: Option<&str> = if cfg!(all(target_os = "windows", target_arch = "x86_64")) {
    Some("pc-multitool-desktop-windows-x86_64.exe")
} else if cfg!(all(target_os = "linux", target_arch = "x86_64")) {
    Some("pc-multitool-desktop-linux-x86_64")
} else {
    None
};

/// Reads "v4.1.0" or "4.1.0". Pre-releases are not offered.
fn version(text: &str) -> Option<[u32; 3]> {
    let mut parts = text.strip_prefix('v').unwrap_or(text).split('.');
    let mut number = || parts.next()?.parse().ok();
    let found = [number()?, number()?, number()?];
    parts.next().is_none().then_some(found)
}

fn agent(redirects: u32) -> ureq::Agent {
    ureq::Agent::config_builder()
        .timeout_global(Some(Duration::from_secs(300)))
        .timeout_connect(Some(Duration::from_secs(15)))
        .max_redirects(redirects)
        .max_redirects_will_error(false)
        // Trusts what the system trusts.
        .tls_config(
            TlsConfig::builder()
                .root_certs(RootCerts::PlatformVerifier)
                .build(),
        )
        .build()
        .into()
}

/// The newest release's tag, such as "v4.1.0". GitHub redirects
/// "releases/latest" to it, which needs no API key and has no tight limit.
fn latest() -> Result<String> {
    let response = agent(0).get(std::format!("{RELEASES}/latest")).call()?;
    response
        .headers()
        .get("location")
        .and_then(|to| to.to_str().ok())
        .and_then(|to| to.rsplit_once("/tag/"))
        .map(|(_, tag)| tag.to_string())
        .ok_or_else(|| "GitHub did not name a latest release".into())
}

/// The tag of a release newer than `current`, or `None` when up to date.
pub fn check(current: &str) -> Result<Option<String>> {
    let tag = latest()?;
    Ok(newer(&tag, current).then_some(tag))
}

fn newer(tag: &str, current: &str) -> bool {
    matches!((version(tag), version(current)), (Some(a), Some(b)) if a > b)
}

fn fetch(tag: &str, name: &str) -> Result<Vec<u8>> {
    let mut response = agent(10)
        .get(std::format!("{RELEASES}/download/{tag}/{name}"))
        .call()?;
    Ok(response
        .body_mut()
        .with_config()
        .limit(LARGEST)
        .read_to_vec()?)
}

/// Finds a file's line in `sha256sum` output.
fn expected<'a>(sums: &'a str, name: &str) -> Option<&'a str> {
    sums.lines().find_map(|line| {
        let (sum, file) = line.split_once(char::is_whitespace)?;
        (file.trim_start().trim_start_matches('*') == name).then_some(sum)
    })
}

fn matches_sum(bytes: &[u8], sum: &str) -> bool {
    let actual: String = Sha256::digest(bytes)
        .iter()
        .map(|byte| std::format!("{byte:02x}"))
        .collect();
    actual.eq_ignore_ascii_case(sum)
}

fn beside(program: &Path, ending: &str) -> PathBuf {
    let mut name = program.as_os_str().to_owned();
    name.push(ending);
    name.into()
}

/// Puts `bytes` where `program` is. A running program can be renamed but not
/// overwritten on Windows, so the old one is moved aside first.
fn replace(program: &Path, bytes: &[u8]) -> io::Result<()> {
    let (new, old) = (beside(program, ".new"), beside(program, ".old"));
    fs::write(&new, bytes)?;
    fs::set_permissions(&new, fs::metadata(program)?.permissions())?;
    let _ = fs::remove_file(&old);
    fs::rename(program, &old)?;
    if let Err(error) = fs::rename(&new, program) {
        fs::rename(&old, program)?;
        return Err(error);
    }
    Ok(())
}

/// Downloads release `tag`, checks it and replaces this program with it.
/// Returns where the new program is.
pub fn install(tag: &str) -> Result<PathBuf> {
    let name = ASSET.ok_or("There is no download for this system")?;
    // Asked before the rename: afterwards the system may name the old file.
    let program = std::env::current_exe()?;
    let sums = String::from_utf8(fetch(tag, "SHA256SUMS.txt")?)?;
    let sum = expected(&sums, name).ok_or("The release has no checksum for this system")?;
    let bytes = fetch(tag, name)?;
    if !matches_sum(&bytes, sum) {
        return Err("The download does not match its checksum".into());
    }
    replace(&program, &bytes)?;
    Ok(program)
}

/// Removes what an earlier update left behind.
pub fn clean_up() {
    if let Ok(program) = std::env::current_exe() {
        let _ = fs::remove_file(beside(&program, ".old"));
        let _ = fs::remove_file(beside(&program, ".new"));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_higher_versions_are_newer() {
        assert!(newer("v4.1.0", "4.0.0"));
        assert!(newer("v4.10.0", "4.9.0"));
        assert!(!newer("v4.0.0", "4.0.0"));
        assert!(!newer("v3.9.9", "4.0.0"));
        assert!(!newer("v5.0.0-rc.1", "4.0.0"));
        assert!(!newer("nonsense", "4.0.0"));
    }

    #[test]
    fn checksums_are_read_and_compared() {
        // SHA-256 of "abc".
        let sum = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
        let sums = std::format!("0000  other\n{sum}  app.exe\n");
        assert_eq!(expected(&sums, "app.exe"), Some(sum));
        assert_eq!(expected(&sums, "app"), None);
        assert!(matches_sum(b"abc", sum));
        assert!(!matches_sum(b"abd", sum));
    }

    #[test]
    fn the_program_is_replaced_and_the_old_one_kept_aside() {
        let folder = std::env::temp_dir().join(std::format!("pcm-update-{}", std::process::id()));
        fs::create_dir_all(&folder).unwrap();
        let program = folder.join("app");
        fs::write(&program, b"old").unwrap();
        replace(&program, b"new").unwrap();
        assert_eq!(fs::read(&program).unwrap(), b"new");
        assert_eq!(fs::read(beside(&program, ".old")).unwrap(), b"old");
        fs::remove_dir_all(folder).unwrap();
    }

    #[test]
    #[ignore = "needs the network"]
    fn github_answers() {
        let tag = latest().unwrap();
        assert!(version(&tag).is_some(), "{tag}");
        let sums = String::from_utf8(fetch(&tag, "SHA256SUMS.txt").unwrap()).unwrap();
        assert!(sums.contains("pc-multitool-desktop-"), "{sums}");
    }
}
