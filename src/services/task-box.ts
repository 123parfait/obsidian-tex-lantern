// A request from the request box (0.5.3): what it asks and where its answer goes, decided before it becomes a task.
// The request is written only in the box, never in the note; its answer goes to one point in the note.
import type { EditorState } from "@codemirror/state";
import { contextAt } from "../core";
import { aboutAll, aboutFor, aboutText, bodyStart } from "../context/identity";
import { withAbout, withBlock } from "../context/prompts";
import { aiOffFor } from "../context/privacy";
import { buildNew } from "../context/request";
import { type FoundPart, foundBlock } from "../context/find-parts";
import { type RefScope, refText } from "../context/scope";
import { sentFound, sentHere } from "../context/sent";
import { asksStand } from "../context/source-ask";
import { whereOf } from "../context/where";
import type { TaskSpec, ThinkPick } from "../tasks/types";
import type { SelRange } from "../editor/table-pick";
import { partWords } from "../context/where";
import { wantsSource } from "../papers/cite";
import type { TaskHost } from "./task-host";
import { citeBlock, withTalk } from "./task-prompt";
import type { Talks } from "../discuss/talks";
import { joinThing } from "./thing-talk";

/** Why a box request was not sent. */
export type BoxRefusal = "AI_OFF" | "NO_AI" | "PLACE";

/** Chosen under the box: where it reads (笔记范围 ▾, with the passages found and kept) and, for ";;;", how hard AI thinks (思考 ▾). */
export interface BoxHow { ref?: RefScope; think?: ThinkPick; found?: readonly FoundPart[]; /** Notes taken out of it with ×. */ without?: readonly string[] }

/** The task a box request becomes, or why it is not sent. sel = the selected text it changes (ending at pos). */
export function boxSpec(host: TaskHost, state: EditorState, pos: number, request: string, deep: boolean, sel?: SelRange, how: BoxHow = {}): TaskSpec | BoxRefusal {
  const doc = state.doc, s = host.settings();
  if (pos < 0 || pos > doc.length) return "PLACE";
  const note = host.noteOf(state), math = contextAt(doc, pos).mode !== "none";
  if (aiOffFor(note, s.aiOffPaths) || (sel?.from ?? pos) < bodyStart(doc)) return "AI_OFF"; // nothing leaves
  request = request.trim();
  if (!request || (sel && (sel.to !== pos || sel.from >= sel.to))) return "PLACE";
  if (!host.mayAsk(false)) return "NO_AI";
  const selected = sel ? doc.sliceString(sel.from, sel.to) : undefined, at = sel ? sel.from : pos;
  // this note goes along whatever the range (user 12-22: 「只有问题」 is gone); passages found elsewhere after it
  const ref = refText(doc, pos, how.ref ?? "auto", sel), found = how.found ?? [];
  const built = buildNew(doc, { request, deep, math, at, to: pos, selected, where: whereOf(doc.lineAt(at).text, math), rules: s.aiRules, style: host.styleNote(), ref, source: sel !== undefined && wantsSource(request), ...(sel ? { part: partWords(selected ?? "", sel) } : {}) });
  return { mode: deep ? "deep" : "quick", sent: [...sentHere(note, doc, built.here), ...sentFound(found)], note, source: (deep ? ";;;" : ";;") + request, request, prompt: built.prompt + foundBlock(found), math, auto: false,
    about: aboutAll(note, doc, at), boxed: true, scope: how.ref ?? "auto", ...(how.without?.length ? { without: how.without } : {}), selected, ...(sel?.cells ? { cells: sel.cells } : {}), ...(sel?.nodes ? { nodes: sel.nodes } : {}), ...(built.partly ? { partly: true } : {}), ...(deep && how.think ? { think: how.think } : {}),
    ...(found.length ? { read: found.map(p => ({ path: p.path, name: p.name, heading: p.heading, ...(p.fits ? { fits: p.fits } : {}) })) } : {}) };
}

/** 「查看发送内容」: exactly what a box request would send now (as the task runner sends it), or why nothing would go. */
export function boxSentText(d: { host: TaskHost; talks: Talks; board: { busy(talk: number): boolean } }, state: EditorState, pos: number, request: string, deep: boolean, sel?: SelRange, how: BoxHow = {}): { prompt: string } | BoxRefusal {
  const spec = boxSpec(d.host, state, pos, request, deep, sel, how);
  if (typeof spec === "string") return spec;
  joinThing(spec, state, sel, d);
  const prompt = withAbout(spec.prompt, spec.about ? aboutText(aboutFor(spec.about, d.host.settings().aiContext)) : "");
  return { prompt: withBlock(spec.talk === undefined ? prompt : withTalk(prompt, d.talks, { ...spec, id: -1, talk: spec.talk, asking: spec.request }, new Set()), asksStand(spec.prompt) ? "" : citeBlock(spec, spec.sent ?? [])) };
}
