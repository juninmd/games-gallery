/** Extra emulator arguments for one game, typed as text and kept as an argv list (never a shell string). */
export const MAX_EXTRA_ARGS = 20;
export const MAX_ARG_LENGTH = 200;
// biome-ignore lint/suspicious/noControlCharactersInRegex: the regex exists to reject control characters.
const CONTROL = /[\u0000-\u001f\u007f]/;

export type ParsedArgs = { ok: true; args: string[] } | { ok: false; error: string };

/** Splits on spaces; double quotes keep spaces inside one argument (`--config "C:/My cfg.ini"`, `--opt="a b"`). */
export function parseArgs(text: string): ParsedArgs {
  if (CONTROL.test(text)) return { ok: false, error: "Sem quebras de linha ou caracteres de controle." };
  const args: string[] = [];
  let current = "";
  let quoted = false;
  for (const char of text) {
    if (char === '"') {
      quoted = !quoted;
    } else if (!quoted && /\s/.test(char)) {
      if (current) args.push(current);
      current = "";
    } else {
      current += char;
    }
  }
  if (quoted) return { ok: false, error: "Feche as aspas." };
  if (current) args.push(current);
  if (args.length > MAX_EXTRA_ARGS) return { ok: false, error: `No máximo ${MAX_EXTRA_ARGS} argumentos.` };
  if (args.some((a) => a.length > MAX_ARG_LENGTH)) return { ok: false, error: `Cada argumento tem no máximo ${MAX_ARG_LENGTH} caracteres.` };
  return { ok: true, args };
}

/** Back to the text the field shows; arguments with spaces are quoted. */
export const formatArgs = (args: string[] = []) => args.map((a) => (/\s/.test(a) ? `"${a}"` : a)).join(" ");

/** Rebuilds the list from untrusted data (backup or disk). */
export function sanitizeLaunchArgs(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw) || raw.length > MAX_EXTRA_ARGS) return undefined;
  const ok = raw.every((a) => typeof a === "string" && a.length > 0 && a.length <= MAX_ARG_LENGTH && !CONTROL.test(a) && !a.includes('"'));
  return ok && raw.length ? (raw as string[]) : undefined;
}

/**
 * Where the extras go in a catalog template: before the ROM (and before the flag that introduces it,
 * as in `-e {rom}`), after the catalog's own options; the end when the template has no ROM.
 */
export function extraArgsIndex(template: string[]): number {
  const at = template.findIndex((a) => a.includes("{rom}"));
  if (at < 0) return template.length;
  return at > 0 && template[at] === "{rom}" && template[at - 1]!.startsWith("-") ? at - 1 : at;
}
