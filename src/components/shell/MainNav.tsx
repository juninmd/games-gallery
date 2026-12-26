import { Dialog, NavRail } from "@juninmd/sonido";
import { Ellipsis } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { groupGames } from "../../domain/duplicates";
import { useLibrary } from "../../state/library";
import { usePriceAlerts } from "../../state/priceAlerts";
import { useUi, type View } from "../../state/ui";
import { useUpdates } from "../../state/updates";
import { CENTRAL_VIEWS, DOCK_GROUPS, DOCK_ITEMS, isCentral } from "../nav";
import { withViewTransition } from "./ambient";
import { isTyping } from "./focus";
import { useShellLayout } from "./useShellLayout";

/** The Central reopens on the system screen used last. */
let lastCentral: View = "connections";

/** Mobile dock: four primary destinations plus a More sheet for the rest. */
const MOBILE_PRIMARY: readonly View[] = ["library", "installed", "board", "deals"];
const MOBILE_LABELS: Partial<Record<View, string>> = { board: "Backlog", deals: "Ofertas" };
const mobilePrimary = DOCK_ITEMS.filter((item) => MOBILE_PRIMARY.includes(item.view));
const mobileMore = DOCK_ITEMS.filter((item) => !MOBILE_PRIMARY.includes(item.view));

/** Navigation: Sonido's NavRail from 768px, a docked five-slot bar with a More sheet below; keys 1–9 jump. */
export function MainNav() {
  const view = useUi((s) => s.view);
  const go = useUi((s) => s.go);
  const games = useLibrary((s) => s.games);
  const alertCount = usePriceAlerts((s) => s.hits.length);
  const updateReady = useUpdates((s) => s.phase === "available");
  const layout = useShellLayout();
  const [moreOpen, setMoreOpen] = useState(false);

  if (isCentral(view)) lastCentral = view;
  const current: View = isCentral(view) ? "connections" : view;

  const counts = useMemo<Partial<Record<View, number>>>(() => {
    const groups = groupGames(games);
    return {
      board: groups.filter((x) => x.primary.status === "backlog" || x.primary.status === "wishlist").length,
      ...(alertCount ? { deals: alertCount } : {}),
    };
  }, [games, alertCount]);

  const open = (target: View) => {
    const next = target === "connections" ? lastCentral : target;
    setMoreOpen(false);
    if (next === view) return;
    withViewTransition(() => go(next));
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target) || document.querySelector("dialog[open]")) return;
      const i = Number(e.key);
      const item = Number.isInteger(i) && i >= 1 ? DOCK_ITEMS[i - 1] : undefined;
      if (!item) return;
      e.preventDefault();
      open(item.view);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const label = (view: View, text: string) => (view === "connections" ? `Central: ${CENTRAL_VIEWS.length} telas do sistema` : text);
  const countText = (n?: number) => (n ? (n > 99 ? "99+" : String(n)) : null);

  if (layout === "tabs") {
    const inMore = mobileMore.some((item) => item.view === current);
    return (
      <>
        <nav className="mobile-nav" aria-label="Navegação principal">
          {mobilePrimary.map((item) => {
            const count = counts[item.view];
            return (
              <button
                key={item.view}
                type="button"
                className="mobile-nav__item"
                aria-current={current === item.view ? "page" : undefined}
                aria-label={`${label(item.view, item.label)}${count ? `, ${count}` : ""}`}
                onClick={() => open(item.view)}
              >
                <span className="mobile-nav__icon" aria-hidden>{item.icon}</span>
                <span className="mobile-nav__label">{MOBILE_LABELS[item.view] ?? item.label}</span>
                {count ? <span className="mobile-nav__badge" aria-hidden>{countText(count)}</span> : null}
              </button>
            );
          })}
          <button
            type="button"
            className="mobile-nav__item"
            aria-current={inMore ? "page" : undefined}
            aria-haspopup="dialog"
            aria-expanded={moreOpen}
            aria-controls="mobile-more-grid"
            onClick={() => setMoreOpen(true)}
          >
            <span className="mobile-nav__icon" aria-hidden><Ellipsis size={18} /></span>
            <span className="mobile-nav__label">Mais</span>
          </button>
        </nav>
        <Dialog
          open={moreOpen}
          onClose={() => setMoreOpen(false)}
          title="Mais telas"
          description="Telas secundárias e a Central do sistema."
          variant="drawer"
          side="bottom"
          className="mobile-more"
          portal
        >
          <div id="mobile-more-grid" className="mobile-more__grid">
            {mobileMore.map((item) => {
              const count = counts[item.view];
              return (
                <button
                  key={item.view}
                  type="button"
                  className="mobile-more__item"
                  aria-current={current === item.view ? "page" : undefined}
                  aria-label={`${label(item.view, item.label)}${count ? `, ${count}` : ""}`}
                  onClick={() => open(item.view)}
                >
                  <span className="mobile-more__icon" aria-hidden>{item.icon}</span>
                  <span className="mobile-more__label">{item.label}</span>
                  {count ? <span className="mobile-more__badge">{countText(count)}</span> : null}
                  {item.view === "connections" && updateReady ? <span className="mobile-more__badge" aria-hidden>•</span> : null}
                </button>
              );
            })}
          </div>
        </Dialog>
      </>
    );
  }

  const groups = DOCK_GROUPS.map((group) => ({
    items: group.map((item) => {
      const count = counts[item.view];
      const index = DOCK_ITEMS.indexOf(item) + 1;
      const badge = item.view === "connections" && updateReady ? "•" : count ? (count > 99 ? "99+" : count) : undefined;
      return { key: item.view, label: `${label(item.view, item.label)} (tecla ${index})`, icon: item.icon, badge };
    }),
  }));
  return <NavRail className="main-rail" groups={groups} value={current} onChange={open} compact label="Navegação principal" />;
}
