import { gameMatcher, type GameFilter } from "./filter";
import type { Game } from "./types";

/**
 * Picks a game for when the player cannot decide. `random` is injected for deterministic tests.
 * Prefers owned copies (wishlist only when nothing owned matches) and skips the game already open
 * when another candidate exists, so picking again always moves on.
 */
export function pickRandomGame(
  games: readonly Game[],
  filter: GameFilter,
  random: () => number = Math.random,
  excludeId?: string | null,
): Game | null {
  const matches = games.filter(gameMatcher(filter));
  if (!matches.length) return null;
  const owned = matches.filter((g) => g.owned);
  const pool = owned.length ? owned : matches;
  const fresh = pool.length > 1 && excludeId ? pool.filter((g) => g.id !== excludeId) : pool;
  const candidates = fresh.length ? fresh : pool;
  const index = Math.min(candidates.length - 1, Math.max(0, Math.floor(random() * candidates.length)));
  return candidates[index] ?? null;
}
