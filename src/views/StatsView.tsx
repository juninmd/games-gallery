import { useMemo } from "react";
import { plural } from "../domain/plural";
import { StoreChips } from "../components/StoreChips";
import { backlogEstimate } from "../domain/backlogEstimate";
import { groupGames, groupStats } from "../domain/duplicates";
import { PLATFORM_BY_ID } from "../domain/platforms";
import { PROVIDER_BY_ID } from "../domain/providers";
import { STATUS_COLOR, STATUS_LABEL, STATUS_ORDER } from "../domain/status";
import { yearSummary } from "../domain/sessionStats";
import { type Bucket, computeStats } from "../domain/stats";
import { useLibrary } from "../state/library";
import { useSessions } from "../state/sessions";
import { useUi } from "../state/ui";

function Bars({ title, rows }: { title: string; rows: { key: string; label: string; value: number; color?: string; note?: string }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <section className="panel">
      <h3 aria-level={2}>{title}</h3>
      {!rows.length && <p className="muted small">Sem dados.</p>}
      <ul className="bars">
        {rows.map((r) => (
          <li key={r.key}>
            <span className="bar-label" title={r.label}>{r.label}</span>
            <span className="bar-track"><i style={{ width: `${(r.value / max) * 100}%`, background: r.color }} /></span>
            <span className="bar-value">{r.value}{r.note ? <small> {r.note}</small> : null}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

const MONTHS = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
const hoursOf = (minutes: number) => Math.round((minutes / 60) * 10) / 10;

const bucketRows = (b: Bucket[], name: (id: string) => string | undefined) =>
  b.slice(0, 8).map((x) => ({ key: x.id, label: name(x.id) ?? x.id, value: x.games, note: x.hours ? `· ${Math.round(x.hours)} h` : undefined }));

export function StatsView() {
  const games = useLibrary((s) => s.games);
  const select = useUi((s) => s.select);
  const s = useMemo(() => computeStats(games), [games]);
  const groups = useMemo(() => groupGames(games), [games]);
  const dup = useMemo(() => groupStats(groups), [groups]);
  const sessions = useSessions((x) => x.sessions);
  const year = new Date().getFullYear();
  const wrapped = useMemo(() => yearSummary(sessions, year), [sessions, year]);
  const estimate = useMemo(() => backlogEstimate(groups), [groups]);
  const titleOf = (id: string) => games.find((g) => g.id === id)?.title ?? "Jogo removido";
  const shared = useMemo(() => groups.filter((x) => x.members.length > 1).sort((a, b) => b.members.length - a.members.length || a.primary.title.localeCompare(b.primary.title)).slice(0, 8), [groups]);

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Estatísticas</h1>
          <p className="muted">Calculadas só a partir da sua biblioteca; wishlist não entra nos totais. Um jogo em várias lojas conta uma vez em Comprados; os gráficos por loja contam cada cópia.</p>
        </div>
        <dl className="stats">
          <div><dt>Comprados</dt><dd>{dup.owned}</dd></div>
          <div><dt>Horas</dt><dd>{s.hours}</dd></div>
          <div><dt>Zerados</dt><dd>{Math.round(s.completionRate * 100)}%</dd></div>
          <div><dt>Nota média</dt><dd>{s.avgRating ?? "–"}</dd></div>
        </dl>
      </header>
      <div className="cards wide">
        <Bars title="Por status" rows={STATUS_ORDER.map((st) => ({ key: st, label: STATUS_LABEL[st], value: s.byStatus[st], color: STATUS_COLOR[st] }))} />
        <Bars title="Suas notas" rows={s.ratings.map((n, i) => ({ key: String(i), label: `${i + 1} ★`, value: n }))} />
        <Bars title="Plataformas" rows={bucketRows(s.byPlatform, (id) => PLATFORM_BY_ID[id]?.name)} />
        <Bars title="Provedores" rows={bucketRows(s.byProvider, (id) => PROVIDER_BY_ID[id]?.name)} />
        <section className="panel">
          <h3 aria-level={2}>Mais jogados</h3>
          {!s.mostPlayed.length && <p className="muted small">Nenhum jogo com horas registradas.</p>}
          <ol className="plain ranked">
            {s.mostPlayed.map((g) => (
              <li key={g.id}><button type="button" className="linkish" onClick={() => select(g.id)}>{g.title}</button> <span className="muted small">{g.playtimeH.toLocaleString("pt-BR")} h</span></li>
            ))}
          </ol>
        </section>
        <section className="panel">
          <h3 aria-level={2}>Repetidos entre lojas</h3>
          {!dup.duplicates ? (
            <p className="muted small">Nenhum jogo aparece em mais de uma loja.</p>
          ) : (
            <>
              <p><strong>{dup.duplicates.toLocaleString("pt-BR")}</strong> {dup.duplicates === 1 ? "jogo está" : "jogos estão"} em mais de uma loja; {plural(dup.foldedCopies, "cópia foi unificada", "cópias foram unificadas")} na biblioteca ({plural(dup.total, "jogo único", "jogos únicos")}).</p>
              <ul className="plain ranked">
                {shared.map((x) => (
                  <li key={x.primary.id} className="grid gap-0.5">
                    <button type="button" className="linkish text-left" onClick={() => select(x.primary.id)}>{x.primary.title}</button>
                    <StoreChips members={x.members} />
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
        <section className="panel">
          <h3 aria-level={2}>Seu {year} em jogos</h3>
          {!wrapped.sessions ? (
            <p className="muted small">Nenhuma sessão registrada este ano. As sessões contam a partir do botão Jogar.</p>
          ) : (
            <>
              <p><strong>{hoursOf(wrapped.minutes).toLocaleString("pt-BR")} h</strong> medidas em {plural(wrapped.sessions, "sessão", "sessões")}, em {plural(wrapped.daysPlayed, "dia", "dias diferentes")}.</p>
              {wrapped.longest?.minutes ? <p className="muted small">Maior sessão: {wrapped.longest.minutes} min em {titleOf(wrapped.longest.gameId)}.</p> : null}
              <ol className="plain ranked">
                {wrapped.top.map((t) => (
                  <li key={t.gameId}><button type="button" className="linkish" onClick={() => select(t.gameId)}>{titleOf(t.gameId)}</button> <span className="muted small">{hoursOf(t.minutes).toLocaleString("pt-BR")} h</span></li>
                ))}
              </ol>
            </>
          )}
        </section>
        {wrapped.minutes > 0 && <Bars title={`Horas por mês em ${year}`} rows={wrapped.months.map((m, i) => ({ key: String(i), label: MONTHS[i]!, value: hoursOf(m) }))} />}
        <section className="panel">
          <h3 aria-level={2}>Backlog e disco</h3>
          <p><strong>{s.untouched.toLocaleString("pt-BR")}</strong> {s.untouched === 1 ? "jogo comprado nunca foi jogado" : "jogos comprados nunca foram jogados"}.</p>
          {estimate.games > 0 && (
            <p>
              {estimate.withoutEstimate === estimate.games
                ? "Nenhum jogo do backlog tem tempo estimado ainda: informe em “Tempo para terminar”, na página do jogo."
                : <>Para terminar o backlog e o que está jogando: <strong>~{estimate.remainingH.toLocaleString("pt-BR")} h</strong></>}
              {estimate.withoutEstimate > 0 && estimate.withoutEstimate < estimate.games && <span className="muted small"> ({estimate.withoutEstimate} de {plural(estimate.games, "jogo", "jogos")} sem estimativa)</span>}
            </p>
          )}
          <p><strong>{s.installedGb} GB</strong> ocupados por jogos instalados com tamanho conhecido.</p>
        </section>
      </div>
    </>
  );
}
