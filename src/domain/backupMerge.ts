import { MAX_SCANS, type BackupData } from "./backup";
import { MAX_SESSIONS, type PlaySession } from "./sessions";
import type { Game } from "./types";

export type RestoreMode = "merge" | "replace";

/** What restoring a backup would do to the current library, by game id. */
export interface BackupDiff {
  /** In the backup only. */
  added: Game[];
  /** In both, with different data; `next` is what the backup holds. */
  changed: { prev: Game; next: Game }[];
  /** In this library only: kept by a merge, deleted by a replace. */
  onlyHere: Game[];
  unchanged: number;
  /** Sessions in this library that the backup does not have (lost by a replace). */
  sessionsOnlyHere: number;
}

/** Key-order independent equality for plain JSON values (games come from different JSON sources). */
function sameJson(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ra = a as Record<string, unknown>, rb = b as Record<string, unknown>;
  const ka = Object.keys(ra).filter((k) => ra[k] !== undefined), kb = Object.keys(rb).filter((k) => rb[k] !== undefined);
  return ka.length === kb.length && ka.every((k) => sameJson(ra[k], rb[k]));
}

const sessionKey = (s: PlaySession) => `${s.gameId}\u0000${s.start}`;

export function diffBackup(current: Pick<BackupData, "games" | "sessions">, incoming: Pick<BackupData, "games" | "sessions">): BackupDiff {
  const byId = new Map(current.games.map((g) => [g.id, g]));
  const incomingIds = new Set<string>();
  const added: Game[] = [];
  const changed: BackupDiff["changed"] = [];
  let unchanged = 0;
  for (const next of incoming.games) {
    incomingIds.add(next.id);
    const prev = byId.get(next.id);
    if (!prev) added.push(next);
    else if (sameJson(prev, next)) unchanged++;
    else changed.push({ prev, next });
  }
  const backupSessions = new Set((incoming.sessions ?? []).map(sessionKey));
  // A backup without sessions keeps the current ones (restore never wipes what the file does not describe).
  const sessionsOnlyHere = incoming.sessions ? (current.sessions ?? []).filter((s) => !backupSessions.has(sessionKey(s))).length : 0;
  return { added, changed, onlyHere: current.games.filter((g) => !incomingIds.has(g.id)), unchanged, sessionsOnlyHere };
}

/** The copy that keeps more play: more hours wins; a tie takes the backup's copy. */
const keepPlayed = (prev: Game, next: Game) => (prev.playtimeH > next.playtimeH ? prev : next);

/**
 * Backup data that, restored over the current library, adds and updates without deleting: games only
 * in this library stay, conflicts keep the copy with more hours, sessions and scans are joined.
 */
export function mergeBackup(current: BackupData, incoming: BackupData): BackupData {
  const incomingById = new Map(incoming.games.map((g) => [g.id, g]));
  const currentIds = new Set(current.games.map((g) => g.id));
  const games = [
    ...current.games.map((g) => {
      const next = incomingById.get(g.id);
      return next ? keepPlayed(g, next) : g;
    }),
    ...incoming.games.filter((g) => !currentIds.has(g.id)),
  ];
  const sessionMap = new Map<string, PlaySession>();
  for (const s of [...(current.sessions ?? []), ...(incoming.sessions ?? [])]) if (!sessionMap.has(sessionKey(s))) sessionMap.set(sessionKey(s), s);
  const sessions = [...sessionMap.values()].sort((a, b) => b.start.localeCompare(a.start)).slice(0, MAX_SESSIONS);
  const scansById = new Map<string, BackupData["scans"][number]>();
  for (const s of [...current.scans, ...incoming.scans]) if (!scansById.has(s.id)) scansById.set(s.id, s);
  const scans = [...scansById.values()].sort((a, b) => b.at.localeCompare(a.at)).slice(0, MAX_SCANS);
  return {
    games,
    scans,
    providers: { ...current.providers, ...incoming.providers },
    emulators: { ...current.emulators, ...incoming.emulators },
    priceTargets: { ...current.priceTargets, ...incoming.priceTargets },
    sessions,
    savedViews: [...(current.savedViews ?? []), ...(incoming.savedViews ?? []).filter((v) => !current.savedViews?.some((c) => c.search === v.search))],
    settings: { ...current.settings, ...incoming.settings },
  };
}
