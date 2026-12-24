import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { game } from "../domain/gameFactory";
import type { Game } from "../domain/types";

/** What the Rust command `detect_libraries` answers; everything above it is the real code. */
let raw: unknown[] = [];
let useLibrary: typeof import("./library").useLibrary;
let useUi: typeof import("./ui").useUi;

beforeAll(async () => {
  const storage = { getItem: vi.fn(() => null), setItem: vi.fn(), removeItem: vi.fn() };
  const invoke = async (cmd: string) => (cmd === "detect_libraries" ? raw : null);
  vi.stubGlobal("localStorage", storage);
  vi.stubGlobal("window", { localStorage: storage, __TAURI_INTERNALS__: { invoke } });
  ({ useLibrary } = await import("./library"));
  ({ useUi } = await import("./ui"));
});
afterAll(() => vi.unstubAllGlobals());

const steam = (title: string, store: number) => game("pc", "steam", title, 2020, "", { store, i: true });
const found = (storeId: string, title: string) => ({ storeId, title, installed: true, sizeGb: null, installPath: null, playtimeH: null });
const source = (providerId: string, games: unknown[], available = true) => ({ providerId, source: "s", available, note: available ? null : "ausente", games });
const installed = () => Object.fromEntries(useLibrary.getState().games.map((g) => [g.title, g.installed]));
const start = (games: Game[]) => useLibrary.setState({ games, scans: [], providers: {} });

beforeEach(() => useUi.setState({ toasts: [] }));

describe("detecting again after a game was uninstalled in its store", () => {
  it("clears the installed mark, keeps the user's data and says which game", async () => {
    start([{ ...steam("Fica", 10), playtimeH: 4 }, { ...steam("Saiu", 20), playtimeH: 9, status: "completed", rating: 5 }]);
    raw = [source("steam", [found("10", "Fica")])];
    await useLibrary.getState().detect();
    expect(installed()).toEqual({ Fica: true, Saiu: false });
    expect(useLibrary.getState().games.find((g) => g.title === "Saiu")).toMatchObject({ owned: true, playtimeH: 9, status: "completed", rating: 5 });
    expect(useLibrary.getState().scans).toEqual([]);
    expect(useUi.getState().toasts.at(-1)?.msg).toBe("1 jogo encontrado: Steam (1). 1 jogo não está mais instalado: Saiu.");
  });

  it("marks it installed again when the store lists it again", async () => {
    start([steam("Volta", 20)]);
    raw = [source("steam", [])];
    await useLibrary.getState().detect();
    expect(installed()).toEqual({ Volta: false });
    raw = [source("steam", [found("20", "Volta")])];
    await useLibrary.getState().detect();
    expect(installed()).toEqual({ Volta: true });
  });

  it("leaves other stores, consoles, hand-typed games and games matched by title alone", async () => {
    start([
      game("pc", "gog", "Outra loja", 2020, "", { store: 1, i: true }),
      game("snes", "roms", "ROM", 1995, "", { i: true, rom: "/roms/a.sfc" }),
      game("pc", "ubisoft", "Sem ID", 2020, "", { i: true }),
      // The account gave this one another id than the local registry.
      game("pc", "ubisoft", "Pelo título", 2020, "", { store: "conta-uuid", i: true }),
    ]);
    raw = [source("ubisoft", [found("55", "Pelo Título")]), source("gog", [], false)];
    await useLibrary.getState().detect();
    expect(installed()).toEqual({ "Outra loja": true, ROM: true, "Sem ID": true, "Pelo título": true });
  });

  it("detecting one store never touches the others", async () => {
    start([steam("Steam", 20), game("pc", "gog", "GOG", 2020, "", { store: 1, i: true })]);
    raw = [source("steam", []), source("gog", [])];
    await useLibrary.getState().detect("gog");
    expect(installed()).toEqual({ Steam: true, GOG: false });
  });
});
