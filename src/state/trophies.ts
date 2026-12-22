import { create } from "zustand";
import { plural } from "../domain/plural";
import type { AchievementSummary } from "../domain/achievements";
import { buildTrophyRoom, parseRaProgress, parseRaRecent, steamTrophies, type TrophyRoom } from "../domain/trophies";
import type { Game } from "../domain/types";
import { httpGetJson } from "../platform/http";
import { isValidRaKey, isValidRaUser, raProgressUrl, raRecentUrl } from "../platform/retroAchievements";
import { fetchSteamAchievements } from "../platform/steamAchievements";
import { isValidSteamId, isValidSteamKey } from "../platform/steamApi";
import { useLibrary } from "./library";
import { useSecrets } from "./secrets";

/** Steam has no "all achievements" call: the most played games are read one by one, bounded. */
export const STEAM_TROPHY_GAMES = 30;
const CONCURRENCY = 4;

type Status = "idle" | "loading" | "done";

interface TrophiesState {
  status: Status;
  room: TrophyRoom | null;
  /** Per-source problems shown next to the room (never the key itself). */
  errors: { steam?: string; ra?: string };
  load: () => Promise<void>;
}

const steamCandidates = (games: Game[]) =>
  games.filter((g) => g.providerId === "steam" && g.owned && /^\d{1,10}$/.test(g.storeId ?? ""))
    .sort((a, b) => b.playtimeH - a.playtimeH)
    .slice(0, STEAM_TROPHY_GAMES);

async function loadSteam(steamId: string, steamKey: string) {
  const queue = steamCandidates(useLibrary.getState().games);
  const rows: { gameId: string; title: string; summary: AchievementSummary }[] = [];
  let failed = 0;
  const worker = async () => {
    for (let g = queue.shift(); g; g = queue.shift()) {
      try {
        const summary = await fetchSteamAchievements(g.storeId!, steamId, steamKey);
        if (summary) rows.push({ gameId: g.id, title: g.title, summary });
      } catch {
        failed++;
      }
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  return { ...steamTrophies(rows), failed };
}

async function loadRa(user: string, key: string) {
  const [progress, recent] = await Promise.all([httpGetJson(raProgressUrl(user, key)), httpGetJson(raRecentUrl(user, key))]);
  return { games: parseRaProgress(progress), recent: parseRaRecent(recent) };
}

export const useTrophies = create<TrophiesState>()((set, get) => ({
  status: "idle",
  room: null,
  errors: {},
  load: async () => {
    if (get().status === "loading") return;
    set({ status: "loading" });
    const { steamId, steamKey, raUser, raKey } = useSecrets.getState();
    const errors: TrophiesState["errors"] = {};
    const [steam, ra] = await Promise.all([
      isValidSteamId(steamId) && isValidSteamKey(steamKey) ? loadSteam(steamId, steamKey) : null,
      isValidRaUser(raUser) && isValidRaKey(raKey)
        ? loadRa(raUser, raKey).catch(() => { errors.ra = "Não foi possível ler o RetroAchievements. Confira o usuário e a chave em Conexões."; return null; })
        : null,
    ]);
    if (steam?.failed) errors.steam = `${plural(steam.failed, "jogo da Steam não respondeu", "jogos da Steam não responderam")}. Deixe “Detalhes dos jogos” como público.`;
    const room = buildTrophyRoom([...(steam?.games ?? []), ...(ra?.games ?? [])], [...(steam?.recent ?? []), ...(ra?.recent ?? [])]);
    set({ status: "done", room, errors });
  },
}));
