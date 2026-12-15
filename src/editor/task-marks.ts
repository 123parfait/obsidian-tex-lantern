// Where each AI task's request stands in this editor. The places follow your edits (CodeMirror maps them), so a
// task stays at its own request however much you write above or below it. Changing or deleting the request itself
// takes its mark away: the task is cancelled then, and its answer can never land on text you have changed.
import { StateEffect, StateField, Transaction } from "@codemirror/state";

/** A piece of an answer that was put into the note on its own (it stands right before the request). n = which take. */
export interface Took { from: number; to: number; text: string; n: number }

/** One task's request in the text: [from, to). */
export interface TaskMark {
  id: number; from: number; to: number;
  /**
   * Where the request ended when it was sent. On a finished answer you may type a change right after it
   * (";;换成标幺值"): that text, [base, to), is not sent yet. Left out = the same as `to`.
   */
  base?: number;
  /** The request is about selected text: where that text starts (it ends where the request starts). */
  sel?: number;
  /** Pieces of the answer already in the note, in the order they were taken. */
  took?: Took[];
}

/** Put a task's mark here (a new task, one found again in a reopened note, or a change just sent). */
export const markTask = StateEffect.define<TaskMark>();
/** Take a task's mark away (answer taken, cancelled). */
export const unmarkTask = StateEffect.define<number>();
/** A piece of a task's answer went into the note at [from, to). */
export const tookPiece = StateEffect.define<{ id: number; from: number; to: number; text: string }>();

/** A task changed (its state, its answer so far): what is drawn for it is worked out again. */
export const taskChanged = StateEffect.define<number>();
/** Esc on a finished answer: its preview is closed until you come back to it or press Tab there. */
export const closeTask = StateEffect.define<number>();
export const openTask = StateEffect.define<null>();

/** What the marks ask the tasks (set once by the task service; the defaults suit tests of the marks alone). */
export interface MarkRules {
  /** The task has an answer: a change to it may be typed right after its request. */
  open(id: number): boolean;
  /** Could this text, typed right after a request, still become a change asked for (the trigger, then words)? */
  follows(text: string): boolean;
}
let rules: MarkRules = { open: () => false, follows: () => false };
export function setMarkRules(r: MarkRules) { rules = r; }

/**
 * A mark after this change, or null when the request itself (or the selected text it is about) was changed: then
 * its task is cancelled, so an answer can never land on text that is not what was asked about any more.
 * Writing before it does not count, and neither does a new line right after it (you pressed Enter and went on).
 * Text typed right after it does, unless the task has an answer and the text begins a change to it.
 */
function moved(tr: Transaction, m: TaskMark): TaskMark | null {
  const base = m.base ?? m.to, start = m.sel ?? m.from;
  let hit = false, grows = false;
  tr.changes.iterChanges((a, b, _fromB, _toB, text) => {
    if (a === b) {
      if (a > start && a < base) hit = true;
      else if (a === m.to && text.length > 0 && text.sliceString(0, 1) !== "\n") grows = true;
    } else if (a < base && b > start) hit = true;
  });
  if (hit || (grows && !rules.open(m.id))) return null;
  // Text typed right at its start stays outside; text typed right at its end joins it only as a change asked for
  const from = tr.changes.mapPos(m.from, 1), to = tr.changes.mapPos(m.to, grows ? 1 : -1), nb = tr.changes.mapPos(base, -1);
  if (to <= from || nb <= from) return null;
  if (to > nb && !rules.follows(tr.newDoc.sliceString(nb, to))) return null;
  let took = m.took;
  if (took) {
    // A piece that was taken out of the note again (undone, deleted) is not counted as taken any more
    const next = took.map(p => ({ from: tr.changes.mapPos(p.from, 1), to: tr.changes.mapPos(p.to, -1), text: p.text, n: p.n })).filter(p => p.to > p.from);
    took = next.length ? next : undefined;
  }
  const sel = m.sel === undefined ? undefined : tr.changes.mapPos(m.sel, 1);
  if (from === m.from && to === m.to && nb === base && sel === m.sel && sameTook(took, m.took)) return m;
  return { id: m.id, from, to, ...(nb < to ? { base: nb } : {}), ...(sel === undefined ? {} : { sel }), ...(took ? { took } : {}) };
}

function sameTook(a: Took[] | undefined, b: Took[] | undefined): boolean {
  if (!a || !b) return a === b;
  return a.length === b.length && a.every((p, i) => p.from === b[i].from && p.to === b[i].to);
}

export const taskMarks = StateField.define<readonly TaskMark[]>({
  create: () => [],
  update(marks, tr) {
    let out = marks;
    if (tr.docChanged && marks.length) {
      const kept: TaskMark[] = [];
      let same = true;
      for (const m of marks) {
        const n = moved(tr, m);
        if (n !== m) same = false;
        if (n) kept.push(n);
      }
      if (!same) out = kept; // edits below every task: the same list, so nothing is drawn again
    }
    for (const e of tr.effects) {
      if (e.is(markTask)) {
        const m = e.value, len = tr.state.doc.length;
        if (m.from < 0 || m.to > len || m.to <= m.from) continue;
        out = [...out.filter(x => x.id !== m.id), m].sort((a, b) => a.from - b.from);
      } else if (e.is(unmarkTask)) out = out.filter(x => x.id !== e.value);
      else if (e.is(tookPiece)) {
        const p = e.value;
        out = out.map(x => x.id === p.id ? { ...x, took: [...(x.took ?? []), { from: p.from, to: p.to, text: p.text, n: (x.took?.[x.took.length - 1]?.n ?? 0) + 1 }] } : x);
      }
    }
    return out;
  },
});

/** Ids whose mark was there before and is gone now (their request was changed or deleted). */
export function lostMarks(before: readonly TaskMark[], after: readonly TaskMark[]): number[] {
  if (before === after) return [];
  const still = new Set(after.map(m => m.id));
  return before.filter(m => !still.has(m.id)).map(m => m.id);
}

/** The pieces of each task that were in the note before and are gone now (taken out again), last taken first. */
export function untaken(before: readonly TaskMark[], after: readonly TaskMark[]): { id: number; text: string }[] {
  if (before === after) return [];
  const out: { id: number; text: string }[] = [];
  for (const b of before) {
    const a = after.find(m => m.id === b.id);
    if (!a || !b.took || a.took === b.took) continue;
    for (const p of [...b.took].reverse()) if (!a.took?.some(q => q.n === p.n)) out.push({ id: b.id, text: p.text });
  }
  return out;
}

/** The task whose request the cursor is on: inside it or at its end (where you stand after writing it). */
export function markAt(marks: readonly TaskMark[], pos: number): TaskMark | null {
  for (const m of marks) if (pos > m.from && pos <= m.to) return m;
  return null;
}

/** The task whose finished answer you closed with Esc (null = none). Leaving its request, or typing there, opens it again. */
export const closedTask = StateField.define<number | null>({
  create: () => null,
  update(v, tr) {
    for (const e of tr.effects) { if (e.is(closeTask)) v = e.value; else if (e.is(openTask)) v = null; }
    if (v !== null && (tr.selection || tr.docChanged)) {
      const id = v, m = tr.state.field(taskMarks, false)?.find(x => x.id === id);
      // Typing there (a change to the answer, ";;…") opens it again as well
      if (!m || !markAt([m], tr.state.selection.main.head) || (tr.docChanged && tr.isUserEvent("input"))) v = null;
    }
    return v;
  },
});

/** Counts the changes of tasks, so what is drawn for them is worked out again (and only then). */
export const taskRev = StateField.define<number>({
  create: () => 0,
  update: (v, tr) => (tr.effects.some(e => e.is(taskChanged)) ? v + 1 : v),
});
