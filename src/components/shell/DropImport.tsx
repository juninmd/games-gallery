import { DropOverlay } from "@juninmd/sonido";
import { ImageDown } from "lucide-react";
import { useEffect, useState } from "react";
import { classifyDrop } from "../../domain/drop";
import { plural } from "../../domain/plural";
import { planRomImport } from "../../domain/scan/plan";
import { importCoverFile } from "../../platform/covers";
import { isTauri } from "../../platform/runtime";
import { useLibrary } from "../../state/library";
import { useUi } from "../../state/ui";
import { errorText } from "../../domain/guards";

async function handleDrop(paths: string[]) {
  const { toast, selectedId } = useUi.getState();
  const plan = classifyDrop(paths);
  const notes: string[] = [];

  if (plan.roms.length) {
    const library = useLibrary.getState();
    const items = planRomImport(plan.roms, library.games, (p) => p);
    library.importItems(items, { kind: "roms", name: "Arrastar e soltar" });
    const changed = items.filter((i) => i.kind !== "same").length;
    notes.push(changed ? plural(changed, "ROM importada", "ROMs importadas") : "nada novo: essas ROMs já estão na biblioteca");
  }
  if (plan.covers.length) {
    if (!selectedId) notes.push("abra um jogo e solte a imagem para trocar a capa");
    else {
      try {
        useLibrary.getState().patchGame(selectedId, { coverUrl: await importCoverFile(plan.covers[0]!) });
        notes.push("capa atualizada");
      } catch (e) {
        notes.push(errorText(e));
      }
    }
  }
  if (plan.ignored) notes.push(plural(plan.ignored, "arquivo ignorado", "arquivos ignorados"));
  if (notes.length) toast(notes.join(" · ").replace(/^./, (c) => c.toUpperCase()));
}

/**
 * Desktop only: files dropped anywhere on the window. The paths come from the native drop event,
 * not from the page's `drop` handler, so the WebView never reads the files itself.
 */
export function DropImport() {
  const [over, setOver] = useState(false);
  const gameOpen = useUi((s) => s.selectedId !== null);

  useEffect(() => {
    if (!isTauri()) return;
    let off: (() => void) | undefined;
    let live = true;
    void import("@tauri-apps/api/webview").then(async ({ getCurrentWebview }) => {
      const unlisten = await getCurrentWebview().onDragDropEvent(({ payload }) => {
        if (payload.type === "enter") setOver(true);
        else if (payload.type === "leave") setOver(false);
        else if (payload.type === "drop") { setOver(false); void handleDrop(payload.paths); }
      });
      if (live) off = unlisten; else unlisten();
    });
    return () => { live = false; off?.(); };
  }, []);

  if (!isTauri()) return null;
  return (
    <DropOverlay
      active={over}
      icon={<ImageDown size={40} />}
      label="Solte para importar"
      hint={`ROMs entram na biblioteca${gameOpen ? "; uma imagem vira a capa deste jogo" : ". Abra um jogo para soltar uma capa"}.`}
    />
  );
}
