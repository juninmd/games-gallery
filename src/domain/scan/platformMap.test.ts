import { describe, expect, it } from "vitest";
import { AMBIGUOUS_EXT, UNIQUE_EXT } from "./platformMap";
import romHash from "../../../src-tauri/src/rom_hash.rs?raw";

describe("ROM extensions", () => {
  it("are all hashable by rom_crc32, which refuses any other file type", () => {
    const list = romHash.slice(romHash.indexOf("const ROM_EXT"), romHash.indexOf("];", romHash.indexOf("const ROM_EXT")));
    const rust = new Set([...list.matchAll(/"([a-z0-9]+)"/g)].map((m) => m[1] ?? ""));
    const scanned = [...Object.keys(UNIQUE_EXT), ...AMBIGUOUS_EXT].filter((e) => !["zip", "7z", "rar"].includes(e));
    expect(scanned.filter((e) => !rust.has(e))).toEqual([]);
    expect([...rust].filter((e) => !scanned.includes(e))).toEqual([]);
  });
});
