import { META_FIELDS, metaPatch, metaUrl, parseMetadat, type MetaField, type MetaIndex } from "../domain/libretroMeta";
import { LIBRETRO_SYSTEM } from "../domain/scan/platformMap";
import { httpGetText } from "../platform/http";
import { useLibrary } from "./library";

type Fetch = (url: string) => Promise<string>;

/**
 * Fills empty year/genre of hashed ROMs from libretro-database (CC BY-SA 4.0), matched by CRC32.
 * One download per field and system that has hashed ROMs; a failing system is skipped, not fatal.
 */
export async function fillRomMetadata(fetchText: Fetch = httpGetText): Promise<{ filled: number; failed: number }> {
  const needs = useLibrary.getState().games.filter((g) => g.romCrc32 && (!g.year || !g.genres.length));
  const systems = [...new Set(needs.map((g) => g.platformId))].filter((p) => LIBRETRO_SYSTEM[p]);
  const out = { filled: 0, failed: 0 };
  for (const platformId of systems) {
    const meta: Partial<Record<MetaField, MetaIndex>> = {};
    for (const field of META_FIELDS) {
      try {
        meta[field] = parseMetadat(await fetchText(metaUrl(field, LIBRETRO_SYSTEM[platformId]!)), field);
      } catch {
        out.failed++;
      }
    }
    for (const g of needs.filter((x) => x.platformId === platformId)) {
      const patch = metaPatch(g, meta);
      if (patch) { useLibrary.getState().patchGame(g.id, patch); out.filled++; }
    }
  }
  return out;
}
