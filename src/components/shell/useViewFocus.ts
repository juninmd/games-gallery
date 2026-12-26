import { useEffect, useRef, type RefObject } from "react";
import type { View } from "../../state/ui";
import { viewTitle } from "../nav";
import { isTypingOutsideDialog } from "./focus";

/**
 * Client-side navigation never moves focus: after a screen change, title the window and
 * focus the new screen's h1 (lazy screens mount later, so wait for it to appear).
 */
export function useViewFocus(view: View, stage: RefObject<HTMLElement | null>) {
  const previous = useRef(view);
  useEffect(() => {
    document.title = viewTitle(view);
    // Same view on mount (including StrictMode's second effect run): initial load is not a navigation.
    if (previous.current === view) return;
    previous.current = view;
    const root = stage.current;
    // Focus still inside the stage (e.g. on the Central tabs that survive the switch): keep it there.
    if (!root || root.contains(document.activeElement)) return;
    const focusHeading = () => {
      // Searching from another screen opens the library mid-word: the rest of the word belongs to the field.
      if (isTypingOutsideDialog(document.activeElement as HTMLElement | null)) return true;
      // The person got into the screen before its heading did: moving the focus now would take it from them.
      if (root.contains(document.activeElement)) return true;
      const h1 = root.querySelector("h1");
      if (!h1) return false;
      h1.tabIndex = -1;
      h1.focus({ preventScroll: true });
      return true;
    };
    if (focusHeading()) return;
    const observer = new MutationObserver(() => { if (focusHeading()) observer.disconnect(); });
    observer.observe(root, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [view, stage]);
}
