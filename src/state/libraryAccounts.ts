import { plural } from "../domain/plural";
import { combineDetections, mergeDetections } from "../domain/detect";
import { planStoreImport } from "../domain/scan/plan";
import type { ProviderDetection } from "../domain/types";
import { importAmazonAccount } from "../platform/amazonAccount";
import { importEpicAccount } from "../platform/epicAccount";
import { detectLibraries, nativeAvailable, windowLoginLibrary } from "../platform/native";
import { fetchOwnedGames, isValidSteamId, isValidSteamKey } from "../platform/steamApi";
import { fetchFamilySharedGames, isValidSteamToken, tagFamilyGames } from "../platform/steamFamily";
import type { LibraryState } from "./library";
import { useSecrets } from "./secrets";
import { useTasks } from "./tasks";
import { useUi } from "./ui";
import { errorText } from "../domain/guards";

type Set = (fn: (s: LibraryState) => Partial<LibraryState>) => void;
type Get = () => LibraryState;

const toast = (msg: string) => useUi.getState().toast(msg);

/** Store accounts read through their own APIs or login windows, merged with what is installed locally. */
export const accountActions = (set: Set, get: Get): Pick<LibraryState, "syncWindowLogin" | "syncAmazonAccount" | "syncEpicAccount" | "syncSteamApi"> => ({
  syncWindowLogin: async (store) => {
    const name = { battlenet: "Battle.net", ea: "EA app", ubisoft: "Ubisoft Connect" }[store];
    const key = `sync:${store}-account`;
    const tasks = useTasks.getState();
    tasks.start(key, `Entre na janela da ${name} para ler a biblioteca`);
    try {
      const remote = await windowLoginLibrary(store);
      const local = nativeAvailable() ? (await detectLibraries()).filter((d) => d.providerId === store) : [];
      const merged = combineDetections([...local, { providerId: store, source: `Conta ${name}`, available: true, games: remote }]);
      const games = merged.flatMap((d) => d.games);
      const items = planStoreImport(store, games, get().games).filter((i) => i.kind !== "same");
      if (items.length) get().importItems(items, { kind: "games", name: `Conta ${name}` });
      set((s) => ({ providers: { ...s.providers, [store]: { connected: true, lastSync: new Date().toISOString(), source: merged[0]?.source ?? `Conta ${name}` } } }));
      toast(`${name}: ${plural(games.length, "jogo", "jogos")} na conta (${plural(games.filter((g) => g.installed).length, "instalado", "instalados")}).`);
    } catch (e) {
      toast(`${name}: ${errorText(e)}`);
    } finally {
      useTasks.getState().done(key);
    }
  },
  syncAmazonAccount: async (pastedUrl, device) => {
    const key = "sync:amazon-account";
    const tasks = useTasks.getState();
    tasks.start(key, "Lendo a biblioteca da conta Amazon Games");
    try {
      const remote = await importAmazonAccount(pastedUrl, device, undefined, toast);
      tasks.update(key, { progress: 70, detail: `${plural(remote.length, "jogo", "jogos")} na conta` });
      const local = nativeAvailable() ? (await detectLibraries()).filter((d) => d.providerId === "amazon") : [];
      const merged = combineDetections([...local, { providerId: "amazon", source: "Conta Amazon Games", available: true, games: remote }]);
      const games = merged.flatMap((d) => d.games);
      const items = planStoreImport("amazon", games, get().games).filter((i) => i.kind !== "same");
      if (items.length) get().importItems(items, { kind: "games", name: "Conta Amazon Games" });
      set((s) => ({ providers: { ...s.providers, amazon: { connected: true, lastSync: new Date().toISOString(), source: merged[0]?.source ?? "Conta Amazon Games" } } }));
      toast(`Amazon Games: ${plural(games.length, "jogo", "jogos")} na conta (${plural(games.filter((g) => g.installed).length, "instalado", "instalados")}).`);
    } catch (e) {
      toast(`Amazon Games: ${errorText(e)}`);
    } finally {
      useTasks.getState().done(key);
    }
  },
  syncEpicAccount: async (code) => {
    const key = "sync:epic-account";
    const tasks = useTasks.getState();
    tasks.start(key, "Lendo a biblioteca da conta Epic");
    try {
      const remote = await importEpicAccount(code, (done, total) => tasks.update(key, { progress: Math.round((done / Math.max(total, 1)) * 90) }), undefined, toast);
      const local = nativeAvailable() ? (await detectLibraries()).filter((d) => d.providerId === "epic") : [];
      const merged = mergeDetections(local.flatMap((d) => d.games), remote);
      const items = planStoreImport("epic", merged, get().games).filter((i) => i.kind !== "same");
      if (items.length) get().importItems(items, { kind: "games", name: "Conta Epic" });
      set((s) => ({ providers: { ...s.providers, epic: { connected: true, lastSync: new Date().toISOString(), source: "Conta Epic + manifests .item" } } }));
      toast(`Epic: ${plural(merged.length, "jogo", "jogos")} na conta (${plural(merged.filter((g) => g.installed).length, "instalado", "instalados")}).`);
    } catch (e) {
      toast(`Epic: ${errorText(e)}`);
    } finally {
      useTasks.getState().done(key);
    }
  },
  syncSteamApi: async () => {
    const { steamId, steamKey, steamToken } = useSecrets.getState();
    if (!isValidSteamId(steamId) || !isValidSteamKey(steamKey)) {
      toast("Informe o SteamID64 e a chave da Steam Web API em Conexões.");
      return;
    }
    const key = "sync:steam-api";
    const tasks = useTasks.getState();
    tasks.start(key, "Sincronizando Steam Web API");
    try {
      const remote = await fetchOwnedGames(steamId, steamKey);
      tasks.update(key, { progress: 60, detail: `${plural(remote.length, "jogo", "jogos")} na conta` });
      const local = nativeAvailable() ? (await detectLibraries()).filter((d) => d.providerId === "steam") : [];
      const localGames = local.flatMap((d) => d.games);
      const owned = mergeDetections(localGames, remote);
      // Family sharing is optional and its token expires: a failure must not drop the owned sync.
      const ownedIds = new Set(owned.map((o) => o.storeId));
      const family = isValidSteamToken(steamToken)
        ? await fetchFamilySharedGames(steamId, steamToken).then((f) => f.filter((g) => !ownedIds.has(g.storeId)), (e) => { toast(`Família Steam: ${errorText(e)}`); return []; })
        : [];
      const merged = [...owned, ...family];
      const detection: ProviderDetection = {
        providerId: "steam",
        source: family.length ? "Steam Web API + Família Steam + appmanifest" : "Steam Web API + appmanifest",
        available: true,
        games: merged,
      };
      // The Web API lists the whole account: only the local manifests keep `installed` true.
      const items = planStoreImport("steam", detection.games, get().games).filter((i) => i.kind !== "same");
      if (items.length) get().importItems(items, { kind: "games", name: "Steam Web API" });
      if (family.length) set((s) => ({ games: tagFamilyGames(s.games, family) }));
      set((s) => ({
        providers: {
          ...s.providers,
          steam: { connected: true, lastSync: new Date().toISOString(), source: detection.source },
        },
      }));
      tasks.update(key, { progress: 100 });
      const familyNote = family.length ? `, ${family.length} da Família Steam` : "";
      toast(`Steam: ${plural(owned.length, "jogo", "jogos")} na conta (${plural(owned.filter((g) => g.installed).length, "instalado", "instalados")}${familyNote}).`);
    } catch (e) {
      toast(`Steam Web API: ${errorText(e)}`);
    } finally {
      useTasks.getState().done(key);
    }
  },
});
