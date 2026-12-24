import type { GameGroup } from "./duplicates";

/** Cards a board column mounts at a time: a column with thousands of games would freeze the window. */
export const COLUMN_PAGE = 40;

/**
 * The slice of a column on screen. A game just moved here may sit past the slice; it is appended so
 * its card (and the keyboard focus that follows it) never vanishes.
 */
export function visibleCards(column: GameGroup[], limit: number, movedId?: string | null): GameGroup[] {
  if (column.length <= limit) return column;
  const shown = column.slice(0, limit);
  const moved = movedId ? column.findIndex((x) => x.primary.id === movedId) : -1;
  return moved >= limit ? [...shown, column[moved]!] : shown;
}
