// An answer that showed stays where it is when the cursor goes elsewhere (user 12-27: "点到下一行就没了"): nothing folds by
// itself. Only its keys are not shown then, and their room is kept, so no line moves: Tab and Esc are for the line you are
// on. A click on the answer goes back to it. It goes into its lantern when you close it (Esc), write on in its line, or
// open its discussion. Drawn on screen only (answer-view.ts, review.ts); after a restart there are only the lanterns.
import { type EditorState, StateField, type Text, type Transaction } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import type { Suggestion } from "../core";
import { changeMoved } from "../core/thing-change";
import { type Ghost, clearEffect } from "./state";
import { foldTalk, openTalk } from "./talk-ui";
import { type TaskMark, closeTask, markTask, openTask, taskChanged, taskMarks } from "./task-marks";

export interface StayHost {
  on(): boolean;
  /** The finished answer of this task as it shows at its place, wherever the cursor is; null = it does not show there. */
  answerAt(state: EditorState, task: number): Suggestion | null;
}
/** `at`: where its mark stood when `s` was worked out. */
export interface Stay { id: number; at: number; s: Suggestion }

let field: StateField<readonly Stay[]> | null = null;
export const staysIn = (state: EditorState): readonly Stay[] => (field && state.field(field, false)) ?? [];

/** You wrote or deleted something in the lines of this mark. A new line alone is no writing on: you go to the next one. */
function wroteAt(tr: Transaction, m: TaskMark, now: TaskMark): boolean {
  if (!tr.docChanged) return false;
  const lines = (d: Text, x: TaskMark) => ({ from: d.lineAt(x.sel ?? x.from).from, to: d.lineAt(x.to).to }), doc = tr.startState.doc, { from, to } = lines(doc, m), after = lines(tr.newDoc, now);
  if (doc.sliceString(from, to) === tr.newDoc.sliceString(after.from, after.to)) return false; // (a line put above or below it)
  let hit = false;
  tr.changes.iterChanges((a, b, _c, _d, text) => { if (a <= to && b >= from && /[^\n]/.test(doc.sliceString(a, b) + text.toString())) hit = true; });
  return hit;
}

const shift = (s: Suggestion, by: number): Suggestion => (!by ? s : { ...s, from: s.from + by, pos: s.pos + by, ...(s.to === undefined ? {} : { to: s.to + by }), ...(s.drop ? { drop: { from: s.drop.from + by, to: s.drop.to + by } } : {}), ...(s.thing ? { thing: changeMoved(s.thing, by) } : {}) });
const shown = (g: Ghost | null | undefined) => g?.items[g.index];

export function makeStays(host: StayHost, ghost: StateField<Ghost | null>): StateField<readonly Stay[]> {
  return field = StateField.define<readonly Stay[]>({
    create: () => [],
    update(list, tr) {
      const was = shown(tr.startState.field(ghost, false)), left = was?.id === "task" && was.task !== undefined && !list.some(x => x.id === was.task) ? was.task : undefined;
      if (!list.length && left === undefined) return list;
      if (!host.on()) return list.length ? [] : list;
      const here = shown(tr.state.field(ghost, false))?.task, before = tr.startState.field(taskMarks, false) ?? [], marks = tr.state.field(taskMarks, false) ?? [];
      const closed = tr.effects.some(e => e.is(clearEffect)), anew = (id: number) => tr.effects.some(e => (e.is(taskChanged) && (e.value === id || !e.value)) || e.is(markTask) || e.is(openTalk) || e.is(foldTalk));
      const out: Stay[] = [];
      for (const x of left === undefined ? list : [...list, { id: left, at: NaN, s: was! }]) {
        const old = before.find(m => m.id === x.id), m = marks.find(y => y.id === x.id);
        if (!old || !m || x.id === here || (closed && x.id === left) || tr.effects.some(e => e.is(closeTask) && e.value === x.id) || wroteAt(tr, old, m)) continue;
        const s = Number.isNaN(x.at) || anew(x.id) ? host.answerAt(tr.state, x.id) : shift(x.s, m.from - x.at);
        if (s) out.push(s === x.s ? x : { id: x.id, at: m.from, s });
      }
      return out.length || list.length ? (out.length === list.length && out.every((x, i) => x === list[i]) ? list : out) : list;
    },
  });
}

/** A click on an answer that stays: back to it, and its keys show again. false = the cursor is there already. */
export function backTo(view: EditorView, task: number | undefined): boolean {
  const m = staysIn(view.state).some(x => x.id === task) && view.state.field(taskMarks, false)?.find(x => x.id === task);
  if (!m) return false;
  view.dispatch({ selection: { anchor: m.to }, effects: openTask.of(null) });
  view.focus();
  return true;
}
