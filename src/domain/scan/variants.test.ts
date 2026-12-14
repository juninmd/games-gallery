import { describe, expect, it } from "vitest";
import type { Game } from "../types";
import { planRomImport } from "./plan";
import { mergeVariants, romLabel, sanitizeVariants } from "./variants";

const abs = (rel: string) => `D:/${rel}`;
const rom = (file: string) => ({ path: `r/snes/${file}.sfc`, platformId: "snes", title: "Zelda", baseName: file });
const game = (over: Partial<Game> = {}): Game => ({
  id: "zelda", title: "Zelda", platformId: "snes", providerId: "roms", year: 1992, genres: [],
  status: "backlog", owned: true, installed: true, playtimeH: 4, ...over,
});

describe("romLabel", () => {
  it("keeps the region and revision tags a cleaned title throws away", () => {
    expect(romLabel("Zelda (USA) (Rev 1) [!]")).toBe("USA · Rev 1");
    expect(romLabel("Final Fantasy VII (Europe) (Disc 2)")).toBe("Europe · Disc 2");
  });
  it("falls back to the file name without tags", () => expect(romLabel("Okami")).toBe("Okami"));
});

describe("regional ROMs in one game", () => {
  it("imports three regions of the same game as one game with three versions", () => {
    const items = planRomImport([rom("Zelda (USA)"), rom("Zelda (Europe)"), rom("Zelda (Japan)")], [], abs);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ kind: "new", variants: 3, game: { romPath: "D:/r/snes/Zelda (USA).sfc" } });
    expect(items[0]?.game?.romVariants?.map((v) => v.label)).toEqual(["USA", "Europe", "Japan"]);
  });
  it("a rescan keeps the version the user picked instead of switching to the first dump", () => {
    const picked = game({ romPath: "D:/r/snes/Zelda (Japan).sfc" });
    const [item] = planRomImport([rom("Zelda (USA)"), rom("Zelda (Japan)")], [picked], abs);
    expect(item).toMatchObject({ kind: "link", patch: { romPath: "D:/r/snes/Zelda (Japan).sfc" } });
    expect(item?.patch?.romVariants).toHaveLength(2);
  });
  it("keeps the picked region when the ROM folder moved", () => {
    const picked = game({ romPath: "E:/old/Zelda (Europe).sfc" });
    const [item] = planRomImport([rom("Zelda (USA)"), rom("Zelda (Europe)")], [picked], abs);
    expect(item?.patch?.romPath).toBe("D:/r/snes/Zelda (Europe).sfc");
  });
  it("reports an unchanged multi-version game as same", () => {
    const first = planRomImport([rom("Zelda (USA)"), rom("Zelda (Europe)")], [], abs)[0]!.game!;
    expect(planRomImport([rom("Zelda (USA)"), rom("Zelda (Europe)")], [first], abs)[0]?.kind).toBe("same");
  });
  it("does not merge the same title across platforms", () => {
    const gba = { ...rom("Zelda (USA)"), platformId: "gba", path: "r/gba/Zelda (USA).gba" };
    expect(planRomImport([rom("Zelda (USA)"), gba], [], abs)).toHaveLength(2);
  });
});

describe("sanitizeVariants", () => {
  it("drops malformed entries, duplicates and single-version lists", () => {
    expect(sanitizeVariants([{ label: "USA", path: "a" }, { label: "USA", path: "a" }, { label: 1, path: "b" }])).toBeUndefined();
    expect(sanitizeVariants([{ label: "USA", path: "a" }, { label: "Japan", path: "b" }, null])).toHaveLength(2);
    expect(sanitizeVariants("x")).toBeUndefined();
  });
  it("is bounded", () => {
    const many = Array.from({ length: 50 }, (_, i) => ({ label: `v${i}`, path: `p${i}` }));
    expect(mergeVariants(many)).toHaveLength(20);
  });
});
