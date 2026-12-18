import { describe, expect, it } from "vitest";
import { MAX_SCANS, type BackupData } from "./backup";
import { diffBackup, mergeBackup } from "./backupMerge";
import type { PlaySession } from "./sessions";
import type { Game } from "./types";

const game = (id: string, over: Partial<Game> = {}): Game => ({
  id, title: id.toUpperCase(), platformId: "snes", providerId: "roms", year: 1994, genres: [],
  status: "backlog", owned: true, installed: true, playtimeH: 1, ...over,
});
const session = (gameId: string, start: string): PlaySession => ({ gameId, start, minutes: 30, kind: "exec" });
const data = (games: Game[], sessions?: PlaySession[]): BackupData => ({ games, scans: [], settings: {}, ...(sessions ? { sessions } : {}) });

describe("diffBackup", () => {
  it("tells what a restore adds, changes and would delete", () => {
    const here = data([game("a"), game("b", { playtimeH: 5 }), game("c")], [session("c", "2026-12-10T10:00:00Z")]);
    const file = data([game("a"), game("b", { playtimeH: 2 }), game("d")], []);
    const d = diffBackup(here, file);
    expect(d.added.map((g) => g.id)).toEqual(["d"]);
    expect(d.changed.map((c) => c.next.id)).toEqual(["b"]);
    expect(d.onlyHere.map((g) => g.id)).toEqual(["c"]);
    expect(d.unchanged).toBe(1);
    expect(d.sessionsOnlyHere).toBe(1);
  });
  it("ignores key order and undefined fields when comparing", () => {
    const here = data([{ ...game("a"), notes: undefined }]);
    const file = data([Object.fromEntries(Object.entries(game("a")).reverse()) as Game]);
    expect(diffBackup(here, file)).toMatchObject({ changed: [], unchanged: 1 });
  });
  it("does not count sessions as lost when the backup carries none (restore keeps them)", () => {
    expect(diffBackup(data([], [session("a", "2026-12-01T00:00:00Z")]), data([])).sessionsOnlyHere).toBe(0);
  });
});

describe("mergeBackup", () => {
  it("never deletes a game that exists only on this machine", () => {
    const merged = mergeBackup(data([game("new-here")]), data([game("old")]));
    expect(merged.games.map((g) => g.id)).toEqual(["new-here", "old"]);
  });
  it("keeps the copy with more hours on conflict, and the backup's on a tie", () => {
    const merged = mergeBackup(
      data([game("a", { playtimeH: 9, status: "playing" }), game("b", { playtimeH: 1, notes: "aqui" })]),
      data([game("a", { playtimeH: 3, status: "completed" }), game("b", { playtimeH: 1, notes: "backup" })]),
    );
    expect(merged.games.find((g) => g.id === "a")?.status).toBe("playing");
    expect(merged.games.find((g) => g.id === "b")?.notes).toBe("backup");
  });
  it("joins sessions without duplicating the same start, newest first", () => {
    const s1 = session("a", "2026-12-01T10:00:00Z"), s2 = session("a", "2026-12-05T10:00:00Z");
    const merged = mergeBackup(data([], [s1]), data([], [s1, s2]));
    expect(merged.sessions).toEqual([s2, s1]);
  });
  it("joins price alerts and settings, the backup winning on the same key", () => {
    const merged = mergeBackup(
      { ...data([]), priceTargets: { x: { target: 10 } as never }, settings: { romsDir: "C:/a", emulatorsDir: "C:/e" } },
      { ...data([]), priceTargets: { y: { target: 5 } as never }, settings: { romsDir: "D:/b" } },
    );
    expect(Object.keys(merged.priceTargets ?? {}).sort()).toEqual(["x", "y"]);
    expect(merged.settings).toEqual({ romsDir: "D:/b", emulatorsDir: "C:/e" });
  });

  it("joins scans by recency and keeps incoming ones when the current list is at the cap", () => {
    const scan = (id: string, day: number) => ({ id, kind: "roms" as const, name: id, at: new Date(Date.UTC(2026, 0, day)).toISOString(), added: 0, linked: 0 });
    const current = Array.from({ length: MAX_SCANS }, (_, i) => scan(`c${i}`, i + 1));
    const merged = mergeBackup({ ...data([]), scans: current }, { ...data([]), scans: [scan("new", 100)] });
    expect(merged.scans).toHaveLength(MAX_SCANS);
    expect(merged.scans[0]?.id).toBe("new");
    expect(merged.scans.some((s) => s.id === "c0")).toBe(false);
  });
});
