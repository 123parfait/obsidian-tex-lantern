// Claude Code CLI (the user's Claude subscription). Keeps one process open so each request skips start-up.
import { WarmClaude, resolveCommand, runOnce } from "../cli/process";
import { OFFICIAL, commandFor, findVersion, inspect, signedInQuick } from "../cli/setup";
import { AiProvider } from "../provider";

let warm: WarmClaude | null = null;
let warmKey = "";
/** Requests per process before starting a fresh one (keeps every request around 1k tokens). */
const MAX_TURNS = 3;

export const claude: AiProvider = {
  id: "claude",
  name: "Claude Code",
  defaultModel: "haiku",
  modelHint: { zh: "建议 haiku，最快最省；想更准可以填 sonnet", en: "haiku is fastest and cheapest; sonnet is more accurate" },
  installCommand: OFFICIAL.claude.install,
  // Claude Code has no command that lists models; these aliases always point at the newest of each
  // (code.claude.com/docs/en/model-config). For a full id, pick "Other…" in the settings.
  models: async () => [
    { id: "haiku", label: { zh: "haiku（推荐：最快最省）", en: "haiku (recommended: fastest, cheapest)" } },
    { id: "sonnet", label: { zh: "sonnet（更准，稍慢）", en: "sonnet (more accurate, slower)" } },
    { id: "opus", label: { zh: "opus（最强，最慢、最费额度）", en: "opus (strongest, slowest, most quota)" } },
    { id: "default", label: { zh: "default（跟 Claude Code 自己的设置一样）", en: "default (same as Claude Code's own setting)" } },
  ],
  inspect: configured => inspect("claude", configured),
  signedIn: exe => signedInQuick("claude", exe),
  modelsFromProgram: false,
  version: configured => findVersion("claude", configured),
  command: (action, exe) => commandFor("claude", action, exe),

  async ask({ command: configured, model, prompt, timeoutMs, onUsage, onRetry }) {
    const command = resolveCommand("claude", configured);
    const key = command + "|" + model;
    if (!warm || warm.dead || warmKey !== key) {
      warm?.stop();
      warm = new WarmClaude(command, model, true);
      warmKey = key;
    }
    if (warm.busy) throw new Error("busy");
    try {
      const reply = await warm.send(prompt, () => { /* wait for the whole JSON */ }, timeoutMs, onUsage);
      // Keep each request small: the open conversation would resend earlier turns every time, so after a few
      // turns swap in a fresh process — started right away, so the next request still finds it warm.
      if (warm.turns >= MAX_TURNS) { warm.stop(); warm = new WarmClaude(command, model, true); warm.start(); }
      return reply;
    } catch (e) {
      if ((e as Error).message === "NOT_SIGNED_IN") throw e;
      // Some Claude Code versions reject the slim flags: fall back to a plain one-shot call
      onRetry?.();
      return runOnce({ backend: "claude", command, model, prompt, timeoutMs, onUsage });
    }
  },

  stop() { warm?.stop(); warm = null; },
};
