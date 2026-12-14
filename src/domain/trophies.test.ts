import { describe, expect, it } from "vitest";
import { buildTrophyRoom, parseRaProgress, parseRaRecent, steamTrophies } from "./trophies";
import { isValidRaKey, isValidRaUser, raProgressUrl, raRecentUrl } from "../platform/retroAchievements";

// Shapes from the RetroAchievements API docs (get-user-completion-progress, get-user-recent-achievements).
const progress = {
  Count: 3, Total: 3,
  Results: [
    { GameID: 1, Title: "Aventura Exemplo", ConsoleName: "SNES/Super Famicom", MaxPossible: 40, NumAwarded: 12, NumAwardedHardcore: 10, MostRecentAwardedDate: "2026-12-10T21:00:00+00:00" },
    { GameID: 2, Title: "Hack sem conquistas", ConsoleName: "Mega Drive / Genesis", MaxPossible: 0, NumAwarded: 0 },
    { GameID: 3, Title: "", MaxPossible: 10, NumAwarded: 1 },
  ],
};
const recent = [
  { Date: "2026-12-12 20:15:00", Title: "Mundo 1 completo", GameTitle: "Aventura Exemplo", Points: 5 },
  { Date: "não é data", Title: "x", GameTitle: "y" },
];

describe("RetroAchievements parsing", () => {
  it("keeps games with achievements and reads the best of softcore/hardcore", () => {
    expect(parseRaProgress(progress)).toEqual([{ source: "ra", title: "Aventura Exemplo", system: "SNES/Super Famicom", unlocked: 12, total: 40, lastAt: "2026-12-10T21:00:00.000Z" }]);
  });
  it("reads RA's space-separated UTC dates and drops invalid rows", () => {
    expect(parseRaRecent(recent)).toEqual([{ source: "ra", name: "Mundo 1 completo", game: "Aventura Exemplo", at: "2026-12-12T20:15:00.000Z" }]);
  });
  it("never throws on hostile input", () => {
    for (const bad of [null, 1, "x", { Results: "x" }, { Results: [null, 1] }]) {
      expect(parseRaProgress(bad)).toEqual([]);
      expect(parseRaRecent(bad)).toEqual([]);
    }
  });
});

describe("trophy room", () => {
  it("adds Steam and RA progress and lists unlocks newest first", () => {
    const steam = steamTrophies([{ gameId: "s1", title: "Estratégia Exemplo", summary: { total: 40, unlocked: 23, recent: [{ name: "Primeiro chefe", unlockedAt: "2026-12-13T10:00:00.000Z" }] } }]);
    const room = buildTrophyRoom([...steam.games, ...parseRaProgress(progress)], [...steam.recent, ...parseRaRecent(recent)]);
    expect(room).toMatchObject({ unlocked: 35, total: 80 });
    expect(room.games.map((g) => g.title)).toEqual(["Estratégia Exemplo", "Aventura Exemplo"]);
    expect(room.recent.map((u) => u.source)).toEqual(["steam", "ra"]);
  });
});

describe("RetroAchievements credentials", () => {
  it("validates before building a URL, so a key never goes out malformed", () => {
    expect(isValidRaUser("jogador_1")).toBe(true);
    expect(isValidRaUser("a b")).toBe(false);
    expect(isValidRaKey("abc")).toBe(false);
    expect(() => raProgressUrl("x y", "A".repeat(32))).toThrow();
    expect(raRecentUrl("jogador", "A".repeat(32))).toMatch(/^https:\/\/retroachievements\.org\/API\/API_GetUserRecentAchievements\.php\?u=jogador&y=A{32}&m=43200$/);
  });
});
