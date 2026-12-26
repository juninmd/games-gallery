import { Button, Checkbox, FacetList, Select } from "@juninmd/sonido";
import { m } from "motion/react";
import { Box, Dices, LayoutGrid, List, Rows3, SlidersHorizontal, StretchHorizontal, X, type LucideIcon } from "lucide-react";
import { useEffect, useMemo } from "react";
import { facetsBy } from "../domain/facets";
import { CLEARED_FILTER, gameMatcher, hasActiveFilter, type SortKey } from "../domain/filter";
import { PLATFORM_BY_ID } from "../domain/platforms";
import { PROVIDER_BY_ID } from "../domain/providers";
import { pickRandomGame } from "../domain/randomPick";
import { STATUS_COLOR, STATUS_LABEL } from "../domain/status";
import type { PlayStatus } from "../domain/types";
import { useLibrary } from "../state/library";
import { SavedViews } from "./SavedViews";
import { DENSITIES, useUi, type Density } from "../state/ui";

const SORTS: [SortKey, string][] = [
  ["title", "Título"],
  ["year", "Mais recentes"],
  ["playtime", "Mais jogados"],
  ["rating", "Melhor avaliados"],
];

const MODES: [Density, string, string, LucideIcon][] = [
  ["rails", "Trilhos", "Faixas por contexto: jogando, backlog, mais jogados…", StretchHorizontal],
  ["comfortable", "Grade", "Capas grandes", LayoutGrid],
  ["compact", "Compacta", "Mais jogos por tela", Rows3],
  ["list", "Lista", "Linhas com status, nota e horas", List],
  ["boxes", "Caixas", "Caixas de jogo em estante 3D", Box],
];

/** Sticky bar under the hero: how to show the library, which stores, how to sort, and the rest of the filters. */
export function FilterBar({ lockInstalled = false }: { lockInstalled?: boolean }) {
  const filter = useUi((s) => s.filter);
  const setFilter = useUi((s) => s.setFilter);
  const density = useUi((s) => s.density);
  const setDensity = useUi((s) => s.setDensity);
  const selectedId = useUi((s) => s.selectedId);
  const select = useUi((s) => s.select);
  const games = useLibrary((s) => s.games);
  const hasCandidate = useMemo(() => games.some(gameMatcher(filter)), [games, filter]);
  const pickRandom = () => {
    const picked = pickRandomGame(games, filter, Math.random, selectedId);
    if (picked) select(picked.id);
  };

  // "G" cycles the display modes, like a gallery remote.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.key.toLowerCase() !== "g" || e.metaKey || e.ctrlKey || e.altKey) return;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) || document.querySelector("dialog[open]")) return;
      const current = useUi.getState().density;
      setDensity(DENSITIES[(DENSITIES.indexOf(current) + 1) % DENSITIES.length]!);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setDensity]);

  const providerCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const g of games) counts.set(g.providerId, (counts.get(g.providerId) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [games]);

  const toggleProvider = (id: string) =>
    setFilter({ providerIds: filter.providerIds.includes(id) ? filter.providerIds.filter((x) => x !== id) : [...filter.providerIds, id] });

  const platformFacets = useMemo(() => facetsBy(games, (g) => [g.platformId], (id) => PLATFORM_BY_ID[id]?.name ?? id, (id) => PLATFORM_BY_ID[id]?.color), [games]);
  const statusFacets = useMemo(() => facetsBy(games, (g) => [g.status], (id) => STATUS_LABEL[id as PlayStatus] ?? id, (id) => STATUS_COLOR[id as PlayStatus]), [games]);
  const tagFacets = useMemo(() => facetsBy(games, (g) => g.tags ?? [], (t) => t), [games]);
  const loaned = useMemo(() => games.some((g) => g.loan), [games]);
  const extra = [filter.platformId, filter.status, filter.tag, filter.ownedOnly, filter.multiStoreOnly, filter.loanedOnly, !lockInstalled && filter.installedOnly].filter(Boolean).length;

  return (
    <div className="library-bar" role="toolbar" aria-label="Exibição e filtros da biblioteca">
      <div className="mode-seg" role="group" aria-label="Modo de exibição">
        {MODES.map(([key, label, title, Icon]) => {
          const on = density === key;
          return (
            <button key={key} type="button" aria-pressed={on} title={title} onClick={() => setDensity(key)}>
              {on && <m.span layoutId="mode-thumb" className="mode-thumb" transition={{ type: "spring", stiffness: 480, damping: 38 }} />}
              <span className="mode-label"><Icon size={14} aria-hidden /><span>{label}</span></span>
            </button>
          );
        })}
      </div>

      <div className="store-chips" role="group" aria-label="Lojas">
        {providerCounts.map(([id, n]) => {
          const p = PROVIDER_BY_ID[id];
          const on = filter.providerIds.includes(id);
          return (
            <button key={id} type="button" aria-pressed={on} onClick={() => toggleProvider(id)} className="store-chip" style={{ "--c": p?.color ?? "#888" } as React.CSSProperties}>
              <i aria-hidden />{p?.name ?? id}<small>{n}</small>
            </button>
          );
        })}
      </div>

      <div className="library-bar-end">
        <button
          type="button"
          className="bar-btn"
          onClick={pickRandom}
          disabled={!hasCandidate}
          title="Escolher um jogo aleatório da biblioteca"
          aria-label="Escolher um jogo aleatório da biblioteca"
        >
          <Dices size={14} aria-hidden /> Escolher por mim
        </button>
        <SavedViews />
        <button type="button" className="bar-btn" popoverTarget="library-filters" aria-label={`Mais filtros${extra ? `, ${extra} ativos` : ""}`} aria-haspopup="dialog" aria-controls="library-filters">
          <SlidersHorizontal size={14} aria-hidden /> Filtros{extra > 0 && <span className="bar-count">{extra}</span>}
        </button>
        <Select className="bar-select" label="Ordenar" value={filter.sort} onChange={(v) => setFilter({ sort: v as SortKey })} options={SORTS.map(([value, label]) => ({ value, label }))} />
      </div>

      <div id="library-filters" popover="auto" role="dialog" className="filters-panel" aria-label="Mais filtros">
        <div className="filters-grid">
          <FacetList title="Plataforma" facets={platformFacets} value={filter.platformId} onChange={(platformId) => setFilter({ platformId })} />
          <FacetList title="Status" facets={statusFacets} value={filter.status} onChange={(status) => setFilter({ status: status as PlayStatus | null })} />
          <FacetList title="Tag" facets={tagFacets} value={filter.tag} onChange={(tag) => setFilter({ tag })} />
        </div>
        <div className="filters-toggles">
          {!lockInstalled && (
            <Checkbox label="Só instalados" checked={filter.installedOnly} onChange={(v) => setFilter({ installedOnly: v })} />
          )}
          <Checkbox label="Só comprados" checked={filter.ownedOnly} onChange={(v) => setFilter({ ownedOnly: v })} />
          <Checkbox label="Em mais de uma loja" checked={filter.multiStoreOnly} onChange={(v) => setFilter({ multiStoreOnly: v })} />
          {(loaned || filter.loanedOnly) && (
            <Checkbox label="Emprestados" checked={filter.loanedOnly} onChange={(v) => setFilter({ loanedOnly: v })} />
          )}
        </div>
        <Button variant="ghost" onClick={() => setFilter(CLEARED_FILTER)} disabled={!hasActiveFilter(filter)}>
          <X size={13} aria-hidden /> Limpar filtros
        </Button>
      </div>
    </div>
  );
}
