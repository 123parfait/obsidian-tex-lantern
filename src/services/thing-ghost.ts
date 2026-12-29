// The finished answer about a table or a drawing you selected, or with a sketch in it (0.5.5 灯笺), as gray text of its
// request: what the thing will look like, drawn over the one in the note (editor/change-review.ts). Nothing is written.
import type { EditorState } from "@codemirror/state";
import type { Suggestion } from "../core";
import { hasSvg } from "../core/drawing";
import type { Hands } from "../core/hand-changes";
import { changeMoved } from "../core/thing-change";
import type { Round } from "../discuss/talks";
import { sketchChange } from "../editor/drawing-review";
import { answerWords } from "../editor/source-rows";
import type { ChangeMade } from "../editor/table-review";
import type { TaskMark } from "../editor/task-marks";
import { nothingNew, thingChange } from "../editor/thing-over";
import { T as plainT, withKeys } from "../i18n";
import { type Task, answerOf } from "../tasks/types";

const T = (zh: string, en: string) => withKeys(plainT(zh, en));

export interface ThingDeps {
  /** What you changed by hand in a table or a drawing since AI wrote it (`now` = as it stands). */
  hands?(task: number, now: string): Hands | undefined;
  /** Keeps a sketch as a picture (null = it failed). */
  drawings?: { save(answer: string, note: string, request: string): Promise<string | null> };
}

/** Worked out and drawn once for an answer, however the cursor moves (positions count from the start of the thing). */
let made: { key: string; c: ChangeMade } | null = null;
/** `words` = the answer as it goes into the note; `out` = its gray text so far. Null = it is not about such a thing. */
export function thingItem(d: ThingDeps, t: Task, m: TaskMark, state: EditorState, words: string, round: Round | undefined, out: Suggestion): Suggestion | null {
  const at = m.sel ?? m.from, old = state.sliceDoc(at, m.from), keep = d.drawings, svg = !!keep && hasSvg(words);
  if (t.math || (!svg && m.sel === undefined)) return null;
  const hands = svg ? undefined : d.hands?.(t.id, old), part = !!(t.cells || t.nodes), typed = m.to > m.from, after = typed ? "" : state.sliceDoc(m.from, m.from + 400);
  const key = [t.id, t.shown, m.to - m.from, old, words, JSON.stringify(hands ?? ""), after].join("\u0000");
  const o = { owner: t.id, ...(typed ? { drop: { from: m.from - at, to: m.to - at } } : {}), ...(hands ? { hands } : {}) };
  if (made?.key !== key) made = { key, c: svg ? sketchChange(0, old, words, o, () => keep.save(words, t.note, t.asking || t.request)) : thingChange(0, old, words, { ...o, cells: t.cells, nodes: t.nodes }, after) };
  const c = made.c, item: Suggestion = { ...out, ...(m.sel === undefined ? {} : { to: m.from, drop: { from: m.from, to: m.to } }) };
  if (c === "none") return null;
  if (typeof c === "string") return { ...item, insert: "", hint: nothingNew(old, c, part) + T("（Esc 收起）", " (Esc closes this)") + (out.hint ? "　" + out.hint : "") };
  // (cells or boxes you picked: what AI wrote elsewhere does not go in, so nothing is said about it)
  const beside = (round?.marks || round?.lacks) && !part ? answerWords({ answer: answerOf(t), lacks: round.lacks, sources: round.sources, marks: round.marks }, t.asking) : { warn: [], says: [] };
  return { ...item, insert: c.text, thing: changeMoved(c, at), taskUi: { ...out.taskUi, warns: [...(out.taskUi?.warns ?? []), ...beside.warn], says: beside.says,
    ...(round && (round.marks || round.read) ? { rests: { answer: answerOf(t), sources: round.sources, marks: round.marks, read: round.read } } : {}) } };
}
