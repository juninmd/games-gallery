import { describe, expect, it } from "vitest";
import { COLUMN_PAGE, visibleCards } from "./boardColumn";
import type { GameGroup } from "./duplicates";
import type { Game } from "./types";

const group = (n: number): GameGroup => {
  const game: Game = { id: `g${n}`, title: `Jogo ${n}`, platformId: "pc", providerId: "steam", year: 0, genres: [], status: "backlog", owned: true, installed: false, playtimeH: 0 };
  return { primary: game, members: [game] };
};
const column = Array.from({ length: 5000 }, (_, i) => group(i));
const ids = (list: GameGroup[]) => list.map((x) => x.primary.id);

describe("visibleCards", () => {
  it("mounts one page of a huge column and grows with the limit", () => {
    expect(visibleCards(column, COLUMN_PAGE)).toHaveLength(COLUMN_PAGE);
    expect(visibleCards(column, COLUMN_PAGE * 2)).toHaveLength(COLUMN_PAGE * 2);
  });

  it("returns a short column untouched", () => {
    const short = column.slice(0, 3);
    expect(visibleCards(short, COLUMN_PAGE, "g1")).toBe(short);
  });

  it("keeps the card that was just moved, once, even past the slice", () => {
    expect(ids(visibleCards(column, 2, "g4000"))).toEqual(["g0", "g1", "g4000"]);
    expect(ids(visibleCards(column, 2, "g1"))).toEqual(["g0", "g1"]);
    expect(ids(visibleCards(column, 2, "gone"))).toEqual(["g0", "g1"]);
  });
});
