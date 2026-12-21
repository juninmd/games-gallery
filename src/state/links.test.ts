import { beforeEach, describe, expect, it, vi } from "vitest";

const openExternal = vi.fn<(url: string) => Promise<boolean>>();
vi.mock("../platform/runtime", () => ({ openExternal: (url: string) => openExternal(url) }));

const { openLink } = await import("./links");
const { useUi } = await import("./ui");

describe("openLink", () => {
  const toast = vi.fn();
  beforeEach(() => {
    toast.mockReset();
    openExternal.mockReset();
    useUi.setState({ toast });
  });

  it("opens silently when the host is allowed", async () => {
    openExternal.mockResolvedValue(true);
    expect(await openLink("https://store.steampowered.com/app/1")).toBe(true);
    expect(toast).not.toHaveBeenCalled();
  });

  it("tells the user when the link is outside the allow-list instead of doing nothing", async () => {
    openExternal.mockResolvedValue(false);
    expect(await openLink("https://evil.example")).toBe(false);
    expect(toast).toHaveBeenCalledWith("Link bloqueado: endereço fora da lista permitida");
  });

  it("turns an opener failure into a readable toast, not an unhandled rejection", async () => {
    openExternal.mockRejectedValue(new Error("sem permissão"));
    expect(await openLink("https://store.steampowered.com")).toBe(false);
    expect(toast).toHaveBeenCalledWith("Não foi possível abrir: sem permissão");
  });
});
