import { Button, TextField } from "@juninmd/sonido";
import { ImageDown, Save } from "lucide-react";
import { useState } from "react";
import { plural } from "../domain/plural";
import { SGDB_KEY } from "../platform/steamGridDb";
import { fetchMissingCovers, MAX_COVERS_PER_RUN, missingCovers } from "../state/covers";
import { useLibrary } from "../state/library";
import { useSecrets } from "../state/secrets";
import { useUi } from "../state/ui";
import { useDraft } from "./useDraft";
import { errorText } from "../domain/guards";

export function CoverSourceSettings() {
  const sgdbKey = useSecrets((s) => s.sgdbKey);
  const setSgdbKey = useSecrets((s) => s.setSgdbKey);
  const missing = useLibrary((s) => missingCovers(s.games).length);
  const toast = useUi((s) => s.toast);
  const [draft, setDraft, resetDraft] = useDraft(sgdbKey);
  const [busy, setBusy] = useState(false);
  const valid = !draft.trim() || SGDB_KEY.test(draft.trim());

  const save = () =>
    setSgdbKey(draft).then(
      () => { resetDraft(); toast(draft.trim() ? "Chave do SteamGridDB salva no cofre do sistema" : "Chave do SteamGridDB removida"); },
      () => toast("Não foi possível salvar no cofre do sistema"),
    );

  const run = async () => {
    setBusy(true);
    try {
      const { found, tried } = await fetchMissingCovers();
      toast(`SteamGridDB: ${plural(found, "capa nova", "capas novas")} de ${plural(tried, "jogo", "jogos")}`);
    } catch (e) {
      toast(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="panel narrow">
      <h3 aria-level={2}>Capas</h3>
      <p className="muted small">
        No app instalado, cada capa é baixada uma vez para a pasta de cache e passa a funcionar offline. Com uma chave gratuita do
        SteamGridDB (steamgriddb.com, em Preferências, API), dá para preencher as capas que faltam.
      </p>
      <TextField label="Chave da API do SteamGridDB" type="password" autoComplete="off" value={draft} maxLength={64} placeholder="cole a chave aqui" aria-invalid={!valid} onChange={(e) => setDraft(e.target.value)} />
      {!valid && <p className="small text-warn">A chave tem só letras e números.</p>}
      <div className="actions">
        <Button variant="secondary" disabled={!valid || draft.trim() === sgdbKey} onClick={() => void save()}>
          <Save size={14} aria-hidden /> Salvar
        </Button>
        <Button variant="secondary" disabled={!sgdbKey || busy || missing === 0} onClick={() => void run()}>
          <ImageDown size={14} aria-hidden /> Buscar capas que faltam ({Math.min(missing, MAX_COVERS_PER_RUN)})
        </Button>
      </div>
      <p className="muted small">A chave fica no cofre do sistema e só é enviada para www.steamgriddb.com.</p>
    </section>
  );
}
