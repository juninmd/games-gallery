import { create } from "zustand";
import { persist } from "zustand/middleware";
import { type VaultName, vaultAvailable, vaultDelete, vaultGet, vaultSet } from "../platform/vault";

/**
 * API keys (Steam Web API, RAWG) are kept in memory and in the OS credential store (Windows
 * Credential Manager, Keychain, Secret Service). They are never written to localStorage; only the
 * SteamID64 (public) and the reviews switch are persisted there. In the browser (dev) there is no
 * vault, so keys last for the session only.
 */
interface SecretsState {
  rawgKey: string;
  /** SteamGridDB API key (covers). */
  sgdbKey: string;
  /** Not a secret: whether the public Steam review score is queried (it needs no key). */
  steamReviews: boolean;
  steamId: string;
  steamKey: string;
  /** Steam store access token (JWT, ~24h): only needed for the Steam Families shared library. */
  steamToken: string;
  /** RetroAchievements username (public, persisted) and Web API key (vault only). */
  raUser: string;
  raKey: string;
  hydrated: boolean;
  setRawgKey: (key: string) => Promise<void>;
  setSgdbKey: (key: string) => Promise<void>;
  setSteamReviews: (on: boolean) => void;
  setSteam: (patch: { steamId?: string; steamKey?: string }) => Promise<void>;
  setSteamToken: (token: string) => Promise<void>;
  setRetroAchievements: (patch: { raUser?: string; raKey?: string }) => Promise<void>;
  /** Loads keys from the vault and moves any legacy plaintext keys into it. Call once at boot. */
  hydrate: () => Promise<void>;
  clear: () => Promise<void>;
}

const clean = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");

async function store(name: VaultName, value: string): Promise<void> {
  if (!vaultAvailable()) return;
  if (value) await vaultSet(name, value);
  else await vaultDelete(name);
}

export const useSecrets = create<SecretsState>()(
  persist(
    (set, get) => ({
      rawgKey: "",
      sgdbKey: "",
      steamReviews: true,
      steamId: "",
      steamKey: "",
      steamToken: "",
      raUser: "",
      raKey: "",
      hydrated: false,
      setRawgKey: async (key) => {
        const rawgKey = key.trim();
        set({ rawgKey });
        await store("rawgKey", rawgKey);
      },
      setSgdbKey: async (key) => {
        const sgdbKey = key.trim();
        set({ sgdbKey });
        await store("sgdbKey", sgdbKey);
      },
      setSteamReviews: (steamReviews) => set({ steamReviews }),
      setSteam: async (patch) => {
        const steamKey = patch.steamKey === undefined ? get().steamKey : patch.steamKey.trim();
        set((s) => ({ steamId: patch.steamId === undefined ? s.steamId : patch.steamId.trim(), steamKey }));
        if (patch.steamKey !== undefined) await store("steamKey", steamKey);
      },
      setSteamToken: async (token) => {
        const steamToken = token.trim();
        set({ steamToken });
        await store("steamToken", steamToken);
      },
      setRetroAchievements: async (patch) => {
        const raKey = patch.raKey === undefined ? get().raKey : patch.raKey.trim();
        set((s) => ({ raUser: patch.raUser === undefined ? s.raUser : patch.raUser.trim(), raKey }));
        if (patch.raKey !== undefined) await store("raKey", raKey);
      },
      hydrate: async () => {
        if (get().hydrated) return;
        if (!vaultAvailable()) {
          set({ hydrated: true });
          return;
        }
        try {
          // Legacy profiles kept the keys in localStorage: move them (the persisted copy is scrubbed by partialize).
          const { rawgKey: legacyRawg, steamKey: legacySteam } = get();
          if (legacyRawg) await vaultSet("rawgKey", legacyRawg);
          if (legacySteam) await vaultSet("steamKey", legacySteam);
          const [rawgKey, steamKey, sgdbKey, steamToken, raKey] = await Promise.all([vaultGet("rawgKey"), vaultGet("steamKey"), vaultGet("sgdbKey"), vaultGet("steamToken"), vaultGet("raKey")]);
          set({ rawgKey: rawgKey ?? "", steamKey: steamKey ?? "", sgdbKey: sgdbKey ?? "", steamToken: steamToken ?? "", raKey: raKey ?? "", hydrated: true });
        } catch {
          // Vault unreachable: keep what is in memory, retry on the next boot.
          set({ hydrated: true });
        }
      },
      clear: async () => {
        set({ rawgKey: "", sgdbKey: "", steamId: "", steamKey: "", steamToken: "", raUser: "", raKey: "", steamReviews: true });
        if (vaultAvailable()) await Promise.allSettled([vaultDelete("rawgKey"), vaultDelete("steamKey"), vaultDelete("sgdbKey"), vaultDelete("steamToken"), vaultDelete("raKey")]);
      },
    }),
    {
      name: "games-gallery:secrets:v1",
      version: 1,
      // Keys are deliberately absent: persisting them is what this module exists to prevent.
      partialize: ({ steamReviews, steamId, raUser }) => ({ steamReviews, steamId, raUser }),
      merge: (persisted, current) => {
        const state = (typeof persisted === "object" && persisted !== null ? persisted : {}) as Record<string, unknown>;
        return {
          ...current,
          // Legacy plaintext keys are read once into memory; hydrate() moves them to the vault.
          rawgKey: clean(state["rawgKey"], 64),
          steamKey: clean(state["steamKey"], 40),
          steamReviews: state["steamReviews"] !== false,
          steamId: clean(state["steamId"], 20),
          raUser: clean(state["raUser"], 32),
        };
      },
    },
  ),
);
