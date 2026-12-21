/** Shared checks for untrusted JSON (APIs, backups, storage) and caught errors. */

export const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
export const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
/** A non-empty string, or `undefined`. */
export const str = (v: unknown): string | undefined => (typeof v === "string" && v.length > 0 ? v : undefined);

/** The message to show for anything a `catch` received, Error or not. */
export const errorText = (e: unknown): string => (e instanceof Error ? e.message : String(e));
