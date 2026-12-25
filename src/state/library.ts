import { applyShared } from "../domain/duplicates";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { BackupData } from "../domain/backup";
import { combineDetections, detectionSummary, importItemsFrom, noLongerInstalled, uninstalledSummary } from "../domain/detect";
import { PROVIDER_BY_ID } from "../domain/providers";
import type { ImportItem } from "../domain/scan/plan";
import { applyImport } from "../domain/scan/plan";
import type { Game, ProviderState } from "../domain/types";
import { detectLibraries, nativeAvailable, type WindowLoginStore } from "../platform/native";
import type { AmazonDevice } from "../domain/amazonAccount";
import { openStore } from "../platform/runtime";
import { appStorage } from "../platform/stateStorage";
import { useTasks } from "./tasks";
import { useUi } from "./ui";
import { emulatorActions } from "./libraryEmulators";
import { psnActions } from "./libraryPsn";
import { accountActions } from "./libraryAccounts";
import { initialLibrary, mergeLibrary, migrateLibrary, type ScanRecord, type Settings } from "./libraryPersistence";
import { errorText } from "../domain/guards";
import { uninstallUriOf } from "../domain/uninstall";

export type { ProviderState } from "../domain/types";
export type { ScanRecord } from "./libraryPersistence";

export interface LibraryState {
  games: Game[];
  scans: ScanRecord[];
  providers: Record<string, ProviderState>;
  emulators: Record<string, boolean>;
  /** emulatorId -> absolute executable found on disk. */
  emulatorPaths: Record<string, string>;
  settings: Settings;
  patchGame: (id: string, patch: Partial<Game>) => void;
  addGame: (game: Game) => void;
  importItems: (items: ImportItem[], scan: Omit<ScanRecord, "id" | "at" | "added" | "linked">) => void;
  removeGame: (id: string) => void;
  /** Reads every launcher installed on this machine (or just one provider). */
  detect: (providerId?: string) => Promise<void>;
  /** Steam Web API: whole account, with playtime. */
  syncSteamApi: () => Promise<void>;
  syncEpicAccount: (code: string) => Promise<void>;
  syncAmazonAccount: (pastedUrl: string, device: AmazonDevice) => Promise<void>;
  syncWindowLogin: (store: WindowLoginStore) => Promise<void>;
  syncPsnAccount: (npsso: string) => Promise<void>;
  installGame: (id: string) => Promise<void>;
  uninstallGame: (id: string) => Promise<void>;
  installEmulator: (id: string) => Promise<void>;
  uninstallEmulator: (id: string) => Promise<void>;
  cancelEmulator: (id: string) => Promise<void>;
  /** Re-resolves every catalog executable on disk (source of truth for "installed"). */
  refreshEmulators: () => Promise<void>;
  setSettings: (patch: Partial<Settings>) => void;
  restore: (data: BackupData) => void;
  reset: () => void;
}

const toast = (msg: string) => useUi.getState().toast(msg);

export const useLibrary = create<LibraryState>()(
  persist(
    (set, get) => ({
      ...initialLibrary(),

      patchGame: (id, patch) => set((s) => ({ games: applyShared(s.games, id, patch) })),
      addGame: (game) => set((s) => ({ games: [game, ...s.games] })),
      importItems: (items, scan) => {
        set((s) => ({
          games: applyImport(s.games, items),
          scans: [
            { ...scan, id: `${Date.now()}`, at: new Date().toISOString(), added: items.filter((i) => i.kind === "new").length, linked: items.filter((i) => i.kind === "link").length },
            ...s.scans,
          ].slice(0, 10),
        }));
        // GameCube/Wii/3DS IDs for the GameTDB scans; lazy import avoids a state cycle.
        void import("./romSerial").then((m) => m.readRomSerialsSoon());
      },
      removeGame: (id) => set((s) => ({ games: s.games.filter((g) => g.id !== id) })),

      detect: async (providerId) => {
        if (!nativeAvailable()) {
          toast("A leitura de bibliotecas locais só funciona no app instalado.");
          return;
        }
        const key = `detect:${providerId ?? "all"}`;
        const tasks = useTasks.getState();
        tasks.start(key, providerId ? `Lendo ${PROVIDER_BY_ID[providerId]?.name ?? providerId}` : "Lendo bibliotecas instaladas");
        try {
          const detections = combineDetections((await detectLibraries()).filter((d) => !providerId || d.providerId === providerId));
          tasks.update(key, { progress: 55, detail: detections.map((d) => `${d.providerId}: ${d.games.length}`).join(" · ") });
          const plans = detections.map((d) => ({ detection: d, items: importItemsFrom(d, get().games) }));
          const items = plans.flatMap((p) => p.items);
          const gone = plans.flatMap((p) => noLongerInstalled(p.detection, p.items, get().games));
          const changed = items.filter((i) => i.kind !== "same");
          if (changed.length) {
            get().importItems(changed, {
              kind: "games",
              name: providerId ? `${PROVIDER_BY_ID[providerId]?.name ?? providerId} (detecção local)` : "Detecção local",
            });
          }
          const goneIds = new Set(gone.map((g) => g.id));
          set((s) => ({
            games: goneIds.size ? s.games.map((g) => (goneIds.has(g.id) ? { ...g, installed: false } : g)) : s.games,
            providers: {
              ...s.providers,
              ...Object.fromEntries(
                detections.map((d) => [d.providerId, { connected: d.available, lastSync: new Date().toISOString(), source: d.source, note: d.note } satisfies ProviderState]),
              ),
            },
          }));
          tasks.update(key, { progress: 100 });
          toast(detectionSummary(detections) + uninstalledSummary(gone));
        } catch (e) {
          toast(`Não foi possível ler as bibliotecas: ${errorText(e)}`);
        } finally {
          useTasks.getState().done(key);
        }
      },

      installGame: async (id) => {
        const game = get().games.find((g) => g.id === id);
        if (!game) return;
        const provider = PROVIDER_BY_ID[game.providerId];
        if (game.platformId !== "pc") {
          if (!game.romPath?.trim()) {
            toast("Defina o caminho da ROM/ISO na aba Jogar antes de preparar o jogo.");
            return;
          }
          get().patchGame(id, { installed: true });
          toast(`${game.title} pronto para jogar`);
          return;
        }
        const storeId = game.storeId ?? (game.steamAppId ? String(game.steamAppId) : undefined);
        if (!storeId) {
          toast("Este jogo não tem ID da loja; edite o jogo para preencher.");
          return;
        }
        if (!provider?.installUri) {
          toast(`${provider?.name ?? "A loja"} não tem link de instalação: abra o launcher dela.`);
          return;
        }
        const result = await openStore(provider.installUri.replace("{id}", storeId));
        toast(result.ok ? `Instalação aberta no ${provider.name}` : result.error);
      },

      uninstallGame: async (id) => {
        const game = get().games.find((g) => g.id === id);
        if (!game) return;
        const uri = uninstallUriOf(game);
        if (!uri) {
          get().patchGame(id, { installed: false });
          toast(`${game.title} marcado como não instalado`);
          return;
        }
        const result = await openStore(uri);
        toast(result.ok ? `Desinstalação aberta no ${PROVIDER_BY_ID[game.providerId]!.name}` : result.error);
      },

      ...emulatorActions(set, get),
      ...psnActions(set, get),
      ...accountActions(set, get),

      setSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),
      restore: (data) => {
        useTasks.getState().cancelAll();
        set((s) => ({
          games: data.games,
          scans: data.scans,
          providers: data.providers ?? s.providers,
          emulators: data.emulators ?? s.emulators,
          settings: { ...s.settings, ...data.settings },
        }));
        void get().refreshEmulators();
      },
      reset: () => {
        useTasks.getState().cancelAll();
        // Folders and emulators describe this computer, not the library being cleared.
        const { emulators, emulatorPaths, settings } = get();
        set({ ...initialLibrary(), emulators, emulatorPaths, settings });
      },
    }),
    {
      name: "games-gallery:v1",
      storage: appStorage(),
      version: 4,
      migrate: migrateLibrary,
      partialize: ({ games, scans, providers, emulators, emulatorPaths, settings }) => ({ games, scans, providers, emulators, emulatorPaths, settings }),
      merge: (persisted, current) => mergeLibrary(persisted, current),
    },
  ),
);

/** Runs once the saved library is loaded (immediately in the browser, after the disk read in the app). */
export function whenHydrated(run: () => void): void {
  if (useLibrary.persist.hasHydrated()) { run(); return; }
  const off = useLibrary.persist.onFinishHydration(() => { off(); run(); });
}
