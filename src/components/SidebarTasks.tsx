import { ProgressBar } from "@juninmd/sonido";
import { LoaderCircle } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { plural } from "../domain/plural";
import { useTasks } from "../state/tasks";

/** Long-running jobs (downloads, syncs) shown where the eye already is. */
export function SidebarTasks({ compact }: { compact: boolean }) {
  const tasks = useTasks(useShallow((s) => Object.values(s.tasks)));
  if (!tasks.length) return null;

  if (compact) {
    return (
      <div className="relative grid size-10 place-items-center rounded-full glass" role="status" aria-label={`${plural(tasks.length, "tarefa", "tarefas")} em andamento`} title={tasks.map((t) => `${t.label} ${Math.round(t.progress)}%`).join("\n")}>
        <LoaderCircle size={18} className="animate-spin text-aurora" aria-hidden />
        <span className="absolute -right-1 -top-1 grid size-4 place-items-center rounded-full bg-signature text-[10px] font-bold text-ink-deep">{tasks.length}</span>
      </div>
    );
  }

  return (
    <aside className="glass grid gap-2.5 rounded-2xl p-3" aria-label="Tarefas em andamento">
      {tasks.map((t) => (
        <div key={t.key} className="grid gap-1.5 text-xs">
          <span className="flex items-center gap-2 text-mist">
            <LoaderCircle size={13} className="shrink-0 animate-spin text-aurora" aria-hidden />
            <span className="truncate" title={t.detail ?? t.label}>{t.label}</span>
            <span className="ml-auto tabular-nums text-fog">{Math.round(t.progress)}%</span>
          </span>
          <ProgressBar size="sm" value={t.progress / 100} label={t.label} />
          {t.detail && <span className="truncate text-[11px] text-fog" title={t.detail}>{t.detail}</span>}
        </div>
      ))}
    </aside>
  );
}
