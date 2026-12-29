// AI's new version of a table or a drawing, looked at over the one in the note before it goes in (0.5.5 灯笺): for
// something selected in it (editor/review-host.ts), and for a question asked in the box of its discussion (0.5.5
// long discussions): it goes over the one there, also when you changed that by hand, never a second one below.
import { Notice } from "obsidian";
import type { EditorState } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { type CellBox, wholeTable } from "../core/table";
import { holdsThing } from "../core/thing-text";
import { T } from "../i18n";
import { changeField, showChange } from "./change-review";
import { drawingChange } from "./drawing-review";
import { flowChange } from "./flow-review";
import { type ChangeFrom, type ChangeMade, tableChange } from "./table-review";
import { talkAnchors } from "./talk-anchors";
import { type Thing, oneThing } from "./thing";

type Asked = ChangeFrom & { cells?: CellBox; nodes?: readonly string[] };
/** What AI's `answer` changes in the table or drawing `old` that stands at `from` ("none" = the answer is not one). */
export function thingChange(from: number, old: string, answer: string, o: Asked, after = ""): ChangeMade {
  const flow = flowChange(from, old, answer, o), other = flow === "none" ? drawingChange(from, old, answer, o, after) : flow;
  return other === "none" ? tableChange(from, old, answer, o) : other;
}
/** Nothing of it changes the note: why. */
export function nothingNew(old: string, is: "same" | "yours", part = false): string {
  if (is === "yours") return T("AI 只是写回了你手动改掉的地方，没有别的改动，所以保持你的样子", "AI only wrote back what you had changed by hand, nothing else: it stays as you have it");
  if (wholeTable(old)) return part ? T("AI 没有改你选中的格子，表格保持原样", "AI changed none of the cells you picked: the table is as it was") : T("AI 的表格和原来一样，没有要改的", "AI's table is the same as yours: nothing to change");
  return T("AI 没有改动这张图", "AI changed nothing in this drawing");
}

/** The same for an answer put in from its box: shown over the one there (false = the answer is not one). */
export function reviewThing(view: EditorView, from: number, old: string, answer: string, o: Asked): boolean {
  const end = from + old.length, c = view.state.field(changeField, false) === undefined ? "none" : thingChange(from, old, answer, o, view.state.sliceDoc(end, end + 400));
  if (c === "none") return false;
  if (typeof c === "string") new Notice(nothingNew(old, c, !!o.cells), c === "yours" ? 6000 : 4000); else showChange(view, c);
  return true;
}

/** The one thing in the note discussion `talk` stands at, when `answer` holds one of its kind. */
export function thingOver(state: EditorState, talk: number, answer: string): Thing | null {
  const a = state.field(talkAnchors, false)?.find(x => x.talk === talk);
  return a ? thingFor(state, a.from, a.to, answer) : null;
}
/** The one thing [from, to) stands in, when `answer` holds one of its kind. */
export function thingFor(state: EditorState, from: number, to: number, answer: string): Thing | null {
  const t = oneThing(state.doc, from, to);
  return t && holdsThing(answer, t.kind === "table" ? "table" : "drawing") ? t : null;
}

export const reviewOver = (view: EditorView, t: Thing, answer: string, o: ChangeFrom) => reviewThing(view, t.from, view.state.sliceDoc(t.from, t.to), answer, o);
