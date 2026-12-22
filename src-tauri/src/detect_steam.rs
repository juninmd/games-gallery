//! Steam: library folders from libraryfolders.vdf, installed games from appmanifest_*.acf.

use crate::detect::{home, reg_string, size_gb, DetectedGame, Hive, ProviderDetection};
use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};

fn same_path(a: &Path, b: &Path) -> bool {
    a.to_string_lossy().to_lowercase().replace('/', "\\") == b.to_string_lossy().to_lowercase().replace('/', "\\")
}

/// Quoted KeyValues field: `"name"    "value"`.
fn kv_field(text: &str, key: &str) -> Option<String> {
    let needle = format!("\"{key}\"");
    for line in text.lines() {
        let line = line.trim();
        let Some(rest) = line.strip_prefix(&needle) else { continue };
        let rest = rest.trim_start();
        let Some(rest) = rest.strip_prefix('"') else { continue };
        if let Some(end) = rest.find('"') {
            return Some(rest[..end].to_string());
        }
    }
    None
}

pub(crate) fn steam_roots() -> Vec<PathBuf> {
    let mut roots: Vec<PathBuf> = Vec::new();
    if let Some(path) = reg_string(Hive::CurrentUser, "Software\\Valve\\Steam", "SteamPath") {
        roots.push(PathBuf::from(path.replace('/', "\\")));
    }
    for sub in ["SOFTWARE\\WOW6432Node\\Valve\\Steam", "SOFTWARE\\Valve\\Steam"] {
        if let Some(path) = reg_string(Hive::LocalMachine, sub, "InstallPath") {
            roots.push(PathBuf::from(path));
        }
    }
    if cfg!(windows) {
        roots.push(PathBuf::from("C:\\Program Files (x86)\\Steam"));
        roots.retain(|p| p.join("steamapps").is_dir());
        return roots;
    }
    existing_roots(unix_roots(&home()))
}

/// Where Steam keeps its data on Linux (package, then Flatpak) and macOS.
pub(crate) fn unix_roots(home: &Path) -> Vec<PathBuf> {
    [".local/share/Steam", ".steam/steam", ".var/app/com.valvesoftware.Steam/.local/share/Steam", "Library/Application Support/Steam"]
        .iter()
        .map(|dir| home.join(dir))
        .collect()
}

/// `.steam/steam` is a link to the real folder: resolve links so one install is one root.
fn existing_roots(candidates: Vec<PathBuf>) -> Vec<PathBuf> {
    let mut roots: Vec<PathBuf> = Vec::new();
    for root in candidates.iter().filter(|p| p.join("steamapps").is_dir()).filter_map(|p| p.canonicalize().ok()) {
        if !roots.contains(&root) {
            roots.push(root);
        }
    }
    roots
}

/// Every `"path" "..."` entry of libraryfolders.vdf, unescaped.
fn vdf_library_paths(text: &str) -> Vec<PathBuf> {
    let mut out = Vec::new();
    for line in text.lines() {
        let line = line.trim();
        let Some(rest) = line.strip_prefix("\"path\"") else { continue };
        let rest = rest.trim_start();
        let Some(rest) = rest.strip_prefix('"') else { continue };
        let Some(end) = rest.find('"') else { continue };
        let raw = rest[..end].replace("\\\\", "\\");
        if !raw.is_empty() {
            out.push(PathBuf::from(raw));
        }
    }
    out
}

fn is_steam_tool(name: &str) -> bool {
    let n = name.trim().to_lowercase();
    n.starts_with("steamworks common redistributables")
        || n.starts_with("proton")
        || n.starts_with("steam linux runtime")
        || n == "steamvr"
}

pub fn scan_steam() -> ProviderDetection {
    let roots = steam_roots();
    if roots.is_empty() {
        return ProviderDetection::unavailable(
            "steam",
            "appmanifest_*.acf",
            "Steam não encontrado neste computador (nem no registro, nem nas pastas padrão).",
        );
    }

    let mut libraries: Vec<PathBuf> = Vec::new();
    for root in &roots {
        if !libraries.iter().any(|l| same_path(l, root)) {
            libraries.push(root.clone());
        }
        let vdf = root.join("steamapps").join("libraryfolders.vdf");
        if let Ok(text) = fs::read_to_string(&vdf) {
            for path in vdf_library_paths(&text) {
                if path.join("steamapps").is_dir() && !libraries.iter().any(|l| same_path(l, &path)) {
                    libraries.push(path);
                }
            }
        }
    }

    let mut games = Vec::new();
    let mut seen = HashSet::new();
    for library in &libraries {
        let steamapps = library.join("steamapps");
        let Ok(entries) = fs::read_dir(&steamapps) else { continue };
        for entry in entries.flatten() {
            let name = entry.file_name().to_string_lossy().to_string();
            let lower = name.to_lowercase();
            if !lower.starts_with("appmanifest_") || !lower.ends_with(".acf") {
                continue;
            }
            let Ok(text) = fs::read_to_string(entry.path()) else { continue };
            let Some(app_id) = kv_field(&text, "appid") else { continue };
            let Some(title) = kv_field(&text, "name") else { continue };
            if is_steam_tool(&title) || !seen.insert(app_id.clone()) {
                continue;
            }
            let size = kv_field(&text, "SizeOnDisk").and_then(|v| v.parse::<u64>().ok()).map(size_gb);
            games.push(DetectedGame {
                store_id: app_id,
                title,
                size_gb: size,
                installed: true,
                install_path: None,
                playtime_h: None,
            });
        }
    }

    ProviderDetection::from_games("steam", "appmanifest_*.acf", games, None)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_every_path_of_a_library_folders_file() {
        let vdf = r#"
"libraryfolders"
{
	"0"
	{
		"path"		"C:\\Program Files (x86)\\Steam"
	}
	"1"
	{
		"path"		"D:\\SteamLibrary"
	}
}"#;
        let paths = vdf_library_paths(vdf);
        assert_eq!(paths.len(), 2);
        assert_eq!(paths[0], PathBuf::from("C:\\Program Files (x86)\\Steam"));
        assert_eq!(paths[1], PathBuf::from("D:\\SteamLibrary"));
    }

    #[cfg(unix)]
    #[test]
    fn finds_steam_on_linux_and_macos_once_even_through_its_symlink() {
        let home = std::env::temp_dir().join("games-gallery-test-steam-home");
        let _ = fs::remove_dir_all(&home);
        let real = home.join(".local/share/Steam");
        fs::create_dir_all(real.join("steamapps")).unwrap();
        fs::create_dir_all(home.join(".steam")).unwrap();
        // Steam itself creates this link next to the real folder.
        std::os::unix::fs::symlink(&real, home.join(".steam/steam")).unwrap();
        let mac = home.join("Library/Application Support/Steam");
        fs::create_dir_all(mac.join("steamapps")).unwrap();
        let flatpak = home.join(".var/app/com.valvesoftware.Steam/.local/share/Steam");
        fs::create_dir_all(flatpak.join("steamapps")).unwrap();

        let expected: Vec<PathBuf> = [&real, &flatpak, &mac].iter().map(|p| p.canonicalize().unwrap()).collect();
        assert_eq!(existing_roots(unix_roots(&home)), expected);
        let _ = fs::remove_dir_all(&home);
    }

    #[test]
    fn parses_flat_keyvalues_and_ignores_similar_keys() {
        let acf = "\"AppState\"\n{\n\t\"appid\"\t\t\"1091500\"\n\t\"name\"\t\t\"Cyberpunk 2077\"\n\t\"SizeOnDisk\"\t\t\"72086954886\"\n\t\"name2\"\t\t\"nope\"\n}";
        assert_eq!(kv_field(acf, "appid"), Some("1091500".into()));
        assert_eq!(kv_field(acf, "name"), Some("Cyberpunk 2077".into()));
        assert_eq!(kv_field(acf, "missing"), None);
    }

    #[test]
    fn skips_steam_runtimes() {
        for tool in ["Steamworks Common Redistributables", "Proton 9.0", "Steam Linux Runtime - Soldier", "SteamVR"] {
            assert!(is_steam_tool(tool), "{tool}");
        }
        assert!(!is_steam_tool("Cyberpunk 2077"));
    }
}
