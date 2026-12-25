// README screenshots of the real app with an invented library.
// Usage: pnpm shots   (builds, serves dist with `vite preview` and writes docs/screenshots/*.png)
import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";
import { preview } from "vite";
import { COVER_HOST, coverSvg } from "./covers.mjs";
import { fixture, TITLES } from "./fixture.mjs";

const OUT = "docs/screenshots";
// Use the preinstalled browser when Playwright's own download is absent (CI containers, sandboxes).
const executablePath = process.env.PW_CHROMIUM ?? (existsSync("/opt/pw-browsers/chromium") ? "/opt/pw-browsers/chromium" : undefined);

const nav = (label) => (page) => page.getByRole("button", { name: label }).first().click();
/** Skip past the hero so the games are in frame. */
const pastHero = (page) => page.evaluate(() => {
  const main = document.querySelector(".main");
  const bar = document.querySelector(".library-bar");
  if (main && bar) main.scrollTop = bar.getBoundingClientRect().top + main.scrollTop - 120;
});

/** name, localStorage density, theme, width, what to do before the picture */
const SHOTS = [
  { name: "library-dark-1280", density: "rails" },
  { name: "library-light-1280", density: "rails", theme: "light" },
  { name: "library-dark-760", width: 760, act: pastHero },
  { name: "library-light-760", width: 760, theme: "light", act: pastHero },
  { name: "grid", act: pastHero },
  { name: "list", density: "list", act: pastHero },
  { name: "boxes", density: "boxes", act: pastHero },
  { name: "search", act: async (page) => {
    await page.locator(".omni input").first().click();
    await page.keyboard.type("zerado roms ");
  } },
  { name: "detail", density: "rails", act: (page) => page.getByRole("button", { name: "Ver detalhes" }).first().click() },
  { name: "play", act: async (page) => {
    await page.locator(".game-card").filter({ hasText: "Golden Circus" }).getByRole("button").first().click();
    await page.getByRole("tab", { name: "Jogar" }).click();
    await page.locator("dialog .cmd").first().evaluate((el) => el.scrollIntoView({ block: "center" }));
  } },
  { name: "board", act: nav("Quero jogar") },
  { name: "platforms", act: nav("Plataformas") },
  { name: "stats", act: nav("Estatísticas") },
  { name: "emulators", act: async (page) => {
    await nav("Central")(page);
    await page.getByRole("tab", { name: "Emuladores" }).click();
  } },
];

const server = await preview({ preview: { port: 4179, strictPort: true }, logLevel: "error" });
const url = server.resolvedUrls?.local[0] ?? "http://localhost:4179/";
const browser = await chromium.launch(executablePath ? { executablePath } : {});
try {
  await mkdir(OUT, { recursive: true });
  for (const { name, density = "comfortable", theme = "dark", width = 1280, act } of SHOTS) {
    const context = await browser.newContext({ viewport: { width, height: 860 }, deviceScaleFactor: 1, reducedMotion: "reduce", colorScheme: theme, locale: "pt-BR" });
    await context.addInitScript((items) => {
      for (const [k, v] of Object.entries(items)) localStorage.setItem(k, v);
      sessionStorage.setItem("games-gallery:intro-seen", "1");
    }, { ...fixture(), "games-gallery:theme": theme, "games-gallery:density": density });
    const page = await context.newPage();
    // Nothing goes to the network: covers are drawn here and every other request fails.
    const { origin } = new URL(url);
    await page.route((target) => target.origin !== origin || target.pathname.startsWith("/proxy/"), (route) => {
      const index = Number(route.request().url().slice(COVER_HOST.length).split(".")[0]);
      if (!route.request().url().startsWith(COVER_HOST) || !TITLES[index]) return route.abort();
      return route.fulfill({ contentType: "image/svg+xml", headers: { "access-control-allow-origin": "*" }, body: coverSvg(TITLES[index][0], index) });
    });
    await page.goto(url);
    await page.locator(".library-bar").waitFor();
    await page.evaluate(() => document.fonts.ready);
    await page.waitForLoadState("networkidle"); // lazy shelves mount below the hero
    await page.waitForTimeout(500);
    await act?.(page);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(700);
    const file = `${OUT}/${name}.png`;
    await page.screenshot({ path: file });
    console.log(file);
    await context.close();
  }
} finally {
  await browser.close();
  await server.close();
}
