import { describe, expect, it } from "vitest";
import { formatHours, parseHours, parseYear } from "./numberFields";

describe("parseHours", () => {
  it("treats an empty field as still being typed, so clearing never saves 0", () => {
    expect(parseHours("")).toBeUndefined();
    expect(parseHours("  ")).toBeUndefined();
    expect(parseHours("abc")).toBeUndefined();
  });
  it("accepts both decimal separators, rounds to a tenth and keeps the bounds", () => {
    expect(parseHours("7")).toBe(7);
    expect(parseHours("1,25")).toBe(1.3);
    expect(parseHours("-3")).toBe(0);
    expect(parseHours("99999999")).toBe(1_000_000);
  });
});

describe("parseYear", () => {
  it("lets the year stay unknown and explains a bad one in pt-BR", () => {
    expect(parseYear("")).toEqual({ year: 0 });
    expect(parseYear("1998")).toEqual({ year: 1998 });
    for (const bad of ["1969", "2101", "19", "1998.5"]) expect(parseYear(bad)).toEqual({ error: "De 1970 a 2100, ou vazio." });
  });
});

describe("formatHours", () => {
  it("hides floating point noise from summed hours", () => {
    expect(formatHours(0.1 + 0.2 + 0.9)).toBe("1,2 h");
    expect(formatHours(1234.5)).toBe("1.234,5 h");
  });
});
