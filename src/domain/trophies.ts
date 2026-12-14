import type { AchievementSummary } from "./achievements";

export type TrophySource = "steam" | "ra";

/** Progress in one game, from either source. */
export interface TrophyGame {
  source: TrophySource;
  title: string;
  /** Platform or console as the source names it. */
  system: string;
  unlocked: number;
  total: number;
  /** ISO date of the latest unlock, when known. */
  lastAt?: string;
  /** Library game id, when the entry is a game of this library. */
  gameId?: string;
}

export interface TrophyUnlock {
  source: TrophySource;
  name: string;
  game: string;
  at: string;
}

export interface TrophyRoom {
  unlocked: number;
  total: number;
  games: TrophyGame[];
  recent: TrophyUnlock[];
}

const MAX_TEXT = 300;
const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim().slice(0, MAX_TEXT) : undefined);
const count = (v: unknown) => (typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 100_000 ? v : undefined);
/** RA dates come as "2023-05-23 22:32:24" (UTC) or ISO with an offset. */
function isoDate(v: unknown): string | undefined {
  const s = text(v);
  if (!s) return undefined;
  const ms = Date.parse(/[zZ]|[+-]\d\d:\d\d$/.test(s) ? s.replace(" ", "T") : `${s.replace(" ", "T")}Z`);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : undefined;
}

/** `API_GetUserCompletionProgress` → games with at least one achievement. */
export function parseRaProgress(json: unknown): TrophyGame[] {
  const results = (json as { Results?: unknown } | null)?.Results;
  if (!Array.isArray(results)) return [];
  return results.slice(0, 500).flatMap((r): TrophyGame[] => {
    const row = (r ?? {}) as Record<string, unknown>;
    const title = text(row["Title"]), total = count(row["MaxPossible"]);
    const unlocked = Math.max(count(row["NumAwarded"]) ?? 0, count(row["NumAwardedHardcore"]) ?? 0);
    if (!title || !total) return [];
    return [{ source: "ra", title, system: text(row["ConsoleName"]) ?? "", unlocked: Math.min(unlocked, total), total, lastAt: isoDate(row["MostRecentAwardedDate"]) }];
  });
}

/** `API_GetUserRecentAchievements` → unlocks, newest first. */
export function parseRaRecent(json: unknown): TrophyUnlock[] {
  if (!Array.isArray(json)) return [];
  return json.slice(0, 500).flatMap((r): TrophyUnlock[] => {
    const row = (r ?? {}) as Record<string, unknown>;
    const name = text(row["Title"]), game = text(row["GameTitle"]), at = isoDate(row["Date"]);
    return name && game && at ? [{ source: "ra", name, game, at }] : [];
  });
}

/** Steam summaries already fetched per game (achievements.ts) as trophy entries. */
export function steamTrophies(rows: { gameId: string; title: string; summary: AchievementSummary }[]): { games: TrophyGame[]; recent: TrophyUnlock[] } {
  return {
    games: rows.map(({ gameId, title, summary }) => ({ source: "steam", title, system: "PC", unlocked: summary.unlocked, total: summary.total, lastAt: summary.recent[0]?.unlockedAt, gameId })),
    recent: rows.flatMap(({ title, summary }) => summary.recent.map((a) => ({ source: "steam" as const, name: a.name, game: title, at: a.unlockedAt }))),
  };
}

/** One room: totals, games by latest unlock (then progress), unlocks newest first. */
export function buildTrophyRoom(games: TrophyGame[], recent: TrophyUnlock[], recentLimit = 20): TrophyRoom {
  const sorted = [...games].sort((a, b) => (b.lastAt ?? "").localeCompare(a.lastAt ?? "") || b.unlocked / b.total - a.unlocked / a.total || a.title.localeCompare(b.title));
  return {
    unlocked: games.reduce((n, g) => n + g.unlocked, 0),
    total: games.reduce((n, g) => n + g.total, 0),
    games: sorted,
    recent: [...recent].sort((a, b) => b.at.localeCompare(a.at)).slice(0, recentLimit),
  };
}
