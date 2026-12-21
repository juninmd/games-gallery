import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

describe("CSS cascade layers", () => {
  it("declares the app layers before Sonido's, so the app's button reset cannot strip Sonido buttons", () => {
    const main = read("../main.tsx");
    const layers = main.indexOf('"./styles/layers.css"');
    expect(layers).toBeGreaterThan(-1);
    expect(layers).toBeLessThan(main.indexOf('"@juninmd/sonido/styles.css"'));
    expect(layers).toBeLessThan(main.indexOf('"./styles/theme.css"'));
  });

  it("ranks Sonido last, above every app layer that theme.css uses", () => {
    const order = /^@layer ([^;{]+);/m.exec(read("./layers.css"))?.[1]?.split(",").map((s) => s.trim()) ?? [];
    expect(order.at(-1)).toBe("sonido");
    const used = /^@layer ([^;{]+);/m.exec(read("./theme.css"))?.[1]?.split(",").map((s) => s.trim()) ?? [];
    expect(used.length).toBeGreaterThan(0);
    for (const layer of used) expect(order.indexOf(layer)).toBeGreaterThan(-1);
  });
});
