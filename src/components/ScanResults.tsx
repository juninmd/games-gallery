import { Badge, Button, Checkbox } from "@juninmd/sonido";
import { Download } from "lucide-react";
import { useMemo, useState } from "react";
import { EMULATOR_BY_ID } from "../domain/emulators";
import { plural } from "../domain/plural";
import type { ImportItem } from "../domain/scan/plan";
import { useLibrary } from "../state/library";
import { useTasks } from "../state/tasks";
import { PlatformTag } from "./Badges";

const KIND_LABEL = { new: "Novo", link: "Vincular", same: "Já importado" } as const;
const KIND_TONE = { new: "success", link: "warning", same: "neutral" } as const;
const PAGE_SIZE = 100;

function NeededEmulators({ items }: { items: ImportItem[] }) {
  const installed = useLibrary((s) => s.emulators);
  const install = useLibrary((s) => s.installEmulator);
  const tasks = useTasks((s) => s.tasks);
  const counts = new Map<string, number>();
  for (const i of items) if (i.emulatorId) counts.set(i.emulatorId, (counts.get(i.emulatorId) ?? 0) + 1);
  if (!counts.size) return null;

  return (
    <div className="needed">
      <h4>Emuladores usados por esta seleção</h4>
      <ul className="plain">
        {[...counts].map(([id, n]) => (
          <li key={id} className="inline-row">
            <strong>{EMULATOR_BY_ID[id]?.name}</strong>
            <span className="muted small">{plural(n, "jogo", "jogos")}</span>
            {installed[id] ? (
              <Badge tone="success">instalado</Badge>
            ) : (
              <Button variant="secondary" disabled={!!tasks[`emu:${id}`]} onClick={() => void install(id)}>
                <Download size={14} aria-hidden /> Instalar
              </Button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

interface Props {
  title: string;
  items: ImportItem[];
  notes: string[];
  onImport: (selected: ImportItem[]) => void;
  onCancel: () => void;
}

export function ScanResults({ title, items, notes, onImport, onCancel }: Props) {
  const [off, setOff] = useState<Set<string>>(() => new Set(items.filter((i) => i.kind === "same").map((i) => i.key)));
  const [page, setPage] = useState(0);
  const selected = useMemo(() => items.filter((i) => !off.has(i.key)), [items, off]);
  const pageCount = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount - 1);
  const pageStart = currentPage * PAGE_SIZE;
  const pageItems = items.slice(pageStart, pageStart + PAGE_SIZE);
  const allPageSelected = pageItems.length > 0 && pageItems.every((item) => !off.has(item.key));
  const toggle = (key: string) =>
    setOff((prev) => {
      const next = new Set(prev);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  const togglePage = () => setOff((prev) => {
    const next = new Set(prev);
    for (const item of pageItems) {
      if (allPageSelected) next.add(item.key);
      else next.delete(item.key);
    }
    return next;
  });
  const changes = selected.filter((i) => i.kind !== "same").length;
  const count = (k: ImportItem["kind"]) => items.filter((i) => i.kind === k).length;

  return (
    <section className="panel scan-results" aria-label="Resultado da varredura">
      <h3>{title}</h3>
      <p className="muted small">{count("new")} novos · {count("link")} a vincular · {count("same")} já importados</p>
      {notes.map((n) => <p key={n} className="note warn">{n}</p>)}
      {!items.length && <p className="empty">Nada reconhecido nesta pasta.</p>}
      {items.length > 0 && <p className="muted small scan-selection-note" role="status" aria-live="polite">
        Mostrando {pageStart + 1}–{pageStart + pageItems.length} de {items.length}. Seleção em todas as páginas: {selected.length} marcados ({changes} para importar).
      </p>}
      {items.length > 0 && <div className="scan-review-controls">
        <Checkbox className="scan-select-page" label="Selecionar página atual" checked={allPageSelected} onChange={togglePage} />
        {pageCount > 1 && <nav className="scan-pagination" aria-label="Páginas dos resultados da varredura">
          <Button variant="ghost" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Anterior</Button>
          <span aria-live="polite">Página {currentPage + 1} de {pageCount}</span>
          <Button variant="ghost" disabled={currentPage + 1 >= pageCount} onClick={() => setPage(currentPage + 1)}>Próxima</Button>
        </nav>}
      </div>}
      <div className="scan-list" role="list">
        {pageItems.map((i) => (
          <div key={i.key} className="scan-row" role="listitem" title={i.romPath}>
            <Checkbox className="scan-title" label={i.title} checked={!off.has(i.key)} onChange={() => toggle(i.key)} />
            <PlatformTag id={i.platformId} />
            <Badge tone={KIND_TONE[i.kind]}>{KIND_LABEL[i.kind]}</Badge>
            {(i.variants ?? 1) > 1 && <Badge tone="violet">{i.variants} versões</Badge>}
            {i.warning && <Badge tone="warning" className="scan-warning" title={i.warning} aria-label={i.warning}>Verificação</Badge>}
            <span className="muted small scan-emu">{i.emulatorId ? EMULATOR_BY_ID[i.emulatorId]?.name.split(" (")[0] : ""}</span>
          </div>
        ))}
      </div>
      <NeededEmulators items={selected} />
      <div className="actions">
        <Button variant="primary" disabled={!changes} onClick={() => onImport(selected)}>
          Importar {changes} {changes === 1 ? "item" : "itens"}
        </Button>
        <Button variant="ghost" onClick={onCancel}>Descartar</Button>
      </div>
    </section>
  );
}
