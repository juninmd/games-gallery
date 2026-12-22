import { Button } from "@juninmd/sonido";
import { ListMusic } from "lucide-react";
import { useMemo } from "react";
import { buildPlaylists } from "../domain/playlist";
import { plural } from "../domain/plural";
import { saveFiles } from "../platform/exportFiles";
import { useLibrary } from "../state/library";
import { useUi } from "../state/ui";

export function PlaylistExport() {
  const games = useLibrary((s) => s.games);
  const toast = useUi((s) => s.toast);
  const files = useMemo(() => buildPlaylists(games), [games]);
  const count = files.reduce((n, f) => n + f.count, 0);

  const run = async () => {
    try {
      const renamed = await saveFiles(files);
      if (renamed === null) return;
      toast(`${plural(files.length, "playlist exportada", "playlists exportadas")}: ${plural(count, "jogo", "jogos")}${renamed ? `; ${plural(renamed, "já existia e foi salva", "já existiam e foram salvas")} como “(gallery)”` : ""}`);
    } catch (e) {
      toast(`Falha ao exportar: ${String(e)}`);
    }
  };

  return (
    <div className="inline-row">
      <Button variant="secondary" disabled={!files.length} onClick={run}>
        <ListMusic size={14} aria-hidden /> Exportar playlists (.lpl)
      </Button>
      <span className="muted small">{files.length ? `${plural(count, "jogo", "jogos")} em ${plural(files.length, "plataforma", "plataformas")}` : "Nenhuma ROM com caminho definido"}</span>
    </div>
  );
}
