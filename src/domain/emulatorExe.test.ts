import { describe, expect, it } from "vitest";
import { executableNames } from "./emulatorExe";
import { EMULATOR_BY_ID, EMULATORS } from "./emulators";

describe("executableNames", () => {
  it("keeps the catalog file name on Windows", () => {
    expect(executableNames(EMULATOR_BY_ID.retroarch!, "windows")).toEqual(["retroarch.exe"]);
  });

  it("looks for the Linux command and then the Flatpak launcher", () => {
    expect(executableNames(EMULATOR_BY_ID.retroarch!, "linux")).toEqual(["retroarch", "org.libretro.RetroArch"]);
    expect(executableNames(EMULATOR_BY_ID.melonds!, "linux")).toEqual(["melonDS", "net.kuribo64.melonDS"]);
  });

  it("never takes KDE's file manager for the Dolphin emulator", () => {
    expect(executableNames(EMULATOR_BY_ID.dolphin!, "linux")).toEqual(["dolphin-emu", "org.DolphinEmu.dolphin-emu"]);
  });

  it("never looks for a Windows file name on Linux", () => {
    const names = EMULATORS.flatMap((e) => executableNames(e, "linux"));
    expect(names.filter((n) => /\.exe$|x64|64$/i.test(n) && n !== "Project64")).toEqual([]);
  });
});
