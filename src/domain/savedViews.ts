/** A named library filter, stored as the same query string the URL uses (filterUrl.ts). */
export interface SavedView {
  id: string;
  name: string;
  search: string;
}

export const MAX_SAVED_VIEWS = 30;
export const MAX_VIEW_NAME = 40;
const MAX_SEARCH = 600;

const validSearch = (s: unknown): s is string => typeof s === "string" && s.length <= MAX_SEARCH && (s === "" || s.startsWith("?"));

/** Adds a view, or renames the one that already saves the same filter; newest first, bounded. */
export function saveView(list: SavedView[], name: string, search: string, id: string): SavedView[] {
  const clean = name.trim().slice(0, MAX_VIEW_NAME);
  if (!clean || !validSearch(search)) return list;
  const rest = list.filter((v) => v.search !== search);
  const prev = list.find((v) => v.search === search);
  return [{ id: prev?.id ?? id, name: clean, search }, ...rest].slice(0, MAX_SAVED_VIEWS);
}

export const removeView = (list: SavedView[], id: string) => list.filter((v) => v.id !== id);

/** Rebuilds the list from untrusted data (disk or backup). */
export function sanitizeSavedViews(raw: unknown): SavedView[] {
  if (!Array.isArray(raw)) return [];
  const ids = new Set<string>();
  return raw.slice(0, MAX_SAVED_VIEWS).flatMap((v): SavedView[] => {
    if (typeof v !== "object" || v === null) return [];
    const { id, name, search } = v as Record<string, unknown>;
    if (typeof id !== "string" || !id || id.length > 60 || ids.has(id)) return [];
    if (typeof name !== "string" || !name.trim() || name.length > MAX_VIEW_NAME || !validSearch(search)) return [];
    ids.add(id);
    return [{ id, name: name.trim(), search }];
  });
}
