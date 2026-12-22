import { Button, Dialog, RadioGroup } from "@juninmd/sonido";
import { Download, Upload } from "lucide-react";
import { useState } from "react";
import { plural } from "../domain/plural";
import { backupFileName, exportBackup, parseBackup, type BackupData } from "../domain/backup";
import { diffBackup, mergeBackup, type BackupDiff, type RestoreMode } from "../domain/backupMerge";
import { pickTextFile, saveTextFile } from "../platform/files";
import { useLibrary } from "../state/library";
import { usePriceAlerts } from "../state/priceAlerts";
import { useSavedViews } from "../state/savedViews";
import { useSessions } from "../state/sessions";
import { useUi } from "../state/ui";

interface Pending {
  data: BackupData;
  dropped: number;
  diff: BackupDiff;
}

/** Everything a backup holds, read from the live stores. */
function currentData(): BackupData {
  const { games, scans, providers, emulators, settings } = useLibrary.getState();
  return { games, scans, providers, emulators, priceTargets: usePriceAlerts.getState().targets, sessions: useSessions.getState().sessions, savedViews: useSavedViews.getState().views, settings };
}

const names = (games: { title: string }[], max = 3) =>
  games.slice(0, max).map((g) => g.title).join(", ") + (games.length > max ? ` e mais ${games.length - max}` : "");

const MODES = [
  { value: "merge", label: "Mesclar", description: "Junta os dois; em conflito fica a cópia com mais horas. Nada é apagado." },
  { value: "replace", label: "Substituir", description: "Deixa a biblioteca igual ao arquivo e apaga o que não está nele." },
] satisfies { value: RestoreMode; label: string; description: string }[];

export function BackupSettings() {
  const toast = useUi((s) => s.toast);
  const [pending, setPending] = useState<Pending | null>(null);
  const [mode, setMode] = useState<RestoreMode>("merge");

  const onExport = async () => {
    const data = currentData();
    try {
      if (await saveTextFile(backupFileName(), exportBackup(data))) toast(`Backup exportado: ${plural(data.games.length, "jogo", "jogos")}`);
    } catch (e) {
      toast(`Falha ao exportar: ${String(e)}`);
    }
  };

  const onImport = async () => {
    try {
      const text = await pickTextFile();
      if (text === null) return;
      const r = parseBackup(text);
      if (!r.ok) return toast(r.error);
      setMode("merge");
      setPending({ data: r.data, dropped: r.dropped, diff: diffBackup(currentData(), r.data) });
    } catch (e) {
      toast(`Falha ao importar: ${String(e)}`);
    }
  };

  const apply = () => {
    if (!pending) return;
    const { data, diff } = pending;
    const next = mode === "merge" ? mergeBackup(currentData(), data) : data;
    useLibrary.getState().restore(next);
    if (next.priceTargets) usePriceAlerts.setState({ targets: next.priceTargets });
    if (next.sessions) useSessions.getState().replace(next.sessions);
    if (next.savedViews) useSavedViews.getState().replace(next.savedViews);
    setPending(null);
    toast(mode === "merge"
      ? `Backup mesclado: ${plural(diff.added.length, "novo", "novos")}, ${plural(diff.changed.length, "atualizado", "atualizados")}, ${plural(diff.onlyHere.length, "mantido", "mantidos")}`
      : `Biblioteca substituída: ${plural(data.games.length, "jogo", "jogos")}`);
  };

  const diff = pending?.diff;
  const loses = mode === "replace" && diff ? diff.onlyHere.length + diff.sessionsOnlyHere : 0;

  return (
    <section className="panel narrow">
      <h3 aria-level={2}>Backup</h3>
      <p className="muted small">Exporta jogos, notas, status, vínculos de ROM, emuladores e avisos de preço em um JSON. Chaves de API e o cache de notas públicas não entram no arquivo.</p>
      <div className="actions">
        <Button variant="secondary" onClick={onExport}><Download size={15} aria-hidden /> Exportar</Button>
        <Button variant="secondary" onClick={onImport}><Upload size={15} aria-hidden /> Importar</Button>
      </div>
      <Dialog
        open={Boolean(pending)}
        onClose={() => setPending(null)}
        title="Restaurar backup"
        description="Nada muda até você confirmar."
        className="backup-preview"
        footer={(
          <>
            <Button variant="secondary" onClick={() => setPending(null)}>Cancelar</Button>
            <Button variant={loses ? "danger" : "primary"} onClick={apply}>
              {mode === "merge" ? "Mesclar" : loses ? `Substituir e apagar ${diff?.onlyHere.length ?? 0}` : "Substituir"}
            </Button>
          </>
        )}
      >
        {diff && (
          <>
            <dl className="bp-stats">
              <div><dt>Novos</dt><dd>{diff.added.length}</dd></div>
              <div><dt>Alterados</dt><dd>{diff.changed.length}</dd></div>
              <div data-warn={mode === "replace" && diff.onlyHere.length > 0 || undefined}><dt>Só nesta máquina</dt><dd>{diff.onlyHere.length}</dd></div>
            </dl>
            {diff.changed.length > 0 && <p className="small muted">Alterados: {names(diff.changed.map((c) => c.next))}.</p>}
            {diff.onlyHere.length + diff.sessionsOnlyHere > 0 && (
              <p className="small bp-note" data-warn={mode === "replace" || undefined}>
                {mode === "replace" ? "Serão apagados: " : "Ficam como estão: "}
                {diff.onlyHere.length > 0 && `${names(diff.onlyHere)}`}
                {diff.onlyHere.length > 0 && diff.sessionsOnlyHere > 0 && "; "}
                {diff.sessionsOnlyHere > 0 && plural(diff.sessionsOnlyHere, "sessão de jogo", "sessões de jogo")}.
              </p>
            )}
            {pending.dropped > 0 && <p className="small muted">{plural(pending.dropped, "entrada inválida do arquivo será ignorada", "entradas inválidas do arquivo serão ignoradas")}.</p>}
            <RadioGroup label="Como aplicar" options={MODES} value={mode} onChange={setMode} variant="cards" />
          </>
        )}
      </Dialog>
    </section>
  );
}
