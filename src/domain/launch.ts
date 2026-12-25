import { coreArg } from "./emulatorExe";
import { EMULATOR_BY_ID, defaultEmulator } from "./emulators";
import { extraArgsIndex } from "./launchArgs";
import { PROVIDER_BY_ID } from "./providers";
import type { Emulator, Game, Os } from "./types";

export type LaunchPlan =
  | { kind: "uri"; uri: string; preview: string }
  | { kind: "exec"; exe: string; args: string[]; preview: string }
  | { kind: "blocked"; reason: string };

export interface LaunchContext {
  /** emulatorId -> installed */
  installed: Record<string, boolean>;
  /** emulatorId -> absolute executable found on disk (real detection). */
  exePaths?: Record<string, string>;
  /** System the command runs on; Windows when omitted. */
  os?: Os;
}

const SAFE_STORE_ID = /^[\w.-]+$/;
// eslint-disable-next-line no-control-regex -- reject control chars in paths on purpose
// biome-ignore lint/suspicious/noControlCharactersInRegex: the regex exists to reject control characters.
const CONTROL_CHARS = /[\u0000-\u001f]/;

export function resolveEmulator(game: Game): Emulator | undefined {
  return (game.emulatorId && EMULATOR_BY_ID[game.emulatorId]) || defaultEmulator(game.platformId);
}

/** `extras` are the game's own arguments (Game.launchArgs); they are passed verbatim, never expanded. */
export function renderArgs(emulator: Emulator, platformId: string, rom: string, extras: string[] = [], os: Os = "windows"): string[] {
  const core = emulator.cores?.[platformId];
  const at = extraArgsIndex(emulator.args);
  const out: string[] = [];
  emulator.args.forEach((a, i) => {
    if (i === at) out.push(...extras);
    if (a === "{core}" && !core) {
      // No core: drop the placeholder and the flag before it, never pass an empty argument.
      if (out.at(-1)?.startsWith("-")) out.pop();
      return;
    }
    // Function replacers: a string replacement would expand `$&`, `$$` etc. found in the path.
    out.push(a.replaceAll("{rom}", () => rom).replaceAll("{core}", () => coreArg(core!, os)));
  });
  if (at >= emulator.args.length) out.push(...extras);
  return out;
}

const quote = (s: string) => (/\s/.test(s) ? `"${s}"` : s);

function planNative(game: Game): LaunchPlan {
  const provider = PROVIDER_BY_ID[game.providerId];
  if (!provider?.launchUri) {
    return { kind: "blocked", reason: `${provider?.name ?? "Provedor"} não expõe URI de launch; registre o executável do jogo.` };
  }
  if (!game.storeId || !SAFE_STORE_ID.test(game.storeId)) {
    return { kind: "blocked", reason: "ID da loja ausente ou inválido." };
  }
  const uri = provider.launchUri.replace("{id}", game.storeId);
  return { kind: "uri", uri, preview: uri };
}

function planEmulated(game: Game, ctx: LaunchContext): LaunchPlan {
  const emulator = resolveEmulator(game);
  if (!emulator) return { kind: "blocked", reason: "Nenhum emulador disponível para esta plataforma." };
  if (!ctx.installed[emulator.id]) {
    return { kind: "blocked", reason: `${emulator.name} não está instalado.` };
  }
  const rom = game.romPath?.trim();
  if (!rom || CONTROL_CHARS.test(rom)) {
    return { kind: "blocked", reason: "Caminho da ROM/ISO não definido." };
  }
  // A leading dash would be parsed as an emulator option by those without a `--` separator.
  if (rom.startsWith("-")) {
    return { kind: "blocked", reason: "Caminho da ROM não pode começar com “-”." };
  }
  const args = renderArgs(emulator, game.platformId, rom, game.launchArgs, ctx.os);
  const exe = ctx.exePaths?.[emulator.id] ?? emulator.exe;
  return { kind: "exec", exe, args, preview: [exe, ...args].map(quote).join(" ") };
}

export function planLaunch(game: Game, ctx: LaunchContext): LaunchPlan {
  if (!game.owned) return { kind: "blocked", reason: "Jogo na wishlist: ainda não é seu." };
  if (!game.installed) return { kind: "blocked", reason: "Jogo não instalado." };
  return game.platformId === "pc" ? planNative(game) : planEmulated(game, ctx);
}
