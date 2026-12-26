import { Badge } from "@juninmd/sonido";
import { PLATFORM_BY_ID } from "../domain/platforms";
import { PROVIDER_BY_ID } from "../domain/providers";
import { STATUS_COLOR, STATUS_LABEL } from "../domain/status";
import type { PlayStatus } from "../domain/types";

/** Platform color toward the text color: on its own, Game Gear's gray or Mega Drive's navy vanish on the dark theme. */
const ink = (color: string) => `color-mix(in oklab, ${color} 45%, var(--text))`;

export function PlatformTag({ id }: { id: string }) {
  const p = PLATFORM_BY_ID[id];
  return (
    <Badge style={p && { borderColor: p.color, color: ink(p.color) }} title={p?.name}>
      {p?.short ?? id}
    </Badge>
  );
}

export function ProviderTag({ id }: { id: string }) {
  const p = PROVIDER_BY_ID[id];
  return (
    <Badge className="tag-provider" title={p?.name}>
      <i className="dot" style={{ background: p?.color }} />
      {p?.name ?? id}
    </Badge>
  );
}

export function StatusPill({ status }: { status: PlayStatus }) {
  return <Badge style={{ color: `color-mix(in oklab, ${STATUS_COLOR[status]} 50%, var(--text))` }}>{STATUS_LABEL[status]}</Badge>;
}
