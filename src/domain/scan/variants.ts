import type { RomVariant } from "../types";

export const MAX_VARIANTS = 20;
const MAX_LABEL = 80;
const MAX_PATH = 2000;

/** "Zelda (USA) (Rev 1) [!]" -> "USA · Rev 1"; a name without tags falls back to the file name. */
export function romLabel(baseName: string): string {
  const tags = [...baseName.matchAll(/\(([^)]+)\)/g)].map((m) => m[1]!.trim()).filter(Boolean);
  return (tags.length ? tags.join(" · ") : baseName).slice(0, MAX_LABEL);
}

const fileBase = (path: string) => {
  const file = path.split(/[\\/]/).pop() ?? path;
  return file.includes(".") ? file.slice(0, file.lastIndexOf(".")) : file;
};

/** Label for a path already stored on a game (older games have no variant list). */
export const variantFromPath = (path: string): RomVariant => ({ label: romLabel(fileBase(path)), path });

/** Union by path, first occurrence wins, bounded. */
export function mergeVariants(...lists: RomVariant[][]): RomVariant[] {
  const seen = new Map<string, RomVariant>();
  for (const v of lists.flat()) if (v.path && !seen.has(v.path)) seen.set(v.path, v);
  return [...seen.values()].slice(0, MAX_VARIANTS);
}

/** Rebuilds the list from untrusted data (backup or disk); fewer than two versions means none. */
export function sanitizeVariants(raw: unknown): RomVariant[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const list = raw.flatMap((v): RomVariant[] => {
    if (typeof v !== "object" || v === null) return [];
    const { label, path } = v as Record<string, unknown>;
    if (typeof label !== "string" || typeof path !== "string" || !label.trim() || !path.trim()) return [];
    if (label.length > MAX_LABEL || path.length > MAX_PATH) return [];
    return [{ label: label.trim(), path }];
  });
  const merged = mergeVariants(list);
  return merged.length > 1 ? merged : undefined;
}
