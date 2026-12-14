import { describe, expect, it } from "vitest";
import { EMPTY_FILTER } from "./filter";
import { filterFromSearch, filterToSearch } from "./filterUrl";
import { MAX_SAVED_VIEWS, removeView, sanitizeSavedViews, saveView } from "./savedViews";

describe("saved views", () => {
  it("round-trips a filter through the saved query string", () => {
    const filter = { ...EMPTY_FILTER, platformId: "snes", status: "backlog" as const, installedOnly: true };
    const [view] = saveView([], "Retrô para hoje", filterToSearch("library", filter), "v1");
    expect(filterFromSearch(view!.search, ["library"]).filter).toEqual(filter);
  });
  it("saving the same filter again renames it instead of duplicating", () => {
    const list = saveView(saveView([], "A", "?platform=snes", "v1"), "B", "?platform=snes", "v2");
    expect(list).toEqual([{ id: "v1", name: "B", search: "?platform=snes" }]);
  });
  it("rejects empty names and non-query strings", () => {
    expect(saveView([], "   ", "?q=x", "v1")).toEqual([]);
    expect(saveView([], "x", "javascript:alert(1)", "v1")).toEqual([]);
  });
  it("is bounded and removable", () => {
    let list = [] as ReturnType<typeof saveView>;
    for (let i = 0; i < MAX_SAVED_VIEWS + 5; i++) list = saveView(list, `v${i}`, `?q=${i}`, `id${i}`);
    expect(list).toHaveLength(MAX_SAVED_VIEWS);
    expect(removeView(list, "id34").map((v) => v.id)).not.toContain("id34");
  });
  it("sanitizes untrusted lists", () => {
    expect(sanitizeSavedViews([{ id: "a", name: "ok", search: "?q=1" }, { id: "a", name: "dup", search: "" }, { id: "b", name: "x", search: "http://x" }, 3])).toEqual([{ id: "a", name: "ok", search: "?q=1" }]);
    expect(sanitizeSavedViews({})).toEqual([]);
  });
});

describe("saved views in a backup", () => {
  it("are exported, validated on import and kept by a merge", async () => {
    const { exportBackup, parseBackup } = await import("./backup");
    const { mergeBackup } = await import("./backupMerge");
    const views = [{ id: "v1", name: "Retrô", search: "?platform=snes" }, { id: "v2", name: "x", search: "bad" }];
    const r = parseBackup(exportBackup({ games: [], scans: [], settings: {}, savedViews: views }));
    expect(r.ok && r.data.savedViews).toEqual([views[0]]);
    const merged = mergeBackup({ games: [], scans: [], settings: {}, savedViews: [{ id: "a", name: "Minha", search: "?platform=snes" }] }, { games: [], scans: [], settings: {}, savedViews: [views[0]!] });
    expect(merged.savedViews).toEqual([{ id: "a", name: "Minha", search: "?platform=snes" }]);
  });
});
