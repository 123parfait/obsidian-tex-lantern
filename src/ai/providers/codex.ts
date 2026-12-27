// OpenAI Codex CLI (the user's ChatGPT subscription). Kept open in the background (cli/codex-server.ts); when a Codex
// version cannot do that, one `codex exec` per request.
import { noteTrouble } from "../../platform/trouble";
import { CODEX_TOO_OLD, MODEL_UNAVAILABLE, NOT_SIGNED_IN, resolveCommand, runOnce } from "../cli/process";
import { CODEX_INSTRUCTIONS, WarmCodex, imageFiles } from "../cli/codex-server";
import { CODEX_FLOOR, CODEX_OFF, agentsRefused, mcpOffFlags, settingFlags, userMcpServers, withoutAgents } from "../cli/codex-settings";
import { WarmPool } from "../cli/warm-pool";
import { node } from "../../platform/node";
import { run } from "../../platform/shared";
import { OFFICIAL, commandFor, findVersion, inspect, signedInQuick } from "../cli/setup";
import { AiProvider, Effort } from "../provider";
import { codexQuota } from "../quota/programs";

/**
 * How lean a one-shot start is. 2: without your own Codex settings (--ignore-user-config: no MCP servers of yours,
 * sign-in still works), nothing saved, light thinking, TeX Lantern's one-line instructions and no unused tools.
 * 1: your settings, nothing saved, light thinking. 0: plain. A version that refuses a flag steps down, once. Every
 * level keeps the floor (no shell, no web search: CODEX_FLOOR) and starts none of your MCP servers; a Codex too old to
 * take even that is not used (CODEX_TOO_OLD: update it), so no request ever goes to a Codex that could read your files.
 * One tool cannot be turned off here: apply_patch, which edits files. The read-only sandbox (-s read-only, always given)
 * refuses every edit (tried 12-24 with Codex 0.180); a Codex kept open does not have the tool at all.
 */
type Level = 0 | 1 | 2;
const NEVER_ASK = ["-c", "approval_policy=never"];
/** Programs (by path) too old to know agents.enabled. */
const oldAgents = new Set<string>();
/** The one-line instructions in a file (Codex reads them from a file here). */
function instructionsFile(): string {
  const p = node.path().join(node.os().tmpdir(), "tex-lantern-codex-instructions.md");
  try { if (!node.fs().existsSync(p) || node.fs().readFileSync(p, "utf8") !== CODEX_INSTRUCTIONS) node.fs().writeFileSync(p, CODEX_INSTRUCTIONS); } catch (e) { noteTrouble("codex-instructions", e); /* the default then */ }
  return p;
}
/** The start flags of a one-shot request at each level (old = this Codex does not know agents.enabled). */
export function leanFlags(level: Level, effort: Effort = "low", old = false, mcp: () => string[] = userMcpServers): string[] {
  const off = level === 2 ? CODEX_OFF : CODEX_FLOOR, flags = [...settingFlags(old ? withoutAgents(off) : off), ...NEVER_ASK];
  if (level === 2) return ["--ignore-user-config", "--ephemeral", "-c", `model_reasoning_effort=${effort}`, ...flags, "-c", `model_instructions_file=${JSON.stringify(instructionsFile())}`];
  return [...(level === 1 ? ["--ephemeral", "-c", `model_reasoning_effort=${effort}`] : []), ...flags, ...mcpOffFlags(mcp())];
}
const pool = new WarmPool((command, model, level) => new WarmCodex(command, model, level));
const levels = new Map<string, Level>();
/** Codex said it does not know a flag or a setting value (an older version): try a plainer start. */
const refusedFlags = (msg: string) => /unexpected argument|unrecognized|unknown (?:configuration )?(option|flag|variant|field|key)|invalid value|reasoning|ignore-user-config|ephemeral/i.test(msg);

export const codex: AiProvider = {
  id: "codex",
  name: "Codex",
  defaultModel: "",
  modelHint: { zh: "留空用 Codex 默认模型", en: "Empty = Codex default model" },
  installCommand: OFFICIAL.codex.install,
  // `codex debug models` prints the model catalog this Codex version sees (experimental, so read it defensively)
  async models(exe) {
    const builtIn = [{ id: "", label: { zh: "默认（Codex 自己选）", en: "Default (Codex picks)" } }];
    if (!exe) return builtIn;
    const r = await run(exe, ["debug", "models"], 15000);
    if (r.code !== 0) return builtIn;
    return [...builtIn, ...codexModelIds(r.out).map(id => ({ id, label: { zh: id, en: id } }))];
  },
  inspect: configured => inspect("codex", configured),
  signedIn: exe => signedInQuick("codex", exe),
  modelsFromProgram: true,
  version: configured => findVersion("codex", configured),
  command: (action, exe) => commandFor("codex", action, exe),
  async ask({ command: configured, model, prompt, images, timeoutMs, deadline, onUsage, onRetry, onPartial, queue, onPath, check, onModel, effort, parallel, lanes, onStop }) {
    const command = resolveCommand("codex", configured), key = command + "|" + model;
    const end = deadline ?? Date.now() + timeoutMs;
    // Deep requests think at medium: at high Codex often writes nothing for minutes (user, 12-18), Claude writes as it thinks
    effort = effort === "high" ? "medium" : effort;
    // Codex takes how hard to think with each request: quick and deep requests share its processes
    const r = await pool.ask({ command, model, prompt, images, timeoutMs, deadline: end, onUsage, onPartial, queue, effort, parallel, lanes, onStop });
    if (r) { onPath?.(r.warm); if (r.model) onModel?.(r.model); return r.reply; }
    // This Codex cannot stay open (an older version): one process per request, started as lean as it allows
    if (pool.levelFor(command, model) < 2) onRetry?.();
    onPath?.(false);
    const files = imageFiles(images ?? []), pictures = files.paths.flatMap(p => ["--image", p]);
    try { for (;;) {
      const level = levels.get(key) ?? 2;
      try {
        return await runOnce({ backend: "codex", command, model, prompt, timeoutMs, deadline: end, onUsage, extra: [...leanFlags(level, effort, oldAgents.has(command)), ...pictures], plain: check, onModel, onStop });
      } catch (e) {
        const msg = (e as Error).message;
        if (agentsRefused(msg) && !oldAgents.has(command)) { oldAgents.add(command); onRetry?.(); continue; }
        // Its own settings name a model this account can use while the built-in default is not one: start with them
        const ownModel = msg === MODEL_UNAVAILABLE && level === 2 && !model;
        if (level === 0 && refusedFlags(msg)) throw new Error(CODEX_TOO_OLD);
        if (level === 0 || msg === NOT_SIGNED_IN || msg === "timeout" || msg === "cancelled" || (msg === MODEL_UNAVAILABLE && !ownModel) || (!ownModel && !refusedFlags(msg))) throw e;
        levels.set(key, (level - 1) as Level);
        onRetry?.();
      }
    } } finally { files.done(); }
  },
  warmUp(configured, model) { pool.warmUp(resolveCommand("codex", configured), model); },
  sweep() { return pool.sweep(); },
  stop() { pool.stop(); },
  quota: codexQuota,
  about: () => ({ title: "Codex", page: "https://chatgpt.com/settings/usage" }),
};

/** Model ids from `codex debug models` JSON: objects with a slug/id/model, skipping hidden ones. */
export function codexModelIds(out: string): string[] {
  let data: unknown;
  try { data = JSON.parse(out.slice(out.search(/[[{]/))); } catch { return []; }
  const ids: string[] = [];
  const walk = (v: unknown) => {
    if (Array.isArray(v)) { v.forEach(walk); return; }
    if (!v || typeof v !== "object") return;
    const o = v as Record<string, unknown>;
    const id = [o.slug, o.id, o.model].find(x => typeof x === "string" && /^[\w.:-]+$/.test(x)) as string | undefined;
    const hidden = o.hidden === true || o.visibility === "hide" || o.visibility === "hidden" || o.show_in_picker === false;
    if (id) { if (!hidden && !ids.includes(id)) ids.push(id); return; }
    Object.values(o).forEach(walk);
  };
  walk(data);
  return ids.slice(0, 20);
}
