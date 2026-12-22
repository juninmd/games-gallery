import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LibraryState } from "./library";

const native = vi.hoisted(() => ({ outcome: { code: 0, cancelled: false } }));
vi.mock("../platform/runtime", () => ({ isTauri: () => true }));
vi.mock("../platform/native", () => ({
  nativeAvailable: () => true,
  onEmulatorOutput: async () => () => {},
  emulatorInstall: async () => native.outcome,
  emulatorUninstall: async () => native.outcome,
  emulatorCancel: async () => true,
  detectEmulators: async () => ({}),
}));

const { emulatorActions } = await import("./libraryEmulators");
const { useUi } = await import("./ui");

const get = () => ({ emulatorPaths: {}, settings: { emulatorsDir: "" }, refreshEmulators: async () => {} }) as unknown as LibraryState;
const actions = emulatorActions(() => {}, get);
const messages = () => useUi.getState().toasts.map((t) => t.msg);

beforeEach(() => {
  vi.stubGlobal("window", { confirm: () => true });
  useUi.setState({ toasts: [] });
});

describe("package manager outcome", () => {
  it.each(["installEmulator", "uninstallEmulator"] as const)("%s stopped by the user is not reported as a failure", async (action) => {
    native.outcome = { code: -1, cancelled: true };
    await actions[action]("duckstation");
    expect(messages()).toEqual([]);
  });

  it.each(["installEmulator", "uninstallEmulator"] as const)("%s still reports a real failure", async (action) => {
    native.outcome = { code: 7, cancelled: false };
    await actions[action]("duckstation");
    expect(messages().join()).toContain("código 7");
  });
});
