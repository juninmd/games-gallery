export const MAX_HOURS = 1_000_000;
const MIN_YEAR = 1970;
const MAX_YEAR = 2100;

const tenth = (h: number) => Math.round(h * 10) / 10;

export const clampHours = (h: number) => Math.min(MAX_HOURS, Math.max(0, tenth(h)));

/** Hours typed by the user; undefined while the text is not a number yet (an empty field is not zero). */
export function parseHours(text: string): number | undefined {
  const clean = text.trim().replace(",", ".");
  const n = Number(clean);
  return clean && Number.isFinite(n) ? clampHours(n) : undefined;
}

/** Release year typed by the user; empty means unknown, stored as 0 like the imported games. */
export function parseYear(text: string): { year: number; error?: undefined } | { year?: undefined; error: string } {
  const clean = text.trim();
  if (!clean) return { year: 0 };
  const year = Number(clean);
  return Number.isInteger(year) && year >= MIN_YEAR && year <= MAX_YEAR ? { year } : { error: `De ${MIN_YEAR} a ${MAX_YEAR}, ou vazio.` };
}

/** Sums of stored tenths carry float noise ("1.2000000000000002"). */
export const formatHours = (h: number) => `${tenth(h).toLocaleString("pt-BR")} h`;
