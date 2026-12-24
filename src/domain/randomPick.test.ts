import { describe, expect, it } from "vitest";
import { EMPTY_FILTER } from "./filter";
import { game } from "./gameFactory";
import { pickRandomGame } from "./randomPick";

const a = game("pc", "steam", "Alpha", 2020, "Ação", { s: "backlog" });
const b = game("pc", "gog", "Beta", 2021, "RPG", { s: "playing" });
const c = game("ps1", "roms", "Gamma", 1997, "RPG", { s: "wishlist" });
const games = [a, b, c];

describe("pickRandomGame", () => {
  it("maps the random value across the candidate list", () => {
    expect(pickRandomGame(games, EMPTY_FILTER, () => 0)?.id).toBe(a.id);
    expect(pickRandomGame(games, EMPTY_FILTER, () => 0.999)?.id).toBe(b.id);
  });

  it("respects the active filters and query", () => {
    expect(pickRandomGame(games, { ...EMPTY_FILTER, providerIds: ["gog"] }, () => 0)?.id).toBe(b.id);
    expect(pickRandomGame(games, { ...EMPTY_FILTER, query: "alpha" }, () => 0)?.id).toBe(a.id);
    expect(pickRandomGame(games, { ...EMPTY_FILTER, platformId: "snes" }, () => 0)).toBeNull();
  });

  it("prefers owned games over wishlist copies", () => {
    expect(pickRandomGame(games, EMPTY_FILTER, () => 0.999)?.id).not.toBe(c.id);
  });

  it("falls back to wishlist when it is the only match", () => {
    expect(pickRandomGame(games, { ...EMPTY_FILTER, status: "wishlist" }, () => 0)?.id).toBe(c.id);
  });

  it("does not repeat the game open in the drawer when another candidate exists", () => {
    expect(pickRandomGame(games, EMPTY_FILTER, () => 0, a.id)?.id).toBe(b.id);
    expect(pickRandomGame([a], EMPTY_FILTER, () => 0, a.id)?.id).toBe(a.id);
  });

  it("returns null for an empty library or no matches", () => {
    expect(pickRandomGame([], EMPTY_FILTER, () => 0)).toBeNull();
    expect(pickRandomGame(games, { ...EMPTY_FILTER, query: "missing" }, () => 0)).toBeNull();
  });
});
