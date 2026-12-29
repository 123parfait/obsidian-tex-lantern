// Where the AI tasks stand in the open editors: each task's request is followed through your edits (its mark), found
// again when its note is opened again, and the editors that show a task are told when it changes. A request that is
// changed or deleted ends its task; one whose place cannot be found for sure is never put anywhere by guessing (its
// answer is kept to bring back). Only the editors and the queue are touched here, never the AI.
import { noteSum } from "../core/anchor";
import type { EditorState, Text } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { Notice } from "obsidian";
import { setEffect } from "../editor/state";
import { talkAnchors } from "../editor/talk-anchors";
import { talkUi } from "../editor/talk-ui";
import { T } from "../i18n";
import { TaskMark, markAt, markTask, taskChanged, taskMarks, unmarkTask } from "../editor/task-marks";
import type { TaskBoard } from "../tasks/board";
import { AROUND, Around, Place, locate, locatePoint } from "../tasks/locate";
import { Task, TaskState, answerOf } from "../tasks/types";
import type { KeptPlace } from "../discuss/history";
import { PLACE_TEXT } from "../discuss/history-format";
import { headingsAt } from "../context/identity";
import { type Kept, KeptAnswers, lostItem } from "./task-kept";

export class TaskPlaces {
  /** The editors that are open now (editor/task-view.ts tells). */
  readonly views = new Set<EditorView>();
  /** Where each task's request was last seen (to find it again in a reopened note). */
  private where = new Map<number, number>();
  /** The text right around each request when it was last seen: a copy elsewhere, or a request changed while the note was closed, does not match. */
  private around = new Map<number, Around>();
  private states = new Map<number, TaskState>();
  /** Answers whose place was lost (see task-kept.ts), and tasks still working whose place was lost. */
  readonly kept = new KeptAnswers();
  private orphans = new Set<number>();

  constructor(private board: () => TaskBoard, private noteOf: (state: EditorState) => string, private gone?: (talk: number) => void,
    /** Its answer as it goes into a note (discuss/to-note.ts), and what it rests on. */
    private asPut: (t: Task) => Pick<Kept, "answer" | "rests"> = t => ({ answer: answerOf(t) })) {}

  /** A new task's request stands at `from`. */
  placed(id: number, from: number) { this.where.set(id, from); }

  attach(view: EditorView) { this.views.add(view); }
  detach(view: EditorView) { this.views.delete(view); }

  /** The marks of an editor changed: remember where each request is now. */
  seen(marks: readonly TaskMark[], doc?: Text) {
    for (const m of marks) {
      this.where.set(m.id, m.from);
      if (!doc) continue;
      const start = m.sel ?? m.from;
      this.around.set(m.id, { left: doc.sliceString(Math.max(0, start - AROUND), start), right: doc.sliceString(m.to, Math.min(doc.length, m.to + AROUND)) });
    }
  }

  /**
   * Marks went away without the task being taken or cancelled: the request was changed or deleted → the task is
   * cancelled. Not when the editor now shows another note (the task waits for its own note to come back).
   */
  lost(ids: number[], view: EditorView) {
    const note = this.noteOf(view.state), board = this.board();
    for (const id of ids) {
      const t = board.get(id);
      if (!t || (t.note && t.note !== note) || this.heldElsewhere(id, view)) continue;
      // Its place went with the text around it: the discussion stays kept, as lost (design baseline 1.0)
      if (t.versions.length) this.gone?.(t.talk);
      // You changed the words it was about: said, or you would wait for an answer that never comes
      if (t.selected !== undefined && !settledBefore(t)) new Notice(T("你改了选中的内容，这次请求停了，笔记没有动", "You changed what was selected: this request was stopped, your note is as you left it"), 5000);
      board.remove(id);
    }
  }

  private heldElsewhere(id: number, but: EditorView): boolean {
    for (const v of this.views) if (v !== but && v.state.field(taskMarks, false)?.some(m => m.id === id)) return true;
    return false;
  }

  /**
   * An editor opened a note (or shows another one now): the tasks of that note get their marks back, found by the
   * request text. A request that is not there any more, or cannot be told from a copy of itself, ends its task:
   * an answer is never put somewhere by guessing.
   */
  restore(view: EditorView) {
    const board = this.board();
    if (!board.size || !this.views.has(view)) return;
    const state = view.state, note = this.noteOf(state), marks = state.field(taskMarks, false);
    if (!note || !marks) return;
    // A request asked in a discussion box has no line of its own: it is found through the answer of its discussion
    // A box request's point left over from the note shown before (it was at the very start or end): not here
    const strays = marks.filter(m => m.point && board.get(m.id)?.note && board.get(m.id)?.note !== note).map(m => unmarkTask.of(m.id));
    if (strays.length) view.dispatch({ effects: strays });
    const mine = board.inNote(note).filter(t => !t.loose && !marks.some(m => m.id === t.id));
    if (!mine.length) return;
    const doc = state.doc.toString(), taken: (Place & { id: number })[] = marks.map(m => ({ from: m.from, to: m.to, id: m.id }));
    // Two asked at one place stand there together again; any other place that is held is not this one's
    const others = (id: number) => taken.filter(p => !this.together(p.id, id));
    const effects = [];
    let lost: "ready" | "running" | null = null;
    for (const t of mine) {
      // A request from the request box: found by the text around its place only
      if (t.boxed) {
        const at = locatePoint(doc, this.around.get(t.id), this.where.get(t.id) ?? 0, others(t.id), t.selected ?? "");
        const sel = at !== null && t.selected !== undefined ? at - t.selected.length : undefined;
        if (at !== null) { taken.push({ from: at, to: at, id: t.id }); effects.push(markTask.of({ id: t.id, from: at, to: at, point: true, ...(sel === undefined ? {} : { sel }) })); }
        else if (doc.length && !this.heldElsewhere(t.id, view)) lost = this.placeLost(t) ?? lost;
        continue;
      }
      // A request about selected text: locate() also checks that text still stands right before it, unchanged
      const p = locate(doc, t.source, this.where.get(t.id) ?? 0, taken, t.selected, this.around.get(t.id));
      const sel = p && t.selected !== undefined ? p.from - t.selected.length : undefined;
      if (p) { taken.push({ ...p, id: t.id }); effects.push(markTask.of({ id: t.id, from: p.from, to: p.to, ...(sel === undefined ? {} : { sel }) })); }
      else if (doc.length && !this.heldElsewhere(t.id, view)) lost = this.placeLost(t) ?? lost;
    }
    // Said once at the cursor: the answer is not lost, the command brings it back
    if (lost) effects.push(setEffect.of({ items: [lostItem(state.selection.main.head, lost === "running")], index: 0 }));
    if (effects.length) view.dispatch({ effects });
  }

  /** Its place cannot be found for sure: never put anywhere, but an answer is kept (a working task keeps working for it). */
  private placeLost(t: Task): "ready" | "running" | null {
    if (t.state === "running" || t.state === "queued") { this.orphans.add(t.id); t.note = ""; return "running"; }
    const ready = t.versions.length > 0;
    if (ready) this.kept.keep({ ...this.asPut(t), request: t.request, note: t.note, math: t.math, deep: t.mode === "deep" });
    this.board().remove(t.id);
    return ready ? "ready" : null;
  }

  /** A task changed: the editors that show its request draw it again. Nothing is sent to an editor that would look the same. */
  changed(t: Task, removed: boolean) {
    if (this.orphans.has(t.id)) {
      if (removed || t.state === "ready" || t.state === "failed") this.orphans.delete(t.id);
      if (!removed && t.versions.length && t.state === "ready") this.kept.keep({ ...this.asPut(t), request: t.request, note: "", math: t.math, deep: t.mode === "deep" });
      if (!removed && (t.state === "ready" || t.state === "failed")) queueMicrotask(() => this.board().remove(t.id));
    }
    const was = this.states.get(t.id);
    if (removed) { this.states.delete(t.id); this.where.delete(t.id); this.around.delete(t.id); } else this.states.set(t.id, t.state);
    // Only the answer so far grew: that shows nowhere but under the cursor, or in the open box of its discussion
    const onlyPartial = !removed && was === "running" && t.state === "running";
    for (const v of [...this.views]) {
      const m = v.state.field(taskMarks, false)?.find(x => x.id === t.id);
      // A request asked in a discussion box shows in that box, under the answer of its discussion
      if (!m && !(t.loose && v.state.field(talkAnchors, false)?.some(a => a.talk === t.talk))) continue;
      if (m && onlyPartial && markAt([m], v.state.selection.main.head, v.state.doc) === null && !v.state.field(talkUi, false)?.open.includes(t.talk)) continue;
      try { v.dispatch({ effects: removed ? [unmarkTask.of(t.id), taskChanged.of(t.id)] : taskChanged.of(t.id) }); } catch { /* that editor is closing */ }
    }
  }

  /** Something a discussion shows changed without its task changing: the editors that show it draw it again. */
  redraw(talk: number) {
    for (const v of [...this.views]) {
      if (!this.standsIn(v, talk)) continue;
      try { v.dispatch({ effects: taskChanged.of(0) }); } catch { /* that editor is closing */ }
    }
  }

  /** These two requests stood at the very same place when they were last seen. */
  private together(a: number, b: number): boolean {
    const x = this.around.get(a), y = this.around.get(b);
    return !!x && !!y && this.where.get(a) === this.where.get(b) && x.right === y.right;
  }

  /** The editor a discussion stands in now, at its request or at the answer you took (null = in none that is open). */
  viewOf(talk: number): EditorView | null { for (const v of this.views) if (this.standsIn(v, talk)) return v; return null; }
  private standsIn(v: EditorView, talk: number): boolean {
    return !!v.state.field(taskMarks, false)?.some(m => this.board().get(m.id)?.talk === talk) || !!v.state.field(talkAnchors, false)?.some(a => a.talk === talk);
  }

  /**
   * Where discussion `talk` (of note `note`) was asked, for keeping it: in an open editor, the place of its request
   * (the point of a request from the box; the start of an old request line), else where its taken answer begins,
   * with the text right around it and the headings above. Its note open but neither there: "gone". Its note not
   * open: where it was last seen (less text around it). None: undefined.
   */
  placeOf(talk: number, note?: string): KeptPlace | "gone" | undefined {
    const tasks = this.board().list().filter(t => t.talk === talk);
    for (const v of this.views) {
      const st = v.state, doc = st.doc;
      for (const t of tasks) {
        if (t.note && t.note !== this.noteOf(st)) continue;
        const m = st.field(taskMarks, false)?.find(x => x.id === t.id);
        if (!m) continue;
        // The selected text a request is about stands between `at` and the request (the quote, kept apart)
        const at = m.sel ?? m.from, end = m.point ? m.from : m.to;
        return placeIn(doc, at, end, t.selected);
      }
      const a = st.field(talkAnchors, false)?.find(x => x.talk === talk);
      if (a) return placeIn(doc, a.from, a.from);
    }
    if (note && [...this.views].some(v => this.noteOf(v.state) === note)) return "gone";
    for (const t of tasks) {
      const around = this.around.get(t.id), at = this.where.get(t.id);
      if (around && at !== undefined) return { at, left: around.left, right: around.right, ...(t.selected ? { quote: t.selected } : {}) };
    }
    return undefined;
  }

  /** Plugin off: forget every place. */
  clear() { this.views.clear(); this.where.clear(); this.around.clear(); this.states.clear(); this.kept.clear(); this.orphans.clear(); }
}

const settledBefore = (t: Task) => t.state !== "queued" && t.state !== "running";

/** A place in a note as it is kept: `at` (where it begins), the text before it and after `end`, the headings above. */
function placeIn(doc: Text, at: number, end: number, quote?: string): KeptPlace {
  const heads = headingsAt(doc, at);
  return { at, left: doc.sliceString(Math.max(0, at - PLACE_TEXT), at), right: doc.sliceString(end, Math.min(doc.length, end + PLACE_TEXT)), ...(quote ? { quote } : {}), ...(heads.length ? { heads } : {}), sum: noteSum(doc.toString()) };
}
