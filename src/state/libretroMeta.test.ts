import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { game } from "../domain/gameFactory";

let fill: typeof import("./libretroMeta").fillRomMetadata;
let useLibrary: typeof import("./library").useLibrary;

beforeAll(async () => {
  const storage = { getItem: vi.fn(() => null), setItem: vi.fn(), removeItem: vi.fn() };
  vi.stubGlobal("localStorage", storage);
  vi.stubGlobal("window", { localStorage: storage });
  ({ fillRomMetadata: fill } = await import("./libretroMeta"));
  ({ useLibrary } = await import("./library"));
});

afterAll(() => vi.unstubAllGlobals());

const dat = (field: string, value: string) => `game (\n\tcomment "x"\n\t${field} "${value}"\n\trom ( crc 2D206BF7 )\n)\n`;

describe("filling ROM metadata from libretro-database", () => {
  it("downloads once per field and system with hashed ROMs, fills only empty fields, survives a failed field", async () => {
    const empty = { ...game("snes", "roms", "chrono", 0, ""), genres: [], romCrc32: "2D206BF7" };
    const known = { ...game("snes", "roms", "known", 1999, "Luta"), romCrc32: "2D206BF7" };
    const unhashed = { ...game("n64", "roms", "mario", 0, ""), genres: [] };
    [empty, known, unhashed].forEach((g) => { useLibrary.getState().addGame(g); });
    const fetchText = vi.fn(async (url: string) => {
      if (url.includes("/releaseyear/")) throw new Error("HTTP 404");
      return dat("genre", "Role-playing (RPG)");
    });
    expect(await fill(fetchText)).toEqual({ filled: 1, failed: 1 });
    expect(fetchText).toHaveBeenCalledTimes(2);
    expect(fetchText.mock.calls.every(([u]) => u.includes("Super%20Nintendo"))).toBe(true);
    const byId = (id: string) => useLibrary.getState().games.find((g) => g.id === id);
    expect(byId(empty.id)).toMatchObject({ year: 0, genres: ["RPG"] });
    expect(byId(known.id)).toMatchObject({ year: 1999, genres: ["Luta"] });
  });
});
