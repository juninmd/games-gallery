import { Badge } from "@juninmd/sonido";
import { Clock, HardDrive, Star, TrendingUp } from "lucide-react";
import { useState } from "react";
import { PLATFORM_BY_ID } from "../domain/platforms";
import { PROVIDER_BY_ID } from "../domain/providers";
import { averageScore, scoreTone, userScore100 } from "../domain/ratings";
import { STATUS_COLOR, STATUS_LABEL } from "../domain/status";
import type { Game } from "../domain/types";
import type { RatingsEntry } from "../domain/ratings";
import { PlatformTag } from "./Badges";
import { Cover } from "./Cover";

const TONE: Record<string, string> = { good: "text-aurora", mixed: "text-warn", bad: "text-bad" };

function Tile({ icon, label, value, tone = "" }: { icon: React.ReactNode; label: string; value: string; tone?: string }) {
  return (
    <div className="glass min-w-0 rounded-2xl px-2.5 py-3 sm:px-3.5">
      <dt className="flex items-center gap-1 text-[9.5px] font-semibold uppercase tracking-[0.08em] text-fog sm:gap-1.5 sm:text-[10.5px] sm:tracking-[0.14em]">{icon}{label}</dt>
      <dd className={`m-0 mt-1 font-display text-[22px] font-bold leading-none tabular-nums ${tone || "text-mist"}`}>{value}</dd>
    </div>
  );
}

/** Cinematic header: blurred art backdrop, floating cover, title and the three numbers that matter. */
export function DrawerHero({ game, ratings }: { game: Game; ratings?: RatingsEntry }) {
  const [artFailed, setArtFailed] = useState(false);
  const platform = PLATFORM_BY_ID[game.platformId];
  const avg = ratings ? averageScore(ratings.scores) : undefined;
  const mine = userScore100(game.rating);
  const color = STATUS_COLOR[game.status];
  // Status hues are graphic tokens; blend them toward ink so the label clears 4.5:1 in both themes.
  const statusInk = `color-mix(in oklab, ${color} 50%, var(--text))`;

  return (
    <header className="relative isolate overflow-hidden px-6 pb-6 pt-14 sm:px-10">
      {game.coverUrl && !artFailed ? (
        <img
          src={game.coverUrl} alt="" aria-hidden width={300} height={400} decoding="async" onError={() => setArtFailed(true)}
          className="absolute inset-0 -z-20 size-full scale-150 object-cover opacity-60 blur-3xl saturate-150"
        />
      ) : (
        <div aria-hidden className="absolute inset-0 -z-20 opacity-60" style={{ background: `radial-gradient(90% 120% at 0 0, ${platform?.color ?? "#555"}, transparent 70%)` }} />
      )}
      <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-b from-ink-900/10 via-ink-900/60 to-ink-900" />

      <div className="flex items-end gap-5">
        <div className="drawer-cover w-[128px] shrink-0 -rotate-2 shadow-lift transition-transform duration-500 ease-expo hover:rotate-0 hover:scale-105 sm:w-[200px]"><Cover game={game} priority /></div>
        <div className="grid min-w-0 gap-2.5 pb-1">
          <span
            className="inline-flex w-fit items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold"
            style={{ color: statusInk, borderColor: `color-mix(in oklab, ${color} 55%, var(--text))`, background: `color-mix(in oklab, ${color} 12%, transparent)` }}
          >
            <i className="size-1.5 rounded-full" style={{ background: color, boxShadow: `0 0 8px ${color}` }} />
            {STATUS_LABEL[game.status]}
          </span>
          <p aria-hidden className="drawer-title font-display text-mist [text-wrap:balance]">{game.title}</p>
          <p className="text-[13px] text-fog">
            {[game.year || null, game.genres.join(" · ") || null].filter(Boolean).join(" · ") || "Sem metadados"}
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            <PlatformTag id={game.platformId} />
            <Badge><i className="dot" style={{ background: PROVIDER_BY_ID[game.providerId]?.color }} />{PROVIDER_BY_ID[game.providerId]?.name ?? game.providerId}</Badge>
            {game.installed && <Badge tone="success">instalado</Badge>}
          </div>
        </div>
      </div>

      <dl className="m-0 mt-6 grid max-w-[560px] grid-cols-3 gap-2.5">
        <Tile icon={<Clock size={12} aria-hidden />} label="Horas" value={game.playtimeH.toLocaleString("pt-BR")} />
        <Tile icon={<Star size={12} aria-hidden />} label="Minha nota" value={mine !== undefined ? String(mine) : "—"} tone={mine !== undefined ? "text-warn" : "text-fog"} />
        <Tile icon={<TrendingUp size={12} aria-hidden />} label="Média pública" value={avg !== undefined ? String(avg) : "—"} tone={avg !== undefined ? TONE[scoreTone(avg)] : "text-fog"} />
      </dl>
      <p className="m-0 mt-3 flex items-center gap-1.5 text-xs text-fog">
        <HardDrive size={12} aria-hidden /> {platform?.name}{game.sizeGb ? ` · ${game.sizeGb} GB` : ""}
      </p>
    </header>
  );
}
