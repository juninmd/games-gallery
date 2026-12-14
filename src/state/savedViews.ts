import { create } from "zustand";
import { persist } from "zustand/middleware";
import { filterFromSearch, filterToSearch } from "../domain/filterUrl";
import { removeView, sanitizeSavedViews, saveView, type SavedView } from "../domain/savedViews";
import { appStorage } from "../platform/stateStorage";
import { useUi, VIEWS } from "./ui";

interface SavedViewsState {
  views: SavedView[];
  /** Saves the current screen and filter under `name`. */
  saveCurrent: (name: string) => void;
  remove: (id: string) => void;
  replace: (views: SavedView[]) => void;
}

export const useSavedViews = create<SavedViewsState>()(
  persist(
    (set) => ({
      views: [],
      saveCurrent: (name) => {
        const { view, filter } = useUi.getState();
        set((s) => ({ views: saveView(s.views, name, filterToSearch(view, filter), `v${Date.now().toString(36)}`) }));
      },
      remove: (id) => set((s) => ({ views: removeView(s.views, id) })),
      replace: (views) => set({ views: sanitizeSavedViews(views) }),
    }),
    {
      name: "games-gallery:views:v1",
      storage: appStorage(),
      version: 1,
      partialize: ({ views }) => ({ views }),
      merge: (persisted, current) => ({
        ...current,
        views: sanitizeSavedViews(typeof persisted === "object" && persisted !== null ? (persisted as Record<string, unknown>)["views"] : undefined),
      }),
    },
  ),
);

/** Opens a saved view: same screen, exactly the saved filter. */
export function openSavedView(view: SavedView) {
  const { view: screen, filter } = filterFromSearch(view.search, VIEWS);
  useUi.setState({ view: screen ?? "library", filter, selectedId: null });
}
