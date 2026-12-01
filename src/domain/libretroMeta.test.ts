import { describe, expect, it } from "vitest";
import { game } from "./gameFactory";
import { metaPatch, metaUrl, parseMetadat } from "./libretroMeta";

const DAT = `clrmamepro (
\tname "Nintendo - Super Nintendo Entertainment System"
)

game (
\tcomment "Super Mario World (USA)"
\tgenre "Platform"
\trom ( crc b19ed489 )
)

game (
\tcomment "Dup (Europe)"
\tgenre "Action"
\trom ( crc B19ED489 )
)

game (
\tcomment "No genre"
\trom ( crc 11111111 )
)
`;

describe("parseMetadat", () => {
  it("indexes the field by uppercase CRC and keeps the first value", () => {
    const idx = parseMetadat(DAT, "genre");
    expect(idx.get("B19ED489")).toBe("Platform");
    expect(idx.has("11111111")).toBe(false);
    expect(idx.size).toBe(1);
  });

  it("returns an empty index for junk", () => {
    expect(parseMetadat("<html>rate limited</html>", "genre").size).toBe(0);
    expect(parseMetadat("", "releaseyear").size).toBe(0);
  });
});

describe("metaPatch", () => {
  const meta = { genre: new Map([["B19ED489", "Platform"]]), releaseyear: new Map([["B19ED489", "1990"], ["22222222", "19x"]]) };
  const rom = (o: Parameters<typeof game>[5] = {}, year = 0, genre?: string) =>
    ({ ...game("snes", "roms", "smw", year, genre ?? "x", o), genres: genre ? [genre] : [] });

  it("fills an empty year and genre, translating the genre", () => {
    expect(metaPatch({ ...rom(), romCrc32: "B19ED489" }, meta)).toEqual({ year: 1990, genres: ["Plataforma"] });
  });

  it("never overwrites what the game already has", () => {
    expect(metaPatch({ ...rom({}, 1991, "Ação"), romCrc32: "B19ED489" }, meta)).toBeNull();
  });

  it("ignores unhashed games and malformed years", () => {
    expect(metaPatch(rom(), meta)).toBeNull();
    expect(metaPatch({ ...rom(), romCrc32: "22222222" }, meta)).toBeNull();
  });
});

describe("metaUrl", () => {
  it("encodes the system name into one path segment", () => {
    expect(metaUrl("genre", "Nintendo - Super Nintendo Entertainment System")).toBe(
      "https://raw.githubusercontent.com/libretro/libretro-database/master/metadat/genre/Nintendo%20-%20Super%20Nintendo%20Entertainment%20System.dat",
    );
  });
});

describe("genre translation", () => {
  it("does not resolve inherited object members from remote text", () => {
    const meta = { genre: new Map([["B19ED489", "constructor"]]) };
    expect(metaPatch({ ...game("snes", "roms", "x", 1990, ""), genres: [], romCrc32: "B19ED489" }, meta)).toEqual({ genres: ["constructor"] });
  });
});
