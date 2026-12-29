// Ctrl+Z after an answer was taken (Tab, or "insert" from its box at the request): the request comes back together with
// its ready answer, as it was before the Tab, and the answer's "discussion is here" place goes away with the text.
// Ctrl+Y takes it again. A round put in from its box later says the same way which rounds stand in the note. The take carries an effect that the undo history turns around (invertedEffects).
import { EditorState, Extension, StateEffect, StateField } from "@codemirror/state";
import type { ChangeDesc } from "@codemirror/state";
import { invertedEffects } from "@codemirror/commands";
import { TaskMark, markTask, taskMarks, unmarkTask } from "./task-marks";
import { anchorTalk, anchorsToGiveBack, unanchorTalk } from "./talk-anchors";
import { foldTalk } from "./talk-ui";

/**
 * One answer taken: the task, its discussion, and where it happened. The answer took the place of the request, so both
 * start at `from`: the request was `req` long (its part sent, `base`), the answer is `ans` long. Only lengths are kept,
 * so the place is the same in the text before the take and after it (the undo history moves it with later edits).
 */
export interface Took { id: number; talk: number; from: number; req: number; base?: number; ans: number }

const mapTook = (v: Took, m: ChangeDesc): Took => ({ ...v, from: m.mapPos(Math.min(v.from, m.length), 1) });
/** req = 0: a request from the request box, never in the text (its mark is a point at the place). */
const markOf = (v: Took): TaskMark => (v.req === 0 ? { id: v.id, from: v.from, to: v.from, point: true }
  : { id: v.id, from: v.from, to: v.from + v.req, ...(v.base === undefined ? {} : { base: v.from + v.base }) });

/** Put on the transaction that takes an answer (it is what an undo turns around). */
export const tookTask = StateEffect.define<Took>({ map: mapTook });
/** The effect for a take of task `id`'s answer into [from, to) (none when its request has no mark here). */
export function tookAt(view: { state: EditorState }, id: number, talk: number | undefined, from: number, to: number): StateEffect<Took>[] {
  const m = view.state.field(taskMarks, false)?.find(x => x.id === id);
  if (!m || talk === undefined || m.sel !== undefined || m.from !== from) return [];
  return [tookTask.of({ id, talk, from, req: m.to - m.from, ...(m.base === undefined ? {} : { base: m.base - m.from }), ans: to - from })];
}

/** The take was undone. */
export const untookTask = StateEffect.define<Took>({ map: mapTook });

/** A round put into the note from its box: the rounds (by id) that stand in the note from now on, and those whose text went for it. */
export interface Swap { talk: number; on: readonly string[]; off: readonly string[]; /** How they stand in the note, when that is not the answer itself (a table with your own changes kept). */ puts?: Readonly<Record<string, string>> }
export const swapRounds = StateEffect.define<Swap>();
interface Put { id?: string; taken: boolean; put?: string }
/** What putting `r` in (in the place of `out`) changes; a round that stood there already is not taken away by an undo. */
export function swapOf(talk: number, r: Put, out: readonly Put[] = [], put?: string): Swap {
  const puts = Object.fromEntries([{ ...r, put }, ...out].flatMap(x => (x.id && x.put !== undefined ? [[x.id, x.put]] : [])));
  return { talk, on: r.taken || !r.id ? [] : [r.id], off: out.flatMap(x => (x.id ? [x.id] : [])), ...(Object.keys(puts).length ? { puts } : {}) };
}

/** What the last transaction undid or redid, for the task service (read by the editor watch in task-view.ts). */
export interface UndoneTakes { untook: readonly Took[]; retook: readonly Took[]; swaps: readonly Swap[] }
const NONE: UndoneTakes = { untook: [], retook: [], swaps: [] };

export const undoneTakes = StateField.define<UndoneTakes>({
  create: () => NONE,
  update(_v, tr) {
    if (!tr.isUserEvent("undo") && !tr.isUserEvent("redo")) return NONE;
    const untook = tr.effects.filter(e => e.is(untookTask)).map(e => e.value);
    const retook = tr.effects.filter(e => e.is(tookTask)).map(e => e.value);
    const swaps = tr.effects.filter(e => e.is(swapRounds)).map(e => e.value);
    return untook.length || retook.length || swaps.length ? { untook, retook, swaps } : NONE;
  },
});

export const takeUndo: Extension = [
  undoneTakes,
  invertedEffects.of(tr => {
    const out: StateEffect<unknown>[] = anchorsToGiveBack(tr);
    for (const e of tr.effects) {
      if (e.is(tookTask)) out.push(untookTask.of(e.value));
      else if (e.is(untookTask)) out.push(tookTask.of(e.value));
      else if (e.is(swapRounds)) out.push(swapRounds.of({ ...e.value, on: e.value.off, off: e.value.on }));
    }
    return out;
  }),
  // In the same step as the text: the request gets its mark back (or loses it again), the answer's place goes (or comes back)
  EditorState.transactionExtender.of(tr => {
    if (!tr.isUserEvent("undo") && !tr.isUserEvent("redo")) return null;
    const effects: StateEffect<unknown>[] = [];
    for (const e of tr.effects) {
      if (e.is(untookTask)) effects.push(unanchorTalk.of(e.value.talk), markTask.of(markOf(e.value)));
      else if (e.is(tookTask)) effects.push(unmarkTask.of(e.value.id), anchorTalk.of({ talk: e.value.talk, from: e.value.from, to: e.value.from + e.value.ans }), foldTalk.of(e.value.talk));
    }
    return effects.length ? { effects } : null;
  }),
];
