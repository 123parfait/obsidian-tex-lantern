// The AIs set up here so far, each with what belongs to it: the program's place, the address, its two models. Before,
// the settings held only the AI in use: another one chosen meant its models were gone, and the path typed for Claude
// Code was used to start Codex too. Phones and computers keep their own list (settings/device.ts). A key is never in
// it (settings/api-key.ts).
import { type AiPick, aiKey, isProgram, pickOf, programIn } from "../ai/which";

/** ready = it worked here at least once (or its check passed). */
export interface KnownAi extends AiPick { ready: boolean }
interface Holder extends AiPick { aiKnown: KnownAi[]; aiReady: boolean | null }
const MAX = 20;

/** Saved entries read back safely: one that is not whole is left out. */
export function readKnown(raw: unknown): KnownAi[] {
  if (!Array.isArray(raw)) return [];
  const text = (v: unknown) => (typeof v === "string" ? v : "");
  return raw.filter((x): x is Record<string, unknown> => !!x && typeof x === "object" && typeof (x as Record<string, unknown>).aiBackend === "string").slice(-MAX)
    .map(x => ({ aiBackend: text(x.aiBackend), aiCommand: text(x.aiCommand), aiModel: text(x.aiModel), aiModelDeep: typeof x.aiModelDeep === "string" ? x.aiModelDeep : null, aiBaseUrl: text(x.aiBaseUrl), ready: x.ready === true }));
}

/**
 * Keep what is set for an AI. worked = it just answered. Without that only a program is kept (once its check passed,
 * or because a path was typed for it): the address of a web service is typed letter by letter, and half of one is not
 * a service.
 */
export function rememberAi(s: Holder, p: AiPick = s, worked = false) {
  const own = isProgram(p.aiBackend);
  if (!p.aiBackend || p.aiBackend === "off" || (!worked && !own)) return;
  const key = aiKey(p), i = s.aiKnown.findIndex(k => aiKey(k) === key), had = s.aiKnown[i];
  const ready = worked || had?.ready === true || (s.aiReady === true && aiKey(s) === key);
  if (!ready && !had && !p.aiCommand) return;
  const now: KnownAi = { ...pickOf(p), aiCommand: own ? p.aiCommand : "", aiBaseUrl: own ? "" : p.aiBaseUrl, ready };
  if (i >= 0) { if (JSON.stringify(had) !== JSON.stringify(now)) s.aiKnown[i] = now; } else s.aiKnown = [...s.aiKnown, now].slice(-MAX);
}

/** The path or launch line that belongs to a program about to be used: what was typed for it before, else none (it is looked for). */
export function commandOf(s: Holder, id: string, model: string): string {
  const key = aiKey({ aiBackend: id, aiModel: model, aiCommand: "", aiBaseUrl: "" });
  const had = s.aiKnown.find(k => aiKey(k) === key) ?? s.aiKnown.filter(k => k.aiBackend === id && k.aiCommand).pop();
  if (had) return had.aiCommand;
  // A path from before the programs had one each: kept when it is this program's
  return programIn(s.aiCommand).startsWith(id === "acp" ? model || "gemini" : id) ? s.aiCommand : "";
}

/** A saved list of texts by name read back safely (keys, the model 「复核」 asks, by AI): what is not a text is left out. */
export const textsBy = (v: unknown): Record<string, string> => Object.fromEntries(Object.entries(Object.assign({}, v)).filter((e): e is [string, string] => typeof e[1] === "string"));
