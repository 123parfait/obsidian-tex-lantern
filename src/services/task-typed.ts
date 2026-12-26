// A request typed in the note itself (";;" / ";;;" then Tab): what is asked, about which text, and what goes along.
// Nothing is sent from here: task-service.ts puts it on the board.
import type { EditorState } from "@codemirror/state";
import { contextAt } from "../core";
import { aboutAll, bodyStart } from "../context/identity";
import { aiOffFor } from "../context/privacy";
import { buildNew, buildNext } from "../context/request";
import { sentHere } from "../context/sent";
import { whereOf } from "../context/where";
import { selTarget } from "../editor/sel-guard";
import { TaskSpec } from "../tasks/types";
import { changeIn, placeOf } from "./ask";
import type { TaskHost } from "./task-host";

export interface Typed { from: number; sel: { from: number; to: number } | null; spec: TaskSpec }

/** ";;" alone goes on writing only right after text you wrote (not on an empty spot, not inside a formula). */
function goesOn(state: EditorState, from: number, to: number, math: boolean): boolean {
  const line = state.doc.lineAt(from);
  return placeOf(state.doc.sliceString(Math.max(0, line.from - 400), to), state.doc.sliceString(line.from, to), from - line.from, math) === "prose";
}

/**
 * The request between `from` and the cursor, ready for the board; null = nothing may be sent here. `above` clears what
 * stands at this place already and says which discussion the request goes on with (none for one about selected text).
 */
export function typedRequest(host: TaskHost, state: EditorState, q: { from: number; request: string; deep: boolean; auto: boolean }, above: (from: number, sel: boolean) => number | undefined): Typed | null {
  const doc = state.doc, to = state.selection.main.head, s = host.settings(), target = state.field(selTarget, false);
  const sel = target && to > target.to && to <= target.end ? target : null;
  let { from, request, deep } = q;
  if (sel) {
    const c = changeIn(doc.sliceString(sel.to, to), s.askTrigger);
    if (!c) return null;
    from = sel.to; request = c.request; deep = c.deep;
  }
  request = request.trim();
  const at = sel ? sel.from : from, math = contextAt(doc, at).mode !== "none", note = host.noteOf(state);
  if (aiOffFor(note, s.aiOffPaths) || at < bodyStart(doc)) return null; // AI is off here, or this is inside the properties: nothing leaves
  if (to <= from || (!request && (!!sel || deep || !goesOn(state, from, to, math))) || !host.mayAsk(q.auto)) return null;
  const talk = above(from, !!sel), selected = sel ? doc.sliceString(sel.from, sel.to) : undefined, rules = s.aiRules, style = host.styleNote();
  // A request written right below a discussion goes on with it: the same prompt as one typed in its box
  const built = talk !== undefined && request ? buildNext(doc, { request, deep, math, at, to, rules, style })
    : buildNew(doc, { request, deep, math, at, to, selected, where: whereOf(doc.lineAt(at).text, math), rules, style });
  return { from, sel, spec: { mode: deep ? "deep" : "quick", sent: sentHere(note, doc, built.here), note, source: doc.sliceString(from, to), request, prompt: built.prompt, math, auto: q.auto, selected, about: aboutAll(note, doc, at),
    ...(built.partly ? { partly: true } : {}), ...(talk === undefined ? {} : { talk }) } };
}
