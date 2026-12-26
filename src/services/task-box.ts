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
import { whereOf } from "../context/where";
import type { TaskSpec, ThinkPick } from "../tasks/types";
import type { TaskHost } from "./task-host";
import { citeBlock } from "./task-prompt";

/** Why a box request was not sent. */
export type BoxRefusal = "AI_OFF" | "NO_AI" | "PLACE";

/** Chosen under the box: where it reads (会读 ▾, with the passages found and kept) and, for ";;;", how hard AI thinks (思考 ▾). */
export interface BoxHow { ref?: RefScope; think?: ThinkPick; found?: readonly FoundPart[] }

/** The task a box request becomes, or why it is not sent. sel = the selected text it changes (ending at pos). */
export function boxSpec(host: TaskHost, state: EditorState, pos: number, request: string, deep: boolean, sel?: { from: number; to: number }, how: BoxHow = {}): TaskSpec | BoxRefusal {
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
  const built = buildNew(doc, { request, deep, math, at, to: pos, selected, where: whereOf(doc.lineAt(at).text, math), rules: s.aiRules, style: host.styleNote(), ref });
  return { mode: deep ? "deep" : "quick", sent: [...sentHere(note, doc, built.here), ...sentFound(found)], note, source: (deep ? ";;;" : ";;") + request, request, prompt: built.prompt + foundBlock(found), math, auto: false,
    about: aboutAll(note, doc, at), boxed: true, scope: how.ref ?? "auto", selected, ...(built.partly ? { partly: true } : {}), ...(deep && how.think ? { think: how.think } : {}),
    ...(found.length ? { read: found.map(p => ({ path: p.path, name: p.name, heading: p.heading })) } : {}) };
}

/** 「查看发送内容」: exactly what a box request would send now (as the task runner sends it), or why nothing would go. */
export function boxSentText(host: TaskHost, state: EditorState, pos: number, request: string, deep: boolean, sel?: { from: number; to: number }, how: BoxHow = {}): { prompt: string } | BoxRefusal {
  const spec = boxSpec(host, state, pos, request, deep, sel, how);
  if (typeof spec === "string") return spec;
  return { prompt: withBlock(withAbout(spec.prompt, spec.about ? aboutText(aboutFor(spec.about, host.settings().aiContext)) : ""), citeBlock(spec, spec.sent ?? [])) };
}
