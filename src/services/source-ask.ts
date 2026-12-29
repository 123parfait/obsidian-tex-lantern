// 「给这句话加上出处」 on its way back (0.5.5): AI's judgement is read, its sentences are looked for in what was sent, and
// your own text comes back with the links in it, or in words why not (context/source-ask.ts, papers/stand.ts).
import { asksStand, readStands, SOURCE_RULE } from "../context/source-ask";
import { type Tag, lettersIn } from "../context/cite";
import { withBlock } from "../context/prompts";
import { wantsSource, whyNoSource } from "../papers/cite";
import { standsOf } from "../papers/stand";
import type { Task } from "../tasks/types";
import type { RunHandle } from "../tasks/board";
import { thinkOf } from "../tasks/think";
import { parallelFor } from "../settings/settings";
import { docTexts } from "./doc-parts";
import { AI_OFF, DEEP_MAX, NO_NOTE, type RunnerHost, type Told, maySend } from "./task-runner";

/** Looking through what was sent takes a while. */
const TIME = 180_000;

/** What is asked is a source for the selected text: that text is never changed, whatever comes back. */
export const forSource = (t: Pick<Task, "selected" | "math" | "asking">): boolean => t.selected !== undefined && !t.math && wantsSource(t.asking);
/** …and the prompt says how to answer (a request kept from an older version did not). */
export const askingStand = (prompt: string): string => (asksStand(prompt) ? prompt : withBlock(prompt, SOURCE_RULE));

/** Ask for a source: AI judges, the plugin puts the links after your text. Resolves with your text and its sources, or with words why there is none. */
export async function runSource(host: RunnerHost, t: Task, h: RunHandle, prompt: string, told: (x: Told) => void): Promise<string> {
  if (!t.paths.length || t.paths.some(x => !x)) throw new Error(NO_NOTE);
  const ai = host.chosenAi?.() ?? host.settings(), think = thinkOf(t, false), hard = think?.used === "high", own = t.selected ?? "", sent = t.sent ?? [];
  if (think) h.also({ think });
  const ask = (more = "") => {
    if (!maySend(host, t)) throw new Error(AI_OFF); // nothing leaves
    return host.ask(askingStand(prompt) + more, { kind: t.mode, auto: t.auto, parallel: true, effort: hard ? "high" : "low", model: hard ? ai.aiModelDeep ?? undefined : undefined, timeoutMs: hard ? DEEP_MAX : TIME, maxTokens: 4000, onStop: fn => h.onCancel(fn), lanes: parallelFor(host.settings()) });
  };
  try {
    let said = readStands(await ask());
    if (h.cancelled()) return "";
    said ??= readStands(await ask("\n\nYour last reply was not the JSON that was asked for. Reply with only that JSON."));
    if (h.cancelled()) return "";
    if (!said) throw new Error("UNREADABLE");
    const got = await standsOf(said, own, sent, { card: link => host.cardName?.(link, t.note) ?? "", note: path => host.noteName?.(path, t.note) ?? path.replace(/\.md$/i, ""),
      spot: async (link, page, words) => await docTexts()?.spot(link, page, words) ?? "" });
    const at = lettersIn(got.text || own);
    told({ tags: got.used.map((u): Tag => ({ kind: "src", n: u.n, text: u.quote, at })), seen: "" });
    h.also({ stands: got.stands, ...(got.text ? {} : { asked: true }) });
    const papers = (t.read ?? []).filter(r => (r.bits ?? -1) >= 0).map(r => r.name); // (looked through in full: their cards are not named besides)
    return got.text || whyNoSource(got.stands, papers.length ? papers : sent.flatMap(x => (x.path && x.path !== t.note ? [x.name] : [])));
  } catch (e) {
    const code = e instanceof Error ? e.message : String(e);
    if (!h.cancelled()) host.failure(code);
    throw e instanceof Error ? e : new Error(code);
  }
}
