import { parseAchievements, type AchievementSummary } from "../domain/achievements";
import { httpGetJson } from "./http";
import { achievementsUrl } from "./steamApi";

/** Per account + app, for the app's lifetime: the drawer and the trophy room share it. */
const cache = new Map<string, AchievementSummary | null>();
const keyOf = (appId: string, steamId: string) => `${steamId}:${appId}`;

export const cachedSteamAchievements = (appId: string, steamId: string) => cache.get(keyOf(appId, steamId));
export const hasSteamAchievements = (appId: string, steamId: string) => cache.has(keyOf(appId, steamId));

/** `null` = the game has no achievements (or the profile hides them). Throws on network errors. */
export async function fetchSteamAchievements(appId: string, steamId: string, steamKey: string): Promise<AchievementSummary | null> {
  const key = keyOf(appId, steamId);
  if (cache.has(key)) return cache.get(key)!;
  const data = parseAchievements(await httpGetJson(achievementsUrl(appId, steamId, steamKey)));
  cache.set(key, data);
  return data;
}
