import { describe, expect, it } from "vitest";
import { game } from "./gameFactory";
import { uninstallQuestion, uninstallUriOf } from "./uninstall";

describe("uninstall", () => {
  const steam = game("pc", "steam", "Portal 2", 2011, "x", { i: true, store: 620 });
  const rom = game("snes", "roms", "Zelda", 1991, "x", { i: true, rom: "/roms/zelda.sfc" });
  const noId = game("pc", "steam", "Sem ID", 2020, "x", { i: true });

  it("only promises the store's own flow when there is one to open", () => {
    expect(uninstallUriOf(steam)).toBe("steam://uninstall/620");
    expect(uninstallQuestion(steam)).toContain("Steam");
    for (const g of [rom, noId]) {
      expect(uninstallUriOf(g)).toBeUndefined();
      expect(uninstallQuestion(g)).not.toMatch(/loja/i);
      expect(uninstallQuestion(g)).toContain("nenhum arquivo é apagado");
    }
  });
});
