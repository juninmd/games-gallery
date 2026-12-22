import { describe, expect, it } from "vitest";
import { emulatorUsage } from "../emulatorUsage";
import { planLaunch } from "../launch";
import type { Game } from "../types";
import { classifyRom, cleanTitle, scanRoms } from "./classify";
import { applyImport, planRomImport, planSteamImport, planStoreImport } from "./plan";
import { isManifestPath, parseAppManifest } from "./steam";

const game = (over: Partial<Game>): Game => ({
  id: "g", title: "Game", platformId: "ps2", providerId: "roms", year: 2000, genres: [],
  status: "backlog", owned: true, installed: false, playtimeH: 0, ...over,
});

describe("cleanTitle", () => {
  it("drops region, dump and disc tags", () => {
    expect(cleanTitle("Final Fantasy VII (USA) (Disc 1) [!]")).toBe("Final Fantasy VII");
    expect(cleanTitle("Sonic_the_Hedgehog (World)")).toBe("Sonic the Hedgehog");
  });
});

describe("classifyRom", () => {
  it("trusts unique extensions without a platform folder", () => {
    expect(classifyRom("dump/Zelda (USA).sfc")).toMatchObject({ rom: { platformId: "snes", title: "Zelda" } });
  });
  it("skips ambiguous containers with no folder hint", () => {
    expect(classifyRom("dump/Game.iso")).toEqual({ skip: "ambiguous" });
  });
  it("resolves ambiguous containers by the closest platform folder", () => {
    expect(classifyRom("roms/psx/Final Fantasy VII/disc.chd")).toMatchObject({ rom: { platformId: "ps1" } });
    expect(classifyRom("roms/Sony - PlayStation 2/Okami.iso")).toMatchObject({ rom: { platformId: "ps2" } });
    expect(classifyRom("ps2/psx/x.iso")).toMatchObject({ rom: { platformId: "ps1" } });
  });
  it("needs a folder for extensions that several systems share", () => {
    expect(classifyRom("roms/misc/game.cso")).toEqual({ skip: "ambiguous" });
    expect(classifyRom("roms/gc/Game.gcz")).toMatchObject({ rom: { platformId: "gc" } });
    expect(classifyRom("roms/wii/Game.gcz")).toMatchObject({ rom: { platformId: "wii" } });
  });
  it("knows the extra dump formats and emulator folder names (from iBox platform-formats)", () => {
    expect(classifyRom("dump/Zelda.wad")).toMatchObject({ rom: { platformId: "wii" } });
    expect(classifyRom("dump/Pokemon (USA).agb")).toMatchObject({ rom: { platformId: "gba" } });
    expect(classifyRom("dump/Homebrew.3dsx")).toMatchObject({ rom: { platformId: "3ds" } });
    expect(classifyRom("dump/Game.rpx")).toMatchObject({ rom: { platformId: "wiiu" } });
    expect(classifyRom("Emulators/dolphin/Games/Pikmin.rvz")).toMatchObject({ rom: { platformId: "gc" } });
    expect(classifyRom("Games/xenia/Halo 3.iso")).toMatchObject({ rom: { platformId: "x360" } });
  });
  // .dmg is also a macOS disk image and .wia/.mdf are shared: never guessed without a folder.
  it("keeps shared or non-ROM extensions behind a platform folder", () => {
    expect(classifyRom("Downloads/Installer.dmg")).toEqual({ skip: "ambiguous" });
    expect(classifyRom("roms/gb/Tetris.dmg")).toMatchObject({ rom: { platformId: "gb" } });
    expect(classifyRom("dump/Game.wia")).toEqual({ skip: "ambiguous" });
  });
  it("does not mistake a markdown file for a Mega Drive ROM", () => {
    expect(classifyRom("roms/README.md")).toBeNull();
    expect(classifyRom("roms/megadrive/readme.md")).toBeNull();
    expect(classifyRom("roms/misc/Sonic.md")).toEqual({ skip: "ambiguous" });
    expect(classifyRom("roms/genesis/Sonic (USA).md")).toMatchObject({ rom: { platformId: "genesis" } });
  });
  it("ignores files that are not ROMs", () => {
    expect(classifyRom("roms/psx/readme.txt")).toBeNull();
    expect(classifyRom("roms/psx/noext")).toBeNull();
  });
  it("does not resolve prototype names as extensions or folders", () => {
    expect(classifyRom("roms/game.constructor")).toBeNull();
    expect(classifyRom("roms/constructor/game.iso")).toEqual({ skip: "ambiguous" });
  });
  it("drops .bin tracks that belong to a cue sheet", () => {
    expect(classifyRom("roms/psx/A.bin", ["A.cue", "A.bin"])).toEqual({ skip: "companion" });
  });
});

describe("scanRoms", () => {
  it("keeps every disc so the plan can offer them as versions, and reports skips", () => {
    const { roms, skipped } = scanRoms([
      "r/psx/FF7 (Disc 1).cue", "r/psx/FF7 (Disc 1).bin", "r/psx/FF7 (Disc 2).cue",
      "r/unknown/mystery.iso", "r/gba/Metroid Fusion (USA).gba",
    ]);
    expect(roms.map((r) => `${r.platformId}:${r.title}`).sort()).toEqual(["gba:Metroid Fusion", "ps1:FF7", "ps1:FF7"]);
    expect(planRomImport(roms, [], (rel) => rel).map((i) => [i.title, i.variants])).toEqual([["Metroid Fusion", 1], ["FF7", 2]]);
    expect(skipped).toEqual([{ path: "r/psx/FF7 (Disc 1).bin", reason: "companion" }, { path: "r/unknown/mystery.iso", reason: "ambiguous" }]);
  });

  it("keeps cue/bin companion detection for every disc in a flat folder", () => {
    const { roms, skipped } = scanRoms([
      "r/psx/FF7 (Disc 2).bin", "r/psx/FF7 (Disc 2).cue",
      "r/psx/FF7 (Disc 1).bin", "r/psx/FF7 (Disc 1).cue",
      "r/psx/Other.bin", "r/psx/Other.cue",
    ]);
    expect(roms.map((r) => r.title)).toEqual(["FF7", "FF7", "Other"]);
    expect(skipped.map((s) => s.reason)).toEqual(["companion", "companion", "companion"]);
  });

  it("preindexes cue presence per folder without treating unrelated bin files as companions", () => {
    const looseBins = Array.from({ length: 500 }, (_, i) => `r/psx/no-sheet/Track (Disc ${i + 1}).bin`);
    const { roms, skipped } = scanRoms([...looseBins, "r/psx/with-sheet/Game.bin", "r/psx/with-sheet/Game.cue"]);
    expect(planRomImport(roms, [], (rel) => rel).map((i) => i.title)).toEqual(["Track", "Game"]);
    expect(skipped).toEqual([{ path: "r/psx/with-sheet/Game.bin", reason: "companion" }]);
  });
});

describe("planRomImport", () => {
  const abs = (rel: string) => `D:/${rel}`;
  const roms = [
    { path: "r/ps2/Okami.iso", platformId: "ps2", title: "Okami", baseName: "Okami" },
    { path: "r/gba/Metroid Fusion (USA).gba", platformId: "gba", title: "Metroid Fusion", baseName: "Metroid Fusion (USA)" },
  ];

  it("links an existing game (accent/case-insensitive) instead of duplicating it", () => {
    const [item] = planRomImport([roms[0]!], [game({ id: "okami", title: "Ókami" })], abs);
    expect(item).toMatchObject({ kind: "link", gameId: "okami", patch: { romPath: "D:/r/ps2/Okami.iso", installed: true } });
  });
  it("reports already-imported games as same", () => {
    const g = game({ id: "okami", title: "Okami", romPath: "D:/r/ps2/Okami.iso", installed: true });
    expect(planRomImport([roms[0]!], [g], abs)[0]?.kind).toBe("same");
  });
  it("preserves first matching library game when duplicate normalized titles exist", () => {
    const first = game({ id: "first-hit", title: "Ókami", platformId: "ps2", installed: false });
    const second = game({ id: "second-hit", title: "Okami", platformId: "ps2", romPath: "D:/r/ps2/Okami.iso", installed: true });
    const [item] = planRomImport([roms[0]!], [first, second], abs);
    expect(item).toMatchObject({ kind: "link", gameId: "first-hit", title: "Ókami" });
  });
  it("creates a new owned+installed game with the platform default emulator", () => {
    const item = planRomImport([roms[1]!], [], abs)[0]!;
    expect(item).toMatchObject({ kind: "new", emulatorId: "mgba", game: { providerId: "roms", owned: true, installed: true } });
    expect(item.game?.coverUrl).toContain("Nintendo%20-%20Game%20Boy%20Advance/Named_Boxarts/Metroid%20Fusion%20(USA).png");
  });
  it("gives no cover guess for names without a region tag", () => {
    expect(planRomImport([roms[0]!], [], abs)[0]?.game?.coverUrl).toBeUndefined();
  });
  it("keeps ids unique when the slug already exists", () => {
    const items = planRomImport([roms[0]!], [game({ id: "scan-ps2-okami", title: "Other" })], abs);
    expect(items[0]?.game?.id).toBe("scan-ps2-okami-2");
  });
  it("produces a path that the launch guard refuses when a folder name starts with a dash", () => {
    const item = planRomImport([{ ...roms[0]!, path: "-evil/ps2/Okami.iso" }], [], (r) => r)[0]!;
    const plan = planLaunch(item.game!, { installed: { pcsx2: true } });
    expect(plan.kind).toBe("blocked");
  });
});

describe("Steam manifests", () => {
  const acf = `"AppState"\n{\n\t"appid"\t\t"1245620"\n\t"name"\t\t"ELDEN RING"\n\t"SizeOnDisk"\t\t"53687091200"\n}`;

  it("parses appid, name and size", () => {
    expect(parseAppManifest(acf)).toEqual({ appId: 1245620, name: "ELDEN RING", sizeGb: 50 });
  });
  it("rejects manifests without a valid appid or name", () => {
    expect(parseAppManifest('"AppState" { "appid" "abc" "name" "X" }')).toBeNull();
    expect(parseAppManifest('"AppState" { "appid" "5" }')).toBeNull();
  });
  it("matches manifest files by name only", () => {
    expect(isManifestPath("lib/steamapps/appmanifest_12.acf")).toBe(true);
    expect(isManifestPath("lib/steamapps/appmanifest_12.acf.bak")).toBe(false);
  });
  it("links an owned Steam game and creates unknown ones as installed", () => {
    const owned = game({ id: "er", platformId: "pc", providerId: "steam", storeId: "1245620", title: "Elden Ring" });
    const items = planSteamImport([{ appId: 1245620, name: "ELDEN RING", sizeGb: 50 }, { appId: 7, name: "Tiny Game" }], [owned]);
    expect(items[0]).toMatchObject({ kind: "link", gameId: "er", patch: { installed: true, sizeGb: 50 } });
    expect(items[1]?.game).toMatchObject({ storeId: "7", steamAppId: 7, providerId: "steam", installed: true });
  });
});

describe("applyImport", () => {
  it("adds new games, patches links and never duplicates an id", () => {
    const base = [game({ id: "a", title: "A" })];
    const items = [
      { key: "1", kind: "link" as const, title: "A", platformId: "ps2", gameId: "a", patch: { installed: true } },
      { key: "2", kind: "new" as const, title: "B", platformId: "ps2", game: game({ id: "b", title: "B" }) },
      { key: "3", kind: "new" as const, title: "A2", platformId: "ps2", game: game({ id: "a", title: "A2" }) },
    ];
    const out = applyImport(base, items);
    expect(out.map((g) => g.id)).toEqual(["b", "a"]);
    expect(out.find((g) => g.id === "a")?.installed).toBe(true);
  });
});

describe("emulatorUsage", () => {
  it("groups console games by resolved emulator and counts the launchable ones", () => {
    const u = emulatorUsage([
      game({ id: "1", platformId: "ps2", romPath: "/x.iso", installed: true }),
      game({ id: "2", platformId: "ps2" }),
      game({ id: "3", platformId: "ps2", emulatorId: "retroarch" }),
      game({ id: "4", platformId: "pc" }),
      game({ id: "5", platformId: "ps5" }),
    ]);
    expect(u["pcsx2"]).toMatchObject({ ready: 1 });
    expect(u["pcsx2"]?.games).toHaveLength(2);
    expect(u["retroarch"]?.games).toHaveLength(1);
    expect(Object.keys(u).sort()).toEqual(["pcsx2", "retroarch"]);
  });
});

describe("review regressions", () => {
  const abs = (rel: string) => `D:/${rel}`;

  it("keeps non-Latin titles distinct instead of folding them to an empty key", () => {
    const { roms } = scanRoms(["r/psx/ドラゴンクエスト.cue", "r/psx/ファイナルファンタジー.cue"]);
    expect(roms).toHaveLength(2);
    const items = planRomImport(roms, [], abs);
    expect(new Set(items.map((i) => i.key)).size).toBe(2);
    expect(new Set(items.map((i) => i.game?.id)).size).toBe(2);
    const linked = planRomImport([roms[1]!], [game({ id: "dq", platformId: "ps1", title: "ドラゴンクエスト" })], abs);
    expect(linked[0]?.kind).toBe("new");
  });

  it("collapses titles that differ only by accents or punctuation", () => {
    const { roms } = scanRoms(["r/gb/Pokémon Red.gb", "r/gb/Pokemon Red.gb", "r/nes/Mega-Man 2.nes", "r/nes/Mega Man 2.nes"]);
    expect(planRomImport(roms, [], abs)).toHaveLength(2);
  });

  it("offers every region found in a folder scan as a version of one game", () => {
    const { roms } = scanRoms(["r/snes/Zelda (Europe).sfc", "r/snes/Zelda (Japan).sfc", "r/snes/Zelda (USA).sfc"]);
    const items = planRomImport(roms, [], abs);
    expect(items).toHaveLength(1);
    expect(items[0]!.game?.romVariants?.map((v) => v.label)).toEqual(["Europe", "Japan", "USA"]);
  });

  it("turns a wishlist game into a backlog one when a store proves it is owned", () => {
    const wish = game({ id: "w", title: "Gog Quest", platformId: "pc", providerId: "gog", status: "wishlist", owned: false });
    const [item] = planStoreImport("gog", [{ storeId: "1", title: "Gog Quest", installed: true }], [wish]);
    // Loading the library derives "owned" from the status, so a leftover wishlist undoes the import.
    expect(item!.patch).toMatchObject({ owned: true, installed: true, status: "backlog" });
  });

  it("brings newer store hours on a re-sync, but never lowers the hours already counted", () => {
    const own = game({ id: "h", title: "Hades", platformId: "pc", providerId: "steam", storeId: "1145360", playtimeH: 10 });
    const sync = (playtimeH: number) => planStoreImport("steam", [{ storeId: "1145360", title: "Hades", installed: false, playtimeH }], [own])[0]!;
    expect(sync(12)).toMatchObject({ kind: "link", patch: { playtimeH: 12 } });
    expect(sync(10).kind).toBe("same");
    expect(sync(8).kind).toBe("same");
    expect(sync(8).patch).not.toHaveProperty("playtimeH");
  });

  it("imports a Steam app once even when two libraries hold it, and skips tools", () => {
    const items = planSteamImport(
      [
        { appId: 5, name: "Same Game" }, { appId: 5, name: "Same Game" },
        { appId: 228980, name: "Steamworks Common Redistributables" },
        { appId: 1493710, name: "Proton Experimental" },
        { appId: 1628350, name: "Steam Linux Runtime 3.0 (sniper)" },
      ],
      [],
    );
    expect(items.map((i) => i.key)).toEqual(["steam:5"]);
  });

  it("turns a wishlist game into an owned, installed backlog game when disk evidence appears", () => {
    const wish = game({ id: "w", platformId: "pc", providerId: "steam", storeId: "9", status: "wishlist", owned: false });
    const steam = planSteamImport([{ appId: 9, name: "W" }], [wish])[0]!;
    expect(steam.patch).toMatchObject({ owned: true, installed: true, status: "backlog" });
    const rom = planRomImport([{ path: "r/ps2/W.iso", platformId: "ps2", title: "W", baseName: "W" }], [game({ id: "x", title: "W", status: "wishlist", owned: false })], abs)[0]!;
    expect(rom.patch).toMatchObject({ owned: true, installed: true, status: "backlog" });
  });

  it("moves a store-account game to the launchable local id once it is installed", () => {
    // imported earlier from the account (space id, not installed); the registry now reports the numeric launch id
    const owned = game({ id: "u", platformId: "pc", providerId: "ubisoft", storeId: "6edd234a-abff-4e90-9aab-b9b9c6e49f01", title: "Fake Racer", installed: false });
    const [item] = planStoreImport("ubisoft", [{ storeId: "4321", title: "Fake Racer", installed: true }], [owned]);
    expect(item).toMatchObject({ kind: "link", gameId: "u" });
    expect(item!.patch).toMatchObject({ installed: true, storeId: "4321" });
    // not installed locally: the account id stays
    const [still] = planStoreImport("ubisoft", [{ storeId: "other-id", title: "Fake Racer", installed: false }], [owned]);
    expect(still!.patch).not.toHaveProperty("storeId");
    // an already installed game keeps its id
    const [kept] = planStoreImport("ubisoft", [{ storeId: "9999", title: "Fake Racer", installed: true }], [{ ...owned, installed: true, storeId: "4321" }]);
    expect(kept!.patch).not.toHaveProperty("storeId");
  });

  it("files console-store games under their own platform, PC stores under pc", () => {
    const [ps5] = planStoreImport("psn", [{ storeId: "PPSA01234_00", title: "Fake Quest", installed: false, platformId: "ps5", playtimeH: 3 }], []);
    expect(ps5).toMatchObject({ kind: "new", platformId: "ps5", game: { id: "psn-ps5-fake-quest", platformId: "ps5", playtimeH: 3 } });
    const [pc] = planStoreImport("epic", [{ storeId: "a", title: "Fake Quest", installed: false }], []);
    expect(pc).toMatchObject({ platformId: "pc", game: { platformId: "pc" } });
  });
});
