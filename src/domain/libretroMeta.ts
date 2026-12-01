import { CRC32 } from "./dat";
import type { Game } from "./types";

/** libretro-database "metadat" fields this app fills; one clrmamepro file per field and system. */
export const META_FIELDS = ["genre", "releaseyear"] as const;
export type MetaField = (typeof META_FIELDS)[number];
/** CRC32 -> value of one field. */
export type MetaIndex = Map<string, string>;

const MAX_ENTRIES = 200_000;
const GENRE_PT = new Map<string, string>(Object.entries({
  "Action": "Ação", "Adventure": "Aventura", "Sports": "Esportes", "Role-playing (RPG)": "RPG",
  "Platform": "Plataforma", "Strategy": "Estratégia", "Racing": "Corrida", "Puzzle": "Quebra-cabeça",
  "Board": "Tabuleiro", "Shooter": "Tiro", "Fighting": "Luta", "Beat'em Up": "Beat 'em up",
  "Simulation": "Simulação", "Shoot'em Up": "Shoot 'em up", "Educational": "Educativo",
  "Card": "Cartas", "Music / Dancing": "Música",
}));

/** Clean-room URL of one metadat file; the system name comes from our own table, never from input. */
export const metaUrl = (field: MetaField, system: string) =>
  `https://raw.githubusercontent.com/libretro/libretro-database/master/metadat/${field}/${encodeURIComponent(system)}.dat`;

/**
 * Reads `game ( ... <field> "value" ... rom ( crc XXXXXXXX ) )` blocks by pattern: no evaluation,
 * bounded entry count, first value per CRC wins.
 */
export function parseMetadat(text: string, field: MetaField): MetaIndex {
  const index: MetaIndex = new Map();
  const value = new RegExp(`^\\s*${field}\\s+"([^"]{1,80})"`, "m");
  for (const block of text.split(/^game \(/m)) {
    if (index.size >= MAX_ENTRIES) break;
    const v = value.exec(block)?.[1]?.trim();
    if (!v) continue;
    for (const m of block.matchAll(/\bcrc\s+([0-9A-Fa-f]{8})\b/g)) {
      const crc = (m[1] ?? "").toUpperCase();
      if (CRC32.test(crc) && !index.has(crc)) index.set(crc, v);
    }
  }
  return index;
}

/** Only fills what the user (or a store) left empty: a known year or genre is never overwritten. */
export function metaPatch(game: Game, meta: Partial<Record<MetaField, MetaIndex>>): Partial<Game> | null {
  const crc = game.romCrc32;
  if (!crc) return null;
  const patch: Partial<Game> = {};
  const year = Number(meta.releaseyear?.get(crc));
  if (!game.year && Number.isInteger(year) && year >= 1970 && year <= 2100) patch.year = year;
  const genre = meta.genre?.get(crc);
  if (!game.genres.length && genre) patch.genres = [GENRE_PT.get(genre) ?? genre];
  return Object.keys(patch).length ? patch : null;
}
