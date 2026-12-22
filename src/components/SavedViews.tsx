import { Button, TextField } from "@juninmd/sonido";
import { Bookmark, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { countMatchingGroups, groupGames } from "../domain/duplicates";
import { hasActiveFilter } from "../domain/filter";
import { filterFromSearch } from "../domain/filterUrl";
import { plural } from "../domain/plural";
import { MAX_VIEW_NAME } from "../domain/savedViews";
import { useLibrary } from "../state/library";
import { openSavedView, useSavedViews } from "../state/savedViews";
import { useUi, VIEWS } from "../state/ui";

/** "Minhas visões": save the current filter under a name and reopen it with one click (or from Ctrl+K). */
export function SavedViews() {
  const views = useSavedViews((s) => s.views);
  const saveCurrent = useSavedViews((s) => s.saveCurrent);
  const remove = useSavedViews((s) => s.remove);
  const filter = useUi((s) => s.filter);
  const games = useLibrary((s) => s.games);
  const [name, setName] = useState("");

  const counts = useMemo(() => {
    const groups = groupGames(games);
    return new Map(views.map((v) => {
      const { view, filter: saved } = filterFromSearch(v.search, VIEWS);
      const scoped = view === "installed" ? { ...saved, installedOnly: true } : saved;
      return [v.id, countMatchingGroups(groups, scoped)];
    }));
  }, [views, games]);

  const canSave = hasActiveFilter(filter) && name.trim().length > 0;
  const onSave = (e: React.SyntheticEvent) => {
    e.preventDefault();
    if (!canSave) return;
    saveCurrent(name);
    setName("");
  };
  const hide = () => document.getElementById("saved-views")?.hidePopover();

  return (
    <>
      <button type="button" className="bar-btn" popoverTarget="saved-views" aria-label={`Minhas visões${views.length ? `, ${plural(views.length, "salva", "salvas")}` : ""}`}>
        <Bookmark size={14} aria-hidden /> Visões{views.length > 0 && <span className="bar-count">{views.length}</span>}
      </button>
      <div id="saved-views" popover="auto" role="dialog" className="filters-panel saved-views" aria-label="Minhas visões">
        {views.length === 0 && <p className="muted small">Monte um filtro (plataforma, status, loja, busca…) e salve com um nome para voltar a ele com um clique.</p>}
        {views.length > 0 && (
          <ul className="sv-list">
            {views.map((v) => (
              <li key={v.id}>
                <button type="button" className="sv-open" onClick={() => { openSavedView(v); hide(); }}>
                  <span>{v.name}</span><small>{counts.get(v.id) ?? 0}</small>
                </button>
                <Button variant="ghost" aria-label={`Apagar a visão ${v.name}`} onClick={() => remove(v.id)}><Trash2 size={14} aria-hidden /></Button>
              </li>
            ))}
          </ul>
        )}
        <form className="sv-save" onSubmit={onSave}>
          <TextField label="Salvar o filtro atual como" value={name} maxLength={MAX_VIEW_NAME} placeholder="Retrô para hoje" onChange={(e) => setName(e.target.value)} />
          <Button disabled={!canSave} onClick={onSave}>Salvar visão</Button>
          {!hasActiveFilter(filter) && <p className="muted small">Nenhum filtro ativo para salvar.</p>}
        </form>
      </div>
    </>
  );
}
