import { afterEach, describe, expect, it, vi } from "vitest";
import { DEV_PROXY, httpGetJson, httpGetText, readCapped, resolveRequestUrl } from "./http";
import viteConfig from "../../vite.config.ts?raw";

describe("dev proxy table", () => {
  it("has no prefix that is a prefix of another (Vite matches keys with startsWith)", () => {
    const prefixes = Object.values(DEV_PROXY).map((p) => `${p}/`);
    for (const a of prefixes) for (const b of prefixes) if (a !== b) expect(b.startsWith(a), `${a} shadows ${b}`).toBe(false);
  });
  it("matches the prefixes configured in vite.config.ts", () => {
    for (const p of Object.values(DEV_PROXY)) expect(viteConfig).toContain(`"${p}": proxy(`);
  });
});

describe("resolveRequestUrl", () => {
  it("routes allowed hosts through the dev proxy in the browser", () => {
    expect(resolveRequestUrl("https://store.steampowered.com/appreviews/620?json=1", false)).toBe("/proxy/steamstore/appreviews/620?json=1");
  });

  it("keeps the real URL under Tauri (the HTTP plugin scope is the allow-list)", () => {
    const u = "https://api.rawg.io/api/games?search=hades";
    expect(resolveRequestUrl(u, true)).toBe(u);
  });

  it("also routes the Epic free-games backend and the PlayStation Blog", () => {
    expect(resolveRequestUrl("https://store-site-backend-static.ak.epicgames.com/freeGamesPromotions?locale=pt-BR", false)).toBe("/proxy/epic/freeGamesPromotions?locale=pt-BR");
    expect(resolveRequestUrl("https://blog.playstation.com/feed/?paged=2", false)).toBe("/proxy/psblog/feed/?paged=2");
  });

  it("rejects unknown hosts, plain http and lookalike hosts", () => {
    for (const bad of ["https://evil.example/x", "http://store.steampowered.com/x", "https://store.steampowered.com.evil.io/x", "https://api.rawg.io@evil.io/x"]) {
      expect(() => resolveRequestUrl(bad, false), bad).toThrow();
    }
  });
});

describe("readCapped", () => {
  it("stops reading and cancels the stream once the cap is reached", async () => {
    let pulled = 0;
    let cancelled = false;
    const body = new ReadableStream<Uint8Array>({
      pull(c) { pulled++; c.enqueue(new TextEncoder().encode("x".repeat(100))); },
      cancel() { cancelled = true; },
    });
    const text = await readCapped(new Response(body), 250);
    expect(text).toHaveLength(250);
    expect(pulled).toBeLessThan(10);
    expect(cancelled).toBe(true);
  });
  it("returns short bodies whole", async () => {
    expect(await readCapped(new Response("hello"), 100)).toBe("hello");
  });
  const multibyte = () => {
    const bytes = new TextEncoder().encode("café🎮x");
    return new Response(new ReadableStream<Uint8Array>({ start(c) { c.enqueue(bytes.slice(0, 4)); c.enqueue(bytes.slice(4)); c.close(); } }));
  };
  it("caps bytes, not UTF-16 characters, decoding across chunks", async () => {
    // "café🎮" is 6 UTF-16 units but 9 bytes: a character cap let 4-byte characters double the memory.
    expect(await readCapped(multibyte(), 9)).toBe("café🎮");
  });
  it("drops a character cut by the cap instead of returning a replacement char", async () => {
    expect(await readCapped(multibyte(), 8)).toBe("café");
  });
  it("reads nothing from a null body", async () => {
    expect(await readCapped(new Response(null), 100)).toBe("");
  });
});

describe("bounded HTTP requests", () => {
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it("times out a fetch that never resolves", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>(() => undefined)));
    const request = httpGetJson("https://api.rawg.io/api/games");
    const assertion = expect(request).rejects.toThrow("Tempo limite");
    await vi.advanceTimersByTimeAsync(30_001);
    await assertion;
    expect(vi.getTimerCount()).toBe(0);
  });

  it("disposes a response that arrives after its request timed out", async () => {
    vi.useFakeTimers();
    let deliver!: (response: Response) => void;
    let cancelled = false;
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>((resolve) => { deliver = resolve; })));
    const request = httpGetJson("https://api.rawg.io/api/games");
    const assertion = expect(request).rejects.toThrow("Tempo limite");
    await vi.advanceTimersByTimeAsync(30_001);
    await assertion;
    const body = new ReadableStream<Uint8Array>({ start(c) { c.enqueue(new TextEncoder().encode("{}")); }, cancel() { cancelled = true; } });
    deliver(new Response(body));
    await Promise.resolve();
    await Promise.resolve();
    expect(cancelled).toBe(true);
  });

  it("times out a stalled body even when the stream ignores abort", async () => {
    vi.useFakeTimers();
    let cancelled = false;
    const body = new ReadableStream<Uint8Array>({ pull() { return new Promise(() => undefined); }, cancel() { cancelled = true; } });
    vi.stubGlobal("fetch", vi.fn(async () => new Response(body)));
    const request = httpGetJson("https://api.rawg.io/api/games");
    const assertion = expect(request).rejects.toThrow("Tempo limite");
    await vi.advanceTimersByTimeAsync(30_001);
    await assertion;
    expect(vi.getTimerCount()).toBe(0);
    expect(cancelled).toBe(true);
  });

  it("times out and cancels stalled RSS reads", async () => {
    vi.useFakeTimers();
    let cancelled = false;
    const body = new ReadableStream<Uint8Array>({ pull() { return new Promise(() => undefined); }, cancel() { cancelled = true; } });
    vi.stubGlobal("fetch", vi.fn(async () => new Response(body)));
    const request = httpGetText("https://blog.playstation.com/feed/");
    const assertion = expect(request).rejects.toThrow("Tempo limite");
    await vi.advanceTimersByTimeAsync(30_001);
    await assertion;
    expect(cancelled).toBe(true);
  });

  it("surfaces a blocked host instead of masking it as a network failure", async () => {
    vi.stubGlobal("fetch", vi.fn());
    await expect(httpGetJson("https://evil.example/x")).rejects.toThrow("Host não permitido");
    await expect(httpGetJson("not a url")).rejects.toThrow("Host não permitido");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("rejects JSON responses over the byte limit", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ value: "x".repeat(4 * 1024 * 1024) }))));
    await expect(httpGetJson("https://api.rawg.io/api/games")).rejects.toThrow("limite");
  });

  it("clears the deadline after a successful response", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ ok: true })));
    await expect(httpGetJson("https://api.rawg.io/api/games")).resolves.toEqual({ ok: true });
    expect(vi.getTimerCount()).toBe(0);
  });

  it("removes abort listeners after each successful streamed chunk", async () => {
    let activeListeners = 0;
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => {
      const signal = init.signal!;
      const add = signal.addEventListener.bind(signal);
      const remove = signal.removeEventListener.bind(signal);
      signal.addEventListener = ((type: string, listener: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions) => {
        if (type === "abort") activeListeners++;
        add(type, listener, options);
      }) as typeof signal.addEventListener;
      signal.removeEventListener = ((type: string, listener: EventListenerOrEventListenerObject, options?: boolean | EventListenerOptions) => {
        if (type === "abort") activeListeners--;
        remove(type, listener, options);
      }) as typeof signal.removeEventListener;
      return new Response(new ReadableStream<Uint8Array>({
        start(c) { for (let i = 0; i < 1000; i++) c.enqueue(new TextEncoder().encode(" ")); c.enqueue(new TextEncoder().encode("{}")); c.close(); },
      }));
    }));
    await expect(httpGetJson("https://api.rawg.io/api/games")).resolves.toEqual({});
    expect(activeListeners).toBe(0);
  });
});

describe("offline detection from requests", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("goes offline after two network failures and back online when any server answers", async () => {
    const { offlineNow } = await import("./netStatus");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    await expect(httpGetJson("https://api.rawg.io/a")).rejects.toThrow("Solicitação de rede falhou");
    expect(offlineNow()).toBe(false);
    await expect(httpGetJson("https://api.rawg.io/a")).rejects.toThrow();
    expect(offlineNow()).toBe(true);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 503 })));
    await expect(httpGetJson("https://api.rawg.io/a")).rejects.toThrow("HTTP 503");
    expect(offlineNow()).toBe(false);
  });
});
