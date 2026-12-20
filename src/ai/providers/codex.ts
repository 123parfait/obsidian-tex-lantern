// OpenAI Codex CLI (the user's ChatGPT subscription). Kept open in the background (cli/codex-server.ts); when a Codex
// version cannot do that, one `codex exec` per request.
import { MODEL_UNAVAILABLE, NOT_SIGNED_IN, resolveCommand, runOnce } from "../cli/process";
import { CODEX_INSTRUCTIONS, WarmCodex, imageFiles } from "../cli/codex-server";
import { WarmPool } from "../cli/warm-pool";
import { node } from "../../platform/node";
import { run } from "../../platform/shared";
import { OFFICIAL, commandFor, findVersion, inspect, signedInQuick } from "../cli/setup";
import { AiProvider, Effort } from "../provider";

/**
 * How lean a one-shot start is. 2: without your own Codex settings (--ignore-user-config: no MCP servers of yours,
 * sign-in still works), nothing saved, light thinking, TeX Lantern's one-line instructions and no unused tools.
 * 1: your settings, nothing saved, light thinking. 0: plain. A version that refuses a flag steps down, once.
 */
type Level = 0 | 1 | 2;
const OFF_FLAGS = ["multi_agent", "goals", "shell_tool", "unified_exec", "view_image", "apps", "plugins", "image_generation", "browser_use",
  "computer_use", "tool_suggest", "sleep_tool", "in_app_chat", "hooks"].flatMap(f => ["-c", `features.${f}=false`])
  .concat("-c", "web_search=disabled", "-c", "skills.bundled.enabled=false", "-c", "include_environment_context=false", "-c", "approval_policy=never");
/** The one-line instructions in a file (Codex reads them from a file here). */
function instructionsFile(): string {
  const p = node.path().join(node.os().tmpdir(), "tex-lantern-codex-instructions.md");
  try { if (!node.fs().existsSync(p) || node.fs().readFileSync(p, "utf8") !== CODEX_INSTRUCTIONS) node.fs().writeFileSync(p, CODEX_INSTRUCTIONS); } catch { /* the default then */ }
  return p;
}
const lean = (level: Level, effort: Effort = "low"): string[] => level === 2
  ? ["--ignore-user-config", "--ephemeral", "-c", `model_reasoning_effort=${effort}`, ...OFF_FLAGS, "-c", `model_instructions_file=${JSON.stringify(instructionsFile())}`]
  : level === 1 ? ["--ephemeral", "-c", `model_reasoning_effort=${effort}`] : [];
const pool = new WarmPool((command, model, level) => new WarmCodex(command, model, level));
const levels = new Map<string, Level>();
/** Codex said it does not know a flag or a setting value (an older version): try a plainer start. */
const refusedFlags = (msg: string) => /unexpected argument|unrecognized|unknown (option|flag|variant|field|key)|invalid value|reasoning|ignore-user-config|ephemeral/i.test(msg);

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
        return await runOnce({ backend: "codex", command, model, prompt, timeoutMs, deadline: end, onUsage, extra: [...lean(level, effort), ...pictures], plain: check, onModel, onStop });
      } catch (e) {
        const msg = (e as Error).message;
        // Its own settings name a model this account can use while the built-in default is not one: start with them
        const ownModel = msg === MODEL_UNAVAILABLE && level === 2 && !model;
        if (level === 0 || msg === NOT_SIGNED_IN || msg === "timeout" || msg === "cancelled" || (msg === MODEL_UNAVAILABLE && !ownModel) || (!ownModel && !refusedFlags(msg))) throw e;
        levels.set(key, (level - 1) as Level);
        onRetry?.();
      }
    } } finally { files.done(); }
  },
  warmUp(configured, model) { pool.warmUp(resolveCommand("codex", configured), model); },
  sweep() { return pool.sweep(); },
  stop() { pool.stop(); },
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
