import { describe, expect, it } from "vitest";
import { isTypingOutsideDialog, rovingIndex } from "./focus";

describe("isTypingOutsideDialog", () => {
  const el = (tagName: string, inDialog = false) => ({ tagName, isContentEditable: false, closest: () => (inDialog ? {} : null) });
  it("protects the search box from losing focus when typing opens the library", () => {
    expect(isTypingOutsideDialog(el("INPUT"))).toBe(true);
  });
  it("lets the new screen take focus from buttons and from a dialog that is closing", () => {
    expect(isTypingOutsideDialog(el("BUTTON"))).toBe(false);
    expect(isTypingOutsideDialog(el("INPUT", true))).toBe(false);
    expect(isTypingOutsideDialog(null)).toBe(false);
  });
});

describe("rovingIndex", () => {
  it("wraps with the arrows, jumps with Home/End and ignores other keys", () => {
    expect(rovingIndex("ArrowRight", 4, 5)).toBe(0);
    expect(rovingIndex("ArrowLeft", 0, 5)).toBe(4);
    expect(rovingIndex("ArrowDown", 1, 5)).toBe(2);
    expect(rovingIndex("ArrowUp", 1, 5)).toBe(0);
    expect(rovingIndex("Home", 3, 5)).toBe(0);
    expect(rovingIndex("End", 0, 5)).toBe(4);
    expect(rovingIndex("a", 0, 5)).toBeUndefined();
  });
});
