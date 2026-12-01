//! CRC32 of a ROM file, read in blocks so a multi-GB image never sits in memory. The result is
//! matched against the user's own DAT (No-Intro/Redump) in the UI; nothing is looked up online.

use std::fs::File;
use std::io::{BufReader, Read};
use std::path::PathBuf;

const BLOCK: usize = 1 << 20;
const COMPRESSED: [&str; 3] = ["zip", "7z", "rar"];
/// Extensions the folder scan accepts as ROMs (`UNIQUE_EXT` + `AMBIGUOUS_EXT` in platformMap.ts,
/// kept in sync by a test there). Anything else is not a ROM, so it is never read.
const ROM_EXT: &[&str] = &[
    "nes", "fds", "unf", "unif", "sfc", "smc", "fig", "swc", "bs", "z64", "n64", "v64", "ndd",
    "gb", "gbc", "gba", "agb", "nds", "dsi", "srl", "ids", "3ds", "cci", "cxi", "cia", "3dsx",
    "z3dsx", "zcci", "zcxi", "bcci", "nsp", "xci", "nsz", "xcz", "nro", "tgc", "wad", "wua", "wud",
    "wux", "rpx", "vpk", "xiso", "xex", "zar", "sms", "gg", "pce", "sgx", "a26", "gdi", "cdi",
    "iso", "bin", "cue", "chd", "rvz", "pbp", "img", "m3u", "cso", "ciso", "wbfs", "gcz", "gcm",
    "md", "gen", "smd", "wia", "mdf", "mds", "ccd", "ecm", "zso", "dmg",
];

fn ext_of(path: &std::path::Path) -> String {
    path.extension().map(|e| e.to_string_lossy().to_lowercase()).unwrap_or_default()
}

/// IEEE 802.3 polynomial (reflected), the CRC-32 used by DAT files and zip.
fn table() -> [u32; 256] {
    let mut t = [0u32; 256];
    for (i, slot) in t.iter_mut().enumerate() {
        let mut c = i as u32;
        for _ in 0..8 {
            c = if c & 1 != 0 { 0xEDB8_8320 ^ (c >> 1) } else { c >> 1 };
        }
        *slot = c;
    }
    t
}

fn update(t: &[u32; 256], crc: u32, bytes: &[u8]) -> u32 {
    bytes.iter().fold(crc, |c, &b| t[((c ^ u32::from(b)) & 0xff) as usize] ^ (c >> 8))
}

pub(crate) fn crc32_reader(reader: impl Read) -> std::io::Result<u32> {
    let t = table();
    let mut reader = BufReader::with_capacity(BLOCK, reader);
    let mut buf = vec![0u8; BLOCK];
    let mut crc = 0xFFFF_FFFFu32;
    loop {
        let n = reader.read(&mut buf)?;
        if n == 0 {
            return Ok(!crc);
        }
        crc = update(&t, crc, &buf[..n]);
    }
}

pub(crate) fn validate(path: &str) -> Result<PathBuf, String> {
    let path = PathBuf::from(path.trim());
    if !path.is_absolute() || path.as_os_str().to_string_lossy().chars().any(char::is_control) {
        return Err("Caminho da ROM inválido".into());
    }
    if COMPRESSED.contains(&ext_of(&path).as_str()) {
        return Err("ROM compactada: o DAT confere o arquivo descompactado".into());
    }
    // Resolve `..` and symlinks: the file actually opened must itself look like a ROM.
    let real = path.canonicalize().map_err(|_| "ROM não encontrada".to_string())?;
    if !real.is_file() {
        return Err("ROM não encontrada".into());
    }
    if !ROM_EXT.contains(&ext_of(&path).as_str()) || !ROM_EXT.contains(&ext_of(&real).as_str()) {
        return Err("Tipo de arquivo não é uma ROM".into());
    }
    Ok(real)
}

/// Returns the CRC32 as 8 uppercase hex digits.
#[tauri::command]
pub async fn rom_crc32(path: String) -> Result<String, String> {
    let path = validate(&path)?;
    tauri::async_runtime::spawn_blocking(move || {
        let file = File::open(&path).map_err(|e| format!("Não foi possível ler a ROM: {e}"))?;
        crc32_reader(file).map(|c| format!("{c:08X}")).map_err(|e| format!("Falha ao ler a ROM: {e}"))
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn matches_the_standard_check_value_and_empty_input() {
        assert_eq!(crc32_reader(&b"123456789"[..]).unwrap(), 0xCBF4_3926);
        assert_eq!(crc32_reader(&b""[..]).unwrap(), 0);
    }

    #[test]
    fn block_boundaries_do_not_change_the_result() {
        let data: Vec<u8> = (0..(BLOCK * 2 + 17)).map(|i| (i * 31 % 251) as u8).collect();
        let t = table();
        let whole = !update(&t, 0xFFFF_FFFF, &data);
        assert_eq!(crc32_reader(&data[..]).unwrap(), whole);
    }

    #[test]
    fn refuses_relative_compressed_and_missing_paths() {
        assert!(validate("roms/game.sfc").is_err());
        let dir = std::env::temp_dir();
        assert!(validate(&dir.join("game.zip").to_string_lossy()).unwrap_err().contains("compactada"));
        assert!(validate(&dir.join("definitely-missing.sfc").to_string_lossy()).unwrap_err().contains("não encontrada"));
        let rom = dir.join(format!("gg-rom-{}.sfc", std::process::id()));
        std::fs::write(&rom, b"123456789").unwrap();
        assert_eq!(validate(&rom.to_string_lossy()).unwrap(), rom.canonicalize().unwrap());
        let _ = std::fs::remove_file(rom);
    }

    #[test]
    fn refuses_files_that_are_not_roms_even_behind_dot_dot_or_a_symlink() {
        let dir = std::env::temp_dir().join(format!("gg-rom-guard-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(dir.join("roms")).unwrap();
        let secret = dir.join("id_rsa");
        std::fs::write(&secret, b"key").unwrap();
        assert!(validate(&secret.to_string_lossy()).unwrap_err().contains("não é uma ROM"));
        let dotted = dir.join("roms").join("..").join("id_rsa");
        assert!(validate(&dotted.to_string_lossy()).unwrap_err().contains("não é uma ROM"));
        #[cfg(unix)]
        {
            let link = dir.join("roms").join("game.sfc");
            std::os::unix::fs::symlink(&secret, &link).unwrap();
            assert!(validate(&link.to_string_lossy()).unwrap_err().contains("não é uma ROM"));
        }
        let _ = std::fs::remove_dir_all(dir);
    }
}
