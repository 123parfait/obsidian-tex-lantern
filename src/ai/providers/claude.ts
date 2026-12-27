// Claude Code CLI (the user's Claude subscription). Keeps one process open so each request skips start-up.
import { resolveCommand, runOnce } from "../cli/process";
import { WarmClaude } from "../cli/warm-claude";
import { OFFICIAL, commandFor, findVersion, inspect, signedInQuick } from "../cli/setup";
import { WarmPool } from "../cli/warm-pool";
import { AiProvider, NO_IMAGES } from "../provider";
import { claudeQuota } from "../quota/programs";

const pool = new WarmPool((command, model, level, variant) => new WarmClaude(command, model, level, variant));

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

  async ask({ command: configured, model, prompt, images, timeoutMs, deadline, onUsage, onRetry, onPartial, queue, onPath, effort, parallel, lanes, onStop }) {
    const command = resolveCommand("claude", configured);
    // Thinking harder is a start flag of Claude Code: deep requests get a process of their own
    const r = await pool.ask({ command, model, prompt, images, timeoutMs, deadline, onUsage, onPartial, queue, variant: effort === "high" ? "high" : "", parallel, lanes, onStop });
    if (r) { onPath?.(r.warm); return r.reply; }
    // No kept-open process here (this Claude Code refused its start flags): a plain one-shot call, which takes words only
    if (images?.length) throw new Error(NO_IMAGES);
    if (pool.levelFor(command, model) < 2) onRetry?.();
    onPath?.(false);
    return runOnce({ backend: "claude", command, model, prompt, timeoutMs, deadline, onUsage, onStop });
  },

  warmUp(configured, model) { pool.warmUp(resolveCommand("claude", configured), model); },
  sweep() { return pool.sweep(); },
  stop() { pool.stop(); },
  quota: claudeQuota,
  about: () => ({ title: "Claude Code", page: "https://claude.ai/settings/usage" }),
};
