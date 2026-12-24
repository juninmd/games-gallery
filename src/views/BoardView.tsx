import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Badge, Button, burst, SearchField, Select } from "@juninmd/sonido";
import { plural } from "../domain/plural";
import { Cover } from "../components/Cover";
import { PlatformTag } from "../components/Badges";
import { StoreChips } from "../components/StoreChips";
import { COLUMN_PAGE, visibleCards } from "../domain/boardColumn";
import { groupGames, type GameGroup } from "../domain/duplicates";
import { createGameQueryMatcher } from "../domain/filter";
import { STATUS_COLOR, STATUS_LABEL, STATUS_ORDER } from "../domain/status";
import type { Game, PlayStatus } from "../domain/types";
import { useLibrary } from "../state/library";
import { useUi } from "../state/ui";

const statusSelectId = (id: string) => `board-status-${id}`;

function BoardCard({ game, members, onMove }: {
  game: Game;
  members: Game[];
  onMove: (game: Game, status: PlayStatus, from?: Element) => void;
}) {
  const select = useUi((s) => s.select);
  const [dragging, setDragging] = useState(false);
  return (
    <article
      className={`bcard ${dragging ? "is-dragging" : ""}`}
      data-game-id={game.id}
      draggable
      onDragStart={(e) => { e.dataTransfer.setData("text/plain", game.id); e.dataTransfer.effectAllowed = "move"; setDragging(true); }}
      onDragEnd={() => setDragging(false)}
    >
      <button type="button" className="bcard-cover-open" aria-label={`Abrir detalhes de ${game.title}`} onClick={() => select(game.id)}>
        <div className="bcover"><Cover game={game} /></div>
      </button>
      <div className="bcard-main">
        <button type="button" className="bcard-title" onClick={() => select(game.id)}>{game.title}</button>
        <div className="tags"><PlatformTag id={game.platformId} />{members.some((m) => m.installed) && <Badge tone="success">instalado</Badge>}</div>
        {members.length > 1 && <StoreChips members={members} />}
      </div>
      <Select
        compact
        hideLabel
        id={statusSelectId(game.id)}
        className="bcard-status"
        label={`Status de ${game.title}`}
        value={game.status}
        options={STATUS_ORDER.map((status) => ({ value: status, label: STATUS_LABEL[status] }))}
        onChange={(status) => onMove(game, status as PlayStatus, document.getElementById(statusSelectId(game.id)) ?? undefined)}
        onDragStart={(e) => e.stopPropagation()}
      />
    </article>
  );
}

export function BoardView() {
  const games = useLibrary((s) => s.games);
  const patchGame = useLibrary((s) => s.patchGame);
  const [over, setOver] = useState<PlayStatus | null>(null);
  const [query, setQuery] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const [limits, setLimits] = useState<Partial<Record<PlayStatus, number>>>({});
  const [movedId, setMovedId] = useState<string | null>(null);
  const focusAfterMove = useRef<string | null>(null);
  const focusAfterMore = useRef<string | null>(null);

  const grouped = useMemo(() => {
    // One card per game, however many stores own it; status is shared across owned copies.
    const result: Record<PlayStatus, GameGroup[]> = { playing: [], backlog: [], completed: [], dropped: [], wishlist: [] };
    const matchesQuery = createGameQueryMatcher(query);
    for (const group of groupGames(games)) if (group.members.some(matchesQuery)) result[group.primary.status].push(group);
    return result;
  }, [games, query]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: focus moves after the board re-renders with the moved game.
  useLayoutEffect(() => {
    const id = focusAfterMove.current;
    if (!id) return;
    const select = document.getElementById(statusSelectId(id));
    if (select) {
      focusAfterMove.current = null;
      select.focus();
    }
  }, [games]);

  // "Mostrar mais" may leave the page with its last cards: focus continues on the first new one.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs once the longer column is on screen.
  useLayoutEffect(() => {
    const id = focusAfterMore.current;
    if (!id) return;
    focusAfterMore.current = null;
    document.querySelector<HTMLElement>(`[data-game-id="${CSS.escape(id)}"] .bcard-title`)?.focus();
  }, [limits]);

  const search = (text: string) => {
    setQuery(text);
    setLimits({});
  };

  const showMore = (status: PlayStatus, column: GameGroup[]) => {
    const limit = limits[status] ?? COLUMN_PAGE;
    focusAfterMore.current = column[limit]?.primary.id ?? null;
    setLimits((all) => ({ ...all, [status]: limit + COLUMN_PAGE }));
  };

  const move = (game: Game, status: PlayStatus, restoreFocus = false, at?: Element | { x: number; y: number }) => {
    if (game.status === status) return;
    if (status === "completed") {
      const from = at instanceof Element ? at : at && document.elementFromPoint(at.x, at.y);
      if (from) burst(from);
    }
    if (restoreFocus) focusAfterMove.current = game.id;
    setMovedId(game.id);
    patchGame(game.id, status === "wishlist" ? { status, owned: false, installed: false } : { status, owned: true });
    setAnnouncement(`${game.title} movido para ${STATUS_LABEL[status]}.`);
  };

  const totalMatches = Object.values(grouped).reduce((sum, items) => sum + items.length, 0);

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Quero jogar</h1>
          <p className="muted">Arraste os cards ou escolha um status para mover um jogo.</p>
        </div>
        <SearchField className="search-lite" label="Filtrar cards" placeholder="Nome ou gênero…" value={query} onChange={search} />
      </header>
      <p className="sr-only" aria-live="polite" aria-atomic="true">{announcement}</p>
      {query.trim() && totalMatches === 0 && (
        <p className="empty board-no-results" role="status">
          Nenhum jogo encontrado para “{query.trim()}”. <button type="button" className="link" onClick={() => search("")}>Limpar busca</button>
        </p>
      )}
      <div className="board">
        {STATUS_ORDER.map((status) => {
          const col = grouped[status];
          const shown = visibleCards(col, limits[status] ?? COLUMN_PAGE, movedId);
          return (
            <section
              key={status}
              className={`col ${over === status ? "over" : ""}`}
              style={{ "--c": STATUS_COLOR[status] } as React.CSSProperties}
              onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = "move"; setOver(status); }}
              onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(null); }}
              onDrop={(e) => {
                e.preventDefault(); setOver(null);
                const game = games.find((item) => item.id === e.dataTransfer.getData("text/plain"));
                if (game) move(game, status, false, { x: e.clientX, y: e.clientY });
              }}
              aria-label={`${STATUS_LABEL[status]}: ${plural(col.length, "jogo", "jogos")}`}
            >
              <h2>{STATUS_LABEL[status]} <small>{col.length}</small></h2>
              <div className="col-body">
                {col.length === 0 ? (
                  <p className="board-column-empty">{query.trim() ? "Nenhum resultado nesta coluna." : "Nenhum jogo nesta coluna."}</p>
                ) : shown.map(({ primary: game, members }) => (
                  <BoardCard key={game.id} game={game} members={members} onMove={(item, next, from) => move(item, next, true, from)} />
                ))}
                {shown.length < col.length && (
                  <Button variant="ghost" className="board-more" aria-label={`Mostrar mais em ${STATUS_LABEL[status]}, ${shown.length} de ${col.length} na tela`} onClick={() => showMore(status, col)}>
                    Mostrar mais <small>{(col.length - shown.length).toLocaleString("pt-BR")}</small>
                  </Button>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
}
