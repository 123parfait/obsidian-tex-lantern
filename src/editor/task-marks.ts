// Where each AI task's request stands in this editor. The places follow your edits (CodeMirror maps them), so a
// task stays at its own request however much you write above or below it. Changing or deleting the request itself
// takes its mark away: the task is cancelled then, and its answer can never land on text you have changed.
import { StateEffect, StateField, type Text, Transaction } from "@codemirror/state";
import { oneThing, thingIn } from "./thing";
import { linedUp } from "./table-range";

/**
 * One task's request in the text: [from, to). A request from the request box (0.5.3) is not in the text at all: its
 * mark is a point (point = true, from = to), the place its answer goes. Your edits move the point; nothing you
 * write cancels it (the request is not there to be changed).
 */
export interface TaskMark {
  id: number; from: number; to: number;
  point?: true;
  /**
   * Where the request ended when it was sent. On a finished answer you may type a change right after it
   * (";;换成标幺值"): that text, [base, to), is not sent yet. Left out = the same as `to`.
   */
  base?: number;
  /** The request is about selected text: where that text starts (it ends where the request starts). */
  sel?: number;
}

/** Put a task's mark here (a new task, one found again in a reopened note, or a change just sent). */
export const markTask = StateEffect.define<TaskMark>();
/** Take a task's mark away (answer taken, cancelled). */
export const unmarkTask = StateEffect.define<number>();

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
  /** It is about certain cells of the selected table: another row or column would shift them. */
  cells?(id: number): boolean;
}
let rules: MarkRules = { open: () => false, follows: () => false };
export function setMarkRules(r: MarkRules) { rules = r; }

const touches = (tr: Transaction, from: number, to: number) => { let hit = false; tr.changes.iterChanges((a, b) => { if (a < to && b > from) hit = true; else if (a === b && a > from && a < to) hit = true; }); return hit; };

/**
 * A whole table or drawing was selected and you go on changing it while AI works: the request stays with it, and the
 * answer is compared with what stands there then (core/hand-changes.ts). [sel, end) after the change; null = it is not that.
 */
function thingChanged(tr: Transaction, m: TaskMark, end: number): { sel: number; end: number } | null {
  if (m.sel === undefined || !touches(tr, m.sel, end)) return null;
  const was = tr.startState.doc, whole = (doc: Text, a: number, b: number) => { const t = oneThing(doc, a, b); return t && t.from === a && t.to === b ? t : null; }, to = was.sliceString(m.sel, end).trimEnd().length + m.sel, before = whole(was, m.sel, to);
  const sel = tr.changes.mapPos(m.sel, -1), now = tr.changes.mapPos(to, 1), after = before && whole(tr.newDoc, sel, now);
  if (!before || !after || before.kind !== after.kind) return null;
  const shape = (doc: Text, t: { from: number; to: number }) => [doc.lineAt(t.to).number - doc.lineAt(t.from).number, doc.lineAt(t.from).text.split("|").length].join();
  return rules.cells?.(m.id) && shape(was, before) !== shape(tr.newDoc, after) ? null : { sel, end: tr.changes.mapPos(end, 1) };
}

/**
 * A mark after this change, or null when the request itself (or the selected text it is about) was changed: then
 * its task is cancelled, so an answer can never land on text that is not what was asked about any more.
 * Writing before it does not count, and neither does a new line right after it (you pressed Enter and went on).
 * Text typed right after it does, unless the task has an answer and the text begins a change to it.
 */
function moved(tr: Transaction, m: TaskMark): TaskMark | null {
  if (m.point) {
    const mine = thingChanged(tr, m, m.from);
    if (mine) return { ...m, from: mine.end, to: mine.end, sel: mine.sel };
    if (m.sel !== undefined && touches(tr, m.sel, m.from)) {
      const sel = tr.changes.mapPos(m.sel, -1), at = tr.changes.mapPos(m.from, 1);
      if (linedUp(tr.startState.doc.sliceString(m.sel, m.from), tr.newDoc.sliceString(sel, at))) return { ...m, from: at, to: at, sel };
    }
    // About selected text: changing that text cancels it (the answer must never land on text that is not what was asked about)
    if (m.sel !== undefined) {
      let hit = false;
      tr.changes.iterChanges((a, b) => { if (a === b ? a > m.sel! && a < m.from : a < m.from && b > m.sel!) hit = true; });
      if (hit) return null;
    }
    // Text around it replaced or deleted as a whole (another note shown, a paragraph cut), or all its line's text before
    // it (the sentence it was asked after is gone: it must not slide onto the paragraph above): its place is gone
    let gone = false;
    const start = tr.startState.doc.lineAt(m.from).from;
    tr.changes.iterChanges((a, b) => { if ((a < m.from && b > m.from) || (start < m.from && a <= start && b >= m.from)) gone = true; });
    if (gone) return null;
    // it stays before what you write right at its place after sending (you go on writing; the answer goes where you asked)
    const at = tr.changes.mapPos(m.from, -1), sel = m.sel === undefined ? undefined : tr.changes.mapPos(m.sel, 1);
    if (sel !== undefined && sel >= at) return null;
    return at === m.from && sel === m.sel ? m : { ...m, from: at, to: at, ...(sel === undefined ? {} : { sel }) };
  }
  const mine = thingChanged(tr, m, m.from), base = m.base ?? m.to, start = mine ? m.from : m.sel ?? m.from;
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
  const sel = m.sel === undefined ? undefined : mine?.sel ?? tr.changes.mapPos(m.sel, 1);
  if (from === m.from && to === m.to && nb === base && sel === m.sel) return m;
  return { id: m.id, from, to, ...(nb < to ? { base: nb } : {}), ...(sel === undefined ? {} : { sel }) };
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
        if (m.from < 0 || m.to > len || (m.point ? m.to !== m.from : m.to <= m.from)) continue;
        out = [...out.filter(x => x.id !== m.id), m].sort((a, b) => a.from - b.from);
      } else if (e.is(unmarkTask)) out = out.filter(x => x.id !== e.value);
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

/**
 * The task whose request the cursor is on: inside it or at its end (where you stand after writing it). Several asked at
 * one place (user 12-27: a new question never takes an old discussion away): the newest one is what shows there. One
 * about a table or a drawing: also the line after it, as Obsidian draws the thing over its own text and nothing shows in there.
 */
export function markAt(marks: readonly TaskMark[], pos: number, doc?: Text): TaskMark | null {
  const last = (on: (m: TaskMark) => boolean) => { for (let i = marks.length - 1; i >= 0; i--) if (on(marks[i])) return marks[i]; return null; };
  return last(m => (m.point ? pos === m.from : pos > m.from && pos <= m.to)) ?? last(m => !!doc && !!m.point && m.sel !== undefined && pos === m.from + 1 && thingIn(doc, m.sel, m.from)?.to === m.from);
}

/** A newer request stands at the same place, so this one never shows as gray text there: it is read in its box. */
export const isUnder = (marks: readonly TaskMark[], m: TaskMark) => (markAt(marks, m.to)?.id ?? m.id) !== m.id;

/** The task whose finished answer you closed with Esc (null = none). Leaving its request, or typing there, opens it again. */
export const closedTask = StateField.define<number | null>({
  create: () => null,
  update(v, tr) {
    for (const e of tr.effects) { if (e.is(closeTask)) v = e.value; else if (e.is(openTask)) v = null; }
    if (v !== null && (tr.selection || tr.docChanged)) {
      const id = v, m = tr.state.field(taskMarks, false)?.find(x => x.id === id);
      // Typing there (a change to the answer, ";;…") opens it again as well
      if (!m || !markAt([m], tr.state.selection.main.head, tr.state.doc) || (tr.docChanged && tr.isUserEvent("input"))) v = null;
    }
    return v;
  },
});

/** Counts the changes of tasks, so what is drawn for them is worked out again (and only then). */
export const taskRev = StateField.define<number>({
  create: () => 0,
  update: (v, tr) => (tr.effects.some(e => e.is(taskChanged)) ? v + 1 : v),
});
