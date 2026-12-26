import { useEffect } from "react";
import { useUi } from "../../state/ui";

/** Global shortcuts stay in the shell so lazy dialog chunks never take their listeners with them. */
export function GlobalHotkeys() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        const state = useUi.getState();
        state.setPaletteOpen(!state.paletteOpen);
        return;
      }
      if (e.key !== "?" || e.metaKey || e.ctrlKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      e.preventDefault();
      const state = useUi.getState();
      state.setShortcutsOpen(!state.shortcutsOpen);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return null;
}
