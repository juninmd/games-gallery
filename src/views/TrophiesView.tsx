import { Button, RadioGroup } from "@juninmd/sonido";
import { RefreshCw } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { TrophySource } from "../domain/trophies";
import { isValidRaKey, isValidRaUser } from "../platform/retroAchievements";
import { isValidSteamId, isValidSteamKey } from "../platform/steamApi";
import { useSecrets } from "../state/secrets";
import { STEAM_TROPHY_GAMES, useTrophies } from "../state/trophies";
import { useUi } from "../state/ui";

type Tab = "all" | TrophySource;
const TABS = [
  { value: "all", label: "Tudo" },
  { value: "steam", label: "Steam" },
  { value: "ra", label: "RetroAchievements" },
] satisfies { value: Tab; label: string }[];
const SOURCE: Record<TrophySource, string> = { steam: "Steam", ra: "RA" };
const dateFmt = new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium" });
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

/** Trophy room: Steam (most played games) and RetroAchievements (ROMs) in one place. */
export function TrophiesView() {
  const { status, room, errors, load } = useTrophies();
  const { steamId, steamKey, raUser, raKey } = useSecrets();
  const go = useUi((s) => s.go);
  const [tab, setTab] = useState<Tab>("all");
  const hasSteam = isValidSteamId(steamId) && isValidSteamKey(steamKey);
  const hasRa = isValidRaUser(raUser) && isValidRaKey(raKey);

  useEffect(() => { if (status === "idle" && (hasSteam || hasRa)) void load(); }, [status, hasSteam, hasRa, load]);

  const shown = useMemo(() => {
    const keep = <T extends { source: TrophySource }>(list: T[]) => (tab === "all" ? list : list.filter((x) => x.source === tab));
    return { games: keep(room?.games ?? []), recent: keep(room?.recent ?? []) };
  }, [room, tab]);

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Troféus</h1>
          <p className="muted">Conquistas da Steam (os {STEAM_TROPHY_GAMES} jogos mais jogados) e do RetroAchievements (jogos emulados) juntas.</p>
        </div>
        {room && (
          <dl className="stats">
            <div><dt>Desbloqueadas</dt><dd>{room.unlocked}</dd></div>
            <div><dt>Do total</dt><dd>{pct(room.unlocked, room.total)}%</dd></div>
            <div><dt>Jogos</dt><dd>{room.games.length}</dd></div>
          </dl>
        )}
      </header>

      {(!hasSteam || !hasRa) && (
        <section className="panel narrow">
          <p className="muted small">
            {!hasSteam && "Steam: informe SteamID64 e chave da Web API. "}
            {!hasRa && "RetroAchievements: informe usuário e chave da Web API. "}
            Os dois ficam em Conexões.
          </p>
          <Button variant="secondary" onClick={() => go("connections")}>Abrir Conexões</Button>
        </section>
      )}

      {(hasSteam || hasRa) && (
        <div className="trophy-bar">
          <RadioGroup label="Fonte" options={TABS} value={tab} onChange={setTab} />
          <Button variant="ghost" disabled={status === "loading"} onClick={() => { useTrophies.setState({ status: "idle" }); }}>
            <RefreshCw size={14} aria-hidden /> {status === "loading" ? "Lendo…" : "Atualizar"}
          </Button>
        </div>
      )}
      {Object.values(errors).map((e) => <p key={e} className="note warn">{e}</p>)}

      {room && (
        <div className="trophy-grid">
          <section className="panel">
            <h3 aria-level={2}>Desbloqueios recentes</h3>
            {!shown.recent.length && <p className="muted small">Nada nos últimos 30 dias.</p>}
            <ul className="trophy-list">
              {shown.recent.map((u) => (
                <li key={`${u.source}${u.at}${u.name}`}>
                  <span className="trophy-src" data-src={u.source}>{SOURCE[u.source]}</span>
                  <span><strong>{u.name}</strong><small className="muted"> {u.game}</small></span>
                  <time className="muted small" dateTime={u.at}>{dateFmt.format(new Date(u.at))}</time>
                </li>
              ))}
            </ul>
          </section>
          <section className="panel">
            <h3 aria-level={2}>Por jogo</h3>
            {!shown.games.length && <p className="muted small">Nenhum jogo com conquistas.</p>}
            <ul className="bars">
              {shown.games.map((g) => (
                <li key={`${g.source}${g.title}${g.system}`}>
                  <span className="bar-label" title={`${g.title} · ${g.system}`}>{g.title}</span>
                  <span className="bar-track" role="progressbar" aria-valuenow={pct(g.unlocked, g.total)} aria-valuemin={0} aria-valuemax={100} aria-label={`${g.title}: conquistas`}>
                    <i style={{ width: `${pct(g.unlocked, g.total)}%` }} />
                  </span>
                  <span className="bar-value">{g.unlocked}/{g.total}<small> {SOURCE[g.source]}</small></span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </>
  );
}
