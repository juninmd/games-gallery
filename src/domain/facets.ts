import type { Facet } from "@juninmd/sonido";
import type { Game } from "./types";

/**
 * Groups games by the keys each one has, biggest group first; `label` names a key, `color` paints
 * its swatch when no game in it has a cover. The thumbnail is the most played game's cover.
 */
export function facetsBy(
  games: readonly Game[],
  keysOf: (g: Game) => readonly string[],
  label: (key: string) => string,
  color?: (key: string) => string | undefined,
): Facet[] {
  const acc = new Map<string, { count: number; best?: Game }>();
  for (const g of games) {
    for (const key of new Set(keysOf(g))) {
      const row = acc.get(key) ?? { count: 0 };
      row.count += 1;
      if (g.coverUrl && (!row.best || g.playtimeH > row.best.playtimeH)) row.best = g;
      acc.set(key, row);
    }
  }
  return [...acc]
    .map(([id, { count, best }]) => ({ id, label: label(id), count, thumb: best?.coverUrl, color: color?.(id) }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "pt-BR"));
}
