import { describe, expect, it } from "vitest";
import { plural } from "./plural";

describe("plural", () => {
  it("uses the singular only for exactly one, so the UI never shows \"jogo(s)\"", () => {
    expect(plural(1, "jogo", "jogos")).toBe("1 jogo");
    expect(plural(0, "jogo", "jogos")).toBe("0 jogos");
    expect(plural(2, "conta", "contas")).toBe("2 contas");
  });

  it("formats large counts with pt-BR grouping", () => {
    expect(plural(1234, "jogo", "jogos")).toBe("1.234 jogos");
  });
});
