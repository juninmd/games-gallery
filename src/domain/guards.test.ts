import { describe, expect, it } from "vitest";
import { arr, errorText, isObj, str } from "./guards";

describe("guards", () => {
  it("treats only plain objects as records: arrays and null are not", () => {
    expect(isObj({ a: 1 })).toBe(true);
    expect(isObj([])).toBe(false);
    expect(isObj(null)).toBe(false);
    expect(isObj("x")).toBe(false);
  });

  it("drops non-arrays and empty strings instead of trusting them", () => {
    expect(arr({ length: 1 })).toEqual([]);
    expect(arr([1])).toEqual([1]);
    expect(str("")).toBeUndefined();
    expect(str(42)).toBeUndefined();
    expect(str("ok")).toBe("ok");
  });

  it("shows the message of an Error and stringifies anything else thrown", () => {
    expect(errorText(new Error("falhou"))).toBe("falhou");
    expect(errorText("HTTP 500")).toBe("HTTP 500");
    expect(errorText(undefined)).toBe("undefined");
  });
});
