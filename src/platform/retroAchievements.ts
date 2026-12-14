/**
 * RetroAchievements Web API (docs: github.com/retroachievements/api-docs). The user brings their own
 * username and Web API key (retroachievements.org → Settings → Keys); both are validated before use.
 */
export const RA_HOST = "https://retroachievements.org";
export const RA_USER = /^[A-Za-z0-9_]{2,32}$/;
export const RA_KEY = /^[A-Za-z0-9]{16,64}$/;
/** One page covers almost every profile; the API caps a page at 500. */
export const RA_PROGRESS_PAGE = 500;
/** Unlocks looked back for the "recent" list: 30 days. */
export const RA_RECENT_MINUTES = 30 * 24 * 60;

export const isValidRaUser = (value: string) => RA_USER.test(value.trim());
export const isValidRaKey = (value: string) => RA_KEY.test(value.trim());

function qs(user: string, key: string, extra: Record<string, string>): string {
  if (!isValidRaUser(user) || !isValidRaKey(key)) throw new Error("Usuário ou chave do RetroAchievements inválidos.");
  return new URLSearchParams({ u: user.trim(), y: key.trim(), ...extra }).toString();
}

/** `API_GetUserCompletionProgress`: every game the user has unlocks in, with totals. */
export const raProgressUrl = (user: string, key: string) =>
  `${RA_HOST}/API/API_GetUserCompletionProgress.php?${qs(user, key, { c: String(RA_PROGRESS_PAGE), o: "0" })}`;

/** `API_GetUserRecentAchievements`: unlocks in the last `RA_RECENT_MINUTES`. */
export const raRecentUrl = (user: string, key: string) =>
  `${RA_HOST}/API/API_GetUserRecentAchievements.php?${qs(user, key, { m: String(RA_RECENT_MINUTES) })}`;
