import { useState } from "react";
import { hostOs } from "../domain/install";
import { planLaunch } from "../domain/launch";
import type { Game } from "../domain/types";
import { launch } from "../platform/runtime";
import { useLibrary } from "../state/library";
import { useSessions } from "../state/sessions";
import { useUi } from "../state/ui";

/** Launch plan and last result for one game, shared by the drawer's action bar and its Jogar tab. */
export function useLaunch(game: Game) {
  const emulators = useLibrary((s) => s.emulators);
  const emulatorPaths = useLibrary((s) => s.emulatorPaths);
  const toast = useUi((s) => s.toast);
  const [last, setLast] = useState<string | null>(null);
  const plan = planLaunch(game, { installed: emulators, exePaths: emulatorPaths, os: hostOs(navigator.userAgent) });

  const play = async () => {
    const r = await launch(plan);
    if (!r.ok) return toast(r.error);
    setLast(r.detail);
    const sessions = useSessions.getState();
    if (r.pid !== undefined) sessions.started(game.id, r.pid); else sessions.opened(game.id);
    toast(plan.kind === "uri" ? "Aberto no launcher" : "Emulador iniciado");
  };

  return { plan, last, play };
}

export type LaunchState = ReturnType<typeof useLaunch>;
