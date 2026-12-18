//! Local library detection: everything here reads files that the real launchers leave on disk.
//! Nothing is invented; a source that is absent is reported as unavailable with a reason.

use serde::Serialize;
use std::path::PathBuf;

#[cfg(windows)]
use winreg::enums::{HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE};
#[cfg(windows)]
use winreg::RegKey;

#[derive(Serialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct DetectedGame {
    pub store_id: String,
    pub title: String,
    pub size_gb: Option<f64>,
    pub installed: bool,
    pub install_path: Option<String>,
    pub playtime_h: Option<f64>,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ProviderDetection {
    pub provider_id: String,
    pub source: String,
    pub available: bool,
    pub note: Option<String>,
    pub games: Vec<DetectedGame>,
}

impl ProviderDetection {
    pub(crate) fn unavailable(provider_id: &str, source: &str, note: &str) -> Self {
        Self {
            provider_id: provider_id.into(),
            source: source.into(),
            available: false,
            note: Some(note.into()),
            games: Vec::new(),
        }
    }

    pub(crate) fn from_games(provider_id: &str, source: &str, games: Vec<DetectedGame>, note: Option<String>) -> Self {
        Self {
            provider_id: provider_id.into(),
            source: source.into(),
            available: note.is_none(),
            note,
            games,
        }
    }
}

pub(crate) fn size_gb(bytes: u64) -> f64 {
    ((bytes as f64 / 1024f64.powi(3)) * 10.0).round() / 10.0
}

fn env_path(key: &str) -> Option<PathBuf> {
    std::env::var_os(key).filter(|v| !v.is_empty()).map(PathBuf::from)
}

pub(crate) fn home() -> PathBuf {
    if cfg!(windows) {
        env_path("USERPROFILE").or_else(|| env_path("HOME")).unwrap_or_default()
    } else {
        env_path("HOME").or_else(|| env_path("USERPROFILE")).unwrap_or_default()
    }
}

pub(crate) fn program_data() -> PathBuf {
    if cfg!(windows) {
        env_path("ProgramData").unwrap_or_else(|| home().join("AppData").join("Local").join("ProgramData"))
    } else {
        home().join(".local").join("share")
    }
}

pub(crate) fn app_data() -> PathBuf {
    if cfg!(windows) {
        env_path("APPDATA").unwrap_or_else(|| home().join("AppData").join("Roaming"))
    } else {
        env_path("XDG_CONFIG_HOME").unwrap_or_else(|| home().join(".config"))
    }
}

pub(crate) fn local_app_data() -> PathBuf {
    if cfg!(windows) {
        env_path("LOCALAPPDATA").unwrap_or_else(|| home().join("AppData").join("Local"))
    } else {
        env_path("XDG_DATA_HOME").unwrap_or_else(|| home().join(".local").join("share"))
    }
}

// ---------------------------------------------------------------- registry-based launchers

#[derive(Clone, Copy)]
pub(crate) enum Hive {
    CurrentUser,
    LocalMachine,
}

#[cfg(windows)]
pub(crate) fn reg_string(hive: Hive, path: &str, value: &str) -> Option<String> {
    let root = match hive {
        Hive::CurrentUser => RegKey::predef(HKEY_CURRENT_USER),
        Hive::LocalMachine => RegKey::predef(HKEY_LOCAL_MACHINE),
    };
    let key = root.open_subkey(path).ok()?;
    key.get_value::<String, _>(value).ok().filter(|s| !s.trim().is_empty())
}

#[cfg(not(windows))]
pub(crate) fn reg_string(_hive: Hive, _path: &str, _value: &str) -> Option<String> {
    None
}

#[cfg(windows)]
pub(crate) fn reg_subkeys(hive: Hive, path: &str) -> Vec<String> {
    let root = match hive {
        Hive::CurrentUser => RegKey::predef(HKEY_CURRENT_USER),
        Hive::LocalMachine => RegKey::predef(HKEY_LOCAL_MACHINE),
    };
    let Ok(key) = root.open_subkey(path) else { return Vec::new() };
    key.enum_keys().flatten().collect()
}

#[cfg(not(windows))]
pub(crate) fn reg_subkeys(_hive: Hive, _path: &str) -> Vec<String> {
    Vec::new()
}

// ---------------------------------------------------------------- entry point

/// Scans every launcher that stores its library locally. Sources that need a login are not invented:
/// they come back unavailable with the reason the UI shows.
#[tauri::command]
pub async fn detect_libraries() -> Vec<ProviderDetection> {
    tauri::async_runtime::spawn_blocking(detect_libraries_sync).await.unwrap_or_default()
}

/// Synchronous body, used by the command (in a blocking thread) and by `examples/detect.rs`.
pub fn detect_libraries_sync() -> Vec<ProviderDetection> {
    let all = vec![
        crate::detect_steam::scan_steam(),
        crate::detect_epic::scan_epic(),
        crate::detect_epic::scan_legendary(),
        crate::detect_epic::scan_heroic("gog", "gog_library.json"),
        crate::detect_epic::scan_heroic("amazon", "nile_library.json"),
        crate::detect_sqlite::scan_gog(),
        crate::detect_sqlite::scan_itch(),
        crate::detect_sqlite::scan_amazon(),
        crate::detect_ubisoft::scan_ubisoft(),
        crate::detect_registry::scan_rockstar(),
        crate::detect_battlenet::scan_battlenet(),
        crate::detect_ea::scan_ea(),
        crate::detect_xbox::scan_xbox(),
        ProviderDetection::unavailable("playnite", "games.db", "Playnite não está instalado; o banco é LiteDB, não SQLite."),
        ProviderDetection::unavailable("heroic", "config do Heroic", "Heroic/Lutris não encontrado (Linux/Windows)."),
        ProviderDetection::unavailable("humble", "Humble API", "A Humble só expõe a biblioteca com login na sua conta."),
        ProviderDetection::unavailable("psn", "PSN", "Exige login PSN; não existe API pública."),
        ProviderDetection::unavailable("xbl", "Xbox Live", "Exige login Microsoft (XSTS)."),
        ProviderDetection::unavailable("nintendo", "eShop", "Sem API pública; cadastro manual."),
        ProviderDetection::unavailable("psplus", "PS Blog", "Lido na tela Jogos grátis, não é uma biblioteca."),
    ];
    all
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn measures_gigabytes() {
        assert_eq!(size_gb(1024 * 1024 * 1024), 1.0);
        assert_eq!(size_gb(72086954886), 67.1);
    }

    #[test]
    fn home_uses_the_platform_home_variable() {
        let expected = if cfg!(windows) {
            std::env::var_os("USERPROFILE").filter(|v| !v.is_empty()).or_else(|| std::env::var_os("HOME").filter(|v| !v.is_empty()))
        } else {
            std::env::var_os("HOME").filter(|v| !v.is_empty()).or_else(|| std::env::var_os("USERPROFILE").filter(|v| !v.is_empty()))
        };
        assert_eq!(home(), expected.map(PathBuf::from).unwrap_or_default());
        #[cfg(not(windows))]
        if let Some(home_dir) = std::env::var_os("HOME").filter(|v| !v.is_empty()) {
            assert_eq!(home(), PathBuf::from(home_dir));
            assert!(home().is_absolute());
            assert!(app_data().is_absolute());
            assert!(local_app_data().is_absolute());
        }
    }
}
