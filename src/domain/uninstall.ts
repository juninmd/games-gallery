import { PROVIDER_BY_ID } from "./providers";
import type { Game } from "./types";

/** Link that opens the store's own uninstall flow; undefined when the app can only clear its "installed" mark. */
export function uninstallUriOf(game: Game): string | undefined {
  const uri = game.platformId === "pc" ? PROVIDER_BY_ID[game.providerId]?.uninstallUri : undefined;
  const storeId = game.storeId ?? (game.steamAppId ? String(game.steamAppId) : undefined);
  return uri && storeId ? uri.replace("{id}", storeId) : undefined;
}

export const uninstallQuestion = (game: Game) => uninstallUriOf(game)
  ? `Desinstalar ${game.title}? ${PROVIDER_BY_ID[game.providerId]!.name} abre o próprio fluxo: nada é apagado pelo app.`
  : `Marcar ${game.title} como não instalado? Só muda aqui no app: nenhum arquivo é apagado.`;
