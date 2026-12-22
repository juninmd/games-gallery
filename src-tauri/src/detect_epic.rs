//! Epic Games Launcher manifests plus the open clients that wrap Epic, GOG and Amazon
//! (Legendary, Heroic). Only files those clients leave on disk are read.

use crate::detect::{app_data, home, program_data, size_gb, DetectedGame, ProviderDetection};
use serde_json::Value;
use std::fs;
use std::path::Path;

// ---------------------------------------------------------------- Epic

fn read_json(path: &Path) -> Option<Value> {
    let text = fs::read_to_string(path).ok()?;
    serde_json::from_str(&text).ok()
}

fn json_str(v: &Value, key: &str) -> Option<String> {
    v.get(key)?.as_str().map(|s| s.to_string()).filter(|s| !s.is_empty())
}

fn json_u64(v: &Value, key: &str) -> Option<u64> {
    v.get(key)?.as_u64().or_else(|| v.get(key)?.as_f64().map(|f| f as u64))
}

pub fn scan_epic() -> ProviderDetection {
    let dir = program_data().join("Epic").join("EpicGamesLauncher").join("Data").join("Manifests");
    if !dir.is_dir() {
        return ProviderDetection::unavailable(
            "epic",
            "*.item (Epic Games Launcher)",
            "Manifests do Epic Games Launcher não encontrados em ProgramData/Epic.",
        );
    }
    let mut games = Vec::new();
    if let Ok(entries) = fs::read_dir(&dir) {
        for entry in entries.flatten() {
            let name = entry.file_name().to_string_lossy().to_lowercase();
            if !name.ends_with(".item") {
                continue;
            }
            let Some(manifest) = read_json(&entry.path()) else { continue };
            let (Some(app_name), Some(title)) = (json_str(&manifest, "AppName"), json_str(&manifest, "DisplayName")) else { continue };
            let incomplete = manifest.get("bIsIncompleteInstall").and_then(|v| v.as_bool()).unwrap_or(false);
            games.push(DetectedGame {
                store_id: app_name,
                title,
                size_gb: json_u64(&manifest, "InstallSize").map(size_gb),
                installed: !incomplete,
                install_path: json_str(&manifest, "InstallLocation"),
                playtime_h: None,
            });
        }
    }
    ProviderDetection::from_games("epic", "*.item (Epic Games Launcher)", games, None)
}

/// Legendary keeps an installed.json of what it deployed; Heroic runs its own copy with a separate config.
pub fn scan_legendary() -> ProviderDetection {
    let files = [
        home().join(".config").join("legendary").join("installed.json"),
        app_data().join("heroic").join("legendaryConfig").join("legendary").join("installed.json"),
    ];
    let found: Vec<Value> = files.iter().filter_map(|path| read_json(path)).collect();
    if found.is_empty() {
        return ProviderDetection::unavailable("epic", "Legendary", "Legendary não está instalado (sem installed.json).");
    }
    ProviderDetection::from_games("epic", "Legendary", found.iter().flat_map(legendary_games).collect(), None)
}

/// installed.json is an object keyed by app name. DLC shares the base game's folder and is not a game.
fn legendary_games(json: &Value) -> Vec<DetectedGame> {
    let Some(entries) = json.as_object() else { return Vec::new() };
    entries
        .values()
        .filter(|g| !g.get("is_dlc").and_then(Value::as_bool).unwrap_or(false))
        .filter_map(|g| {
            Some(DetectedGame {
                store_id: json_str(g, "app_name")?,
                title: json_str(g, "title")?,
                size_gb: json_u64(g, "install_size").map(size_gb),
                installed: true,
                install_path: Some(json_str(g, "install_path")?),
                playtime_h: None,
            })
        })
        .collect()
}

/// Heroic caches each account's games; only the ones installed on this machine are read.
pub fn scan_heroic(provider_id: &str, file: &str) -> ProviderDetection {
    let path = app_data().join("heroic").join("store_cache").join(file);
    let Some(json) = read_json(&path) else {
        return ProviderDetection::unavailable(provider_id, "Heroic store_cache", "Heroic não encontrado (sem store_cache).");
    };
    ProviderDetection::from_games(provider_id, "Heroic store_cache", heroic_games(&json), None)
}

/// The list sits under "games" (GOG) or "library" (Amazon). `install_size` there is display text, so no size is read.
fn heroic_games(json: &Value) -> Vec<DetectedGame> {
    let list = ["games", "library"].iter().find_map(|key| json.get(key)?.as_array());
    list.into_iter()
        .flatten()
        .filter(|g| g.get("is_installed").and_then(Value::as_bool).unwrap_or(false))
        .filter_map(|g| {
            Some(DetectedGame {
                store_id: json_str(g, "app_name")?,
                title: json_str(g, "title")?,
                size_gb: None,
                installed: true,
                install_path: g.get("install").and_then(|i| json_str(i, "install_path")),
                playtime_h: None,
            })
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn summary(games: &[DetectedGame]) -> Vec<(&str, &str, Option<f64>)> {
        games.iter().map(|g| (g.store_id.as_str(), g.title.as_str(), g.size_gb)).collect()
    }

    #[test]
    fn reads_the_installed_json_legendary_writes() {
        // Real format: an object keyed by app name, DLC included.
        let file = json!({
            "Fortuna": { "app_name": "Fortuna", "title": "Fortuna Quest", "install_path": "/games/fortuna", "install_size": 2147483648u64, "is_dlc": false },
            "FortunaDlc": { "app_name": "FortunaDlc", "title": "Fortuna Quest: Extra", "install_path": "/games/fortuna", "is_dlc": true },
            "Broken": { "app_name": "Broken" }
        });
        assert_eq!(summary(&legendary_games(&file)), [("Fortuna", "Fortuna Quest", Some(2.0))]);
        assert!(legendary_games(&json!({})).is_empty());
        assert!(legendary_games(&json!([1, null])).is_empty());
    }

    #[test]
    fn reads_the_store_cache_heroic_writes() {
        let installed = json!({ "app_name": "1207", "title": "Gog Quest", "is_installed": true, "install": { "install_path": "/games/gog", "install_size": "1.5 GiB" } });
        let owned_only = json!({ "app_name": "1208", "title": "Not Installed", "is_installed": false, "install": {} });
        for key in ["games", "library"] {
            let file = json!({ key: [installed.clone(), owned_only.clone()], "cookie": null });
            assert_eq!(summary(&heroic_games(&file)), [("1207", "Gog Quest", None)], "{key}");
        }
        assert!(heroic_games(&json!({ "games": "nope" })).is_empty());
    }
}
