// OpenAI Codex CLI (the user's ChatGPT subscription). One process per request.
import { resolveCommand, runOnce } from "../cli/process";
import { run } from "../../platform/shared";
import { OFFICIAL, commandFor, findVersion, inspect, signedInQuick } from "../cli/setup";
import { AiProvider } from "../provider";

export const codex: AiProvider = {
  id: "codex",
  name: "Codex",
  defaultModel: "",
  modelHint: { zh: "留空用 Codex 默认模型", en: "Empty = Codex default model" },
  installCommand: OFFICIAL.codex.install,
  // `codex debug models` prints the model catalog this Codex version sees (experimental, so read it defensively)
  async models(exe) {
    const builtIn = [{ id: "", label: { zh: "默认（跟 Codex 自己的设置一样）", en: "Default (same as Codex's own setting)" } }];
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
  ask: ({ command, model, prompt, timeoutMs, onUsage }) =>
    runOnce({ backend: "codex", command: resolveCommand("codex", command), model, prompt, timeoutMs, onUsage }),
  stop() { /* nothing kept open */ },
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
