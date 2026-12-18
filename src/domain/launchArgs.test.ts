import { describe, expect, it } from "vitest";
import { EMULATOR_BY_ID } from "./emulators";
import { planLaunch, renderArgs } from "./launch";
import { extraArgsIndex, formatArgs, parseArgs, sanitizeLaunchArgs } from "./launchArgs";
import type { Game } from "./types";

describe("parseArgs", () => {
  it("splits on spaces and keeps quoted spaces in one argument", () => {
    expect(parseArgs('--fullscreen --config "C:/My cfg/a.ini"')).toEqual({ ok: true, args: ["--fullscreen", "--config", "C:/My cfg/a.ini"] });
    expect(parseArgs('--config="C:/My cfg/a.ini" --title "A B"')).toEqual({ ok: true, args: ["--config=C:/My cfg/a.ini", "--title", "A B"] });
    expect(parseArgs('pre"fix space"post')).toEqual({ ok: true, args: ["prefix spacepost"] });
    expect(parseArgs("   ")).toEqual({ ok: true, args: [] });
  });
  it("refuses what could smuggle a second command line or overflow", () => {
    expect(parseArgs("--a\n--b").ok).toBe(false);
    expect(parseArgs('--a "open').ok).toBe(false);
    expect(parseArgs("x ".repeat(21)).ok).toBe(false);
    expect(parseArgs("y".repeat(201)).ok).toBe(false);
  });
  it("round-trips through the text field", () => {
    const args = ["--config", "C:/My cfg.ini", "-v"];
    expect(parseArgs(formatArgs(args))).toEqual({ ok: true, args });
    const withEquals = ["--config=C:/My cfg.ini", "-v"];
    expect(parseArgs(formatArgs(withEquals))).toEqual({ ok: true, args: withEquals });
    const parsed = parseArgs(formatArgs(withEquals));
    expect(parsed.ok && sanitizeLaunchArgs(parsed.args)).toEqual(withEquals);
  });
});

describe("extra args in the launch command", () => {
  it("go before the ROM and before the flag that introduces it", () => {
    expect(extraArgsIndex(["-b", "-e", "{rom}"])).toBe(1);
    expect(extraArgsIndex(["-batch", "-fullscreen", "--", "{rom}"])).toBe(2);
    expect(extraArgsIndex(["{rom}"])).toBe(0);
    expect(extraArgsIndex(["--x"])).toBe(1);
  });
  it("are passed verbatim: no placeholder expansion, no shell", () => {
    const dolphin = EMULATOR_BY_ID["dolphin"]!;
    expect(renderArgs(dolphin, "gc", "D:/a b.iso", ["--config", "{rom}; rm -rf /"])).toEqual(["-b", "--config", "{rom}; rm -rf /", "-e", "D:/a b.iso"]);
  });
  it("show in the command preview", () => {
    const game: Game = {
      id: "g", title: "G", platformId: "ps2", providerId: "roms", year: 0, genres: [], status: "backlog",
      owned: true, installed: true, playtimeH: 0, romPath: "D:/g.iso", emulatorId: "pcsx2", launchArgs: ["-nogui"],
    };
    const plan = planLaunch(game, { installed: { pcsx2: true } });
    expect(plan.kind === "exec" && plan.args).toEqual(["-batch", "-fullscreen", "-nogui", "--", "D:/g.iso"]);
  });
});

describe("sanitizeLaunchArgs", () => {
  it("accepts only clean string lists", () => {
    expect(sanitizeLaunchArgs(["-a", "b c"])).toEqual(["-a", "b c"]);
    for (const bad of [[], ["a\nb"], [1], ['a"b'], "x", Array(21).fill("a")]) expect(sanitizeLaunchArgs(bad)).toBeUndefined();
  });
});
