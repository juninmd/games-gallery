// Fake library for README screenshots: invented games, no real account data, no network.
import { coverUrl } from "./covers.mjs";

// title, platform, provider, status, hours, genre, rating, installed
export const TITLES = [
  ["Hollow Depths", "pc", "steam", "playing", 42.5, "Aventura", 5, true], ["Neon Drift", "pc", "epic", "backlog", 3, "Corrida", 0, true],
  ["Skyforge Tales", "pc", "gog", "completed", 61, "RPG", 5, true], ["Pixel Quest", "snes", "roms", "completed", 18, "Plataforma", 4, true],
  ["Shadow Courier", "ps2", "roms", "playing", 12.5, "Ação", 4, true], ["Star Harbor", "pc", "steam", "backlog", 0, "Estratégia", 0, false],
  ["Ember Knights", "pc", "steam", "dropped", 4, "Ação", 2, false], ["Tidal Runner", "gba", "roms", "backlog", 0, "Plataforma", 0, true],
  ["Moonlit Archive", "pc", "gog", "playing", 7, "Puzzle", 4, true], ["Circuit Kart", "switch", "roms", "completed", 25, "Corrida", 5, true],
  ["Frost Bastion", "pc", "epic", "backlog", 1, "Estratégia", 0, true], ["Lantern Woods", "pc", "steam", "wishlist", 0, "Aventura", 0, false],
  ["Copper Orbit", "n64", "roms", "backlog", 0, "Puzzle", 0, true], ["Paper Bastille", "genesis", "roms", "completed", 9, "Ação", 3, true],
  ["Velvet Engine", "pc", "steam", "playing", 88, "RPG", 5, true], ["Quiet Signal", "pc", "epic", "wishlist", 0, "Aventura", 0, false],
  ["Golden Circus", "ps1", "roms", "completed", 31, "RPG", 4, true], ["Glass Summit", "pc", "gog", "backlog", 2, "Plataforma", 0, false],
];
const DAY = 86_400_000;

export function fixture(now = Date.now()) {
  const games = TITLES.map(([title, platformId, providerId, status, playtimeH, genre, rating, installed], i) => ({
    id: `shot-${i}`, title, platformId, providerId, status, playtimeH, year: 1994 + ((i * 7) % 31), genres: [genre], coverUrl: coverUrl(i),
    owned: status !== "wishlist", installed, ...(rating ? { rating } : {}), ...(platformId === "pc" ? { storeId: String(1000 + i) } : {}), ...(i === 0 ? { tags: ["Coop"] } : {}),
    ...(installed && providerId === "roms" ? { romPath: `D:/ROMs/${platformId}/${title}.zip` } : {}),
  }));

  // A few weeks of sessions so the cards' mini charts have something to draw.
  const sessions = [];
  for (let d = 0; d < 14; d++) {
    for (const [i, every] of [[0, 1], [4, 2], [8, 3], [14, 2]]) {
      if (d % every === 0) sessions.push({ gameId: `shot-${i}`, start: new Date(now - d * DAY - 3_600_000).toISOString(), minutes: 30 + ((d * 37 + i * 11) % 120), kind: "exec" });
    }
  }
  return {
    "games-gallery:v1": JSON.stringify({ state: { games, scans: [], providers: {}, emulators: { duckstation: true, retroarch: true }, emulatorPaths: {}, settings: {} }, version: 4 }),
    "games-gallery:sessions:v1": JSON.stringify({ state: { sessions }, version: 1 }),
    "games-gallery:density": "comfortable",
  };
}
