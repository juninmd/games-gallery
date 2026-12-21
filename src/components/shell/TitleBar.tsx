import { TitleBar as SonidoTitleBar } from "@juninmd/sonido";
import { useEffect, useState } from "react";
import { isTauri } from "../../platform/runtime";

const win = async () => (await import("@tauri-apps/api/window")).getCurrentWindow();

/** Desktop only: the window has no native frame, so Sonido's bar moves it and its edges resize it. */
export function TitleBar() {
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    if (!isTauri()) return;
    let off: (() => void) | undefined;
    let live = true;
    void win().then(async (w) => {
      const sync = () => void w.isMaximized().then((m) => live && setMaximized(m));
      sync();
      const unlisten = await w.onResized(sync);
      if (live) off = unlisten; else unlisten();
    });
    return () => { live = false; off?.(); };
  }, []);

  if (!isTauri()) return null;

  return (
    <SonidoTitleBar
      className="app-titlebar"
      title="Games Gallery"
      maximized={maximized}
      onMinimize={() => void win().then((w) => w.minimize())}
      onToggleMaximize={() => void win().then((w) => w.toggleMaximize())}
      onClose={() => void win().then((w) => w.close())}
      onResizeStart={(edge) => void win().then((w) => w.startResizeDragging(edge))}
    />
  );
}
