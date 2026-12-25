import type { Emulator, Os } from "./types";

/**
 * Linux command names that are not just the Windows file name without `.exe`. `dolphin` is left out
 * on purpose: it is KDE's file manager.
 */
const LINUX_NAMES: Record<string, string[]> = {
  duckstation: ["duckstation-qt"],
  ppsspp: ["ppsspp", "PPSSPPQt", "PPSSPPSDL"],
  dolphin: ["dolphin-emu"],
  mgba: ["mgba-qt", "mgba"],
  snes9x: ["snes9x-gtk", "snes9x"],
  fceux: ["fceux"],
  "dosbox-staging": ["dosbox-staging", "dosbox"],
  fbneo: ["fbneo"],
};

/** File names to look for on this system, best first; a Flatpak app exports a launcher named after its id. */
export function executableNames(emulator: Emulator, os: Os): string[] {
  if (os !== "linux") return [emulator.exe];
  const names = LINUX_NAMES[emulator.id] ?? [emulator.exe.replace(/\.exe$/i, "")];
  const flatpak = emulator.install?.flatpak;
  return flatpak ? [...names, flatpak] : names;
}

/**
 * Value for RetroArch's `-L`. Windows keeps the path next to `retroarch.exe`; elsewhere the cores live
 * in a folder that depends on the package, so pass the core name and let RetroArch search its own.
 */
export const coreArg = (core: string, os: Os) => (os === "windows" ? `cores/${core}.dll` : core);
