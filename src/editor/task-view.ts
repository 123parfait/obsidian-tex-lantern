// What an AI task looks like in the note while the cursor is somewhere else: its request is lightly underlined and a
// small mark at the end of that line says how far it is (waiting, writing, ready, failed). Clicking the mark puts the
// cursor there, which opens the answer. Also tells the task service when a request was changed or deleted, and when
// an editor opens a note that has tasks. With no tasks none of this draws or runs anything.
import type { Extension, StateField } from "@codemirror/state";
import { Decoration, DecorationSet, EditorView, ViewPlugin, ViewUpdate, WidgetType } from "@codemirror/view";
import { T } from "../i18n";
import type { Task } from "../tasks/types";
import type { Ghost } from "./state";
import { talkAnchors } from "./talk-anchors";
import { TaskMark, closedTask, lostMarks, taskMarks, taskRev, untaken } from "./task-marks";

/** What this part needs of the task service. */
export interface TaskViewHost {
  get(id: number): Task | undefined;
  attach(view: EditorView): void;
  detach(view: EditorView): void;
  /** Where the requests are now, with the text around them (to tell them from copies in a reopened note). */
  seen(marks: readonly TaskMark[], doc: EditorView["state"]["doc"]): void;
  lost(ids: number[], view: EditorView): void;
  restore(view: EditorView): void;
  noteOf(state: EditorView["state"]): string;
  /** A piece taken before came out of the note again (undo): it belongs to the answer again. */
  gaveBack(id: number, piece: string): void;
  /** Redo put a piece back at [from, to), right before the request of this task. */
  retook(view: EditorView, id: number, from: number, to: number): void;
}

/** The words of a mark. A deep request also shows how long it has been thinking. */
export function markLabel(t: Pick<Task, "state" | "mode" | "startedAt">, now = Date.now()): string {
  if (t.state === "queued") return T("排队中", "waiting");
  if (t.state === "ready") return T("✓ 已就绪", "✓ ready");
  if (t.state === "failed") return T("⚠ 没写成", "⚠ failed");
  if (t.mode !== "deep") return T("生成中", "writing");
  return T("分析中", "thinking") + ` ${Math.max(0, Math.round((now - t.startedAt) / 1000))}s`;
}

class TaskMarker extends WidgetType {
  constructor(readonly id: number, readonly task: Pick<Task, "state" | "mode" | "startedAt">, readonly label: string) { super(); }
  eq(o: TaskMarker) { return o.id === this.id && o.task.state === this.task.state && o.task.mode === this.task.mode && (o.label === this.label || this.ticks()); }
  /** A deep request that is thinking counts its own seconds (the editor is not asked to draw again for that). */
  private ticks() { return this.task.state === "running" && this.task.mode === "deep"; }
  toDOM(view: EditorView) {
    const el = createSpan({ cls: `tl-task is-${this.task.state}` });
    if (this.task.state === "running") el.createSpan({ cls: "tl-spin" });
    const text = el.createSpan({ text: this.label });
    el.setAttribute("aria-label", T("AI 任务：点一下，或把光标移到这一行，就能看到", "AI task: click it, or move the cursor to this line, to see it"));
    if (this.ticks()) {
      const t = this.task;
      const timer = window.setInterval(() => { if (el.isConnected) text.textContent = markLabel(t); else window.clearInterval(timer); }, 1000);
      el.dataset.tlTimer = String(timer);
    }
    // A click (or a tap on a phone) goes to the request: the answer opens there
    el.addEventListener("pointerdown", e => {
      e.preventDefault(); e.stopPropagation();
      view.dispatch({ selection: { anchor: view.posAtDOM(el) }, scrollIntoView: true });
      view.focus();
    });
    return el;
  }
  destroy(dom: HTMLElement) { if (dom.dataset.tlTimer) window.clearInterval(Number(dom.dataset.tlTimer)); }
  ignoreEvent() { return true; }
}

const requestMark = Decoration.mark({ class: "tl-task-req" });
/** The selected text a request is about: it stays marked while the task works on it. */
const targetMark = Decoration.mark({ class: "tl-sel-target" });

/** The decorations for the tasks of this editor (none at all when it has no tasks). */
export function taskDecorations(marks: readonly TaskMark[], showing: number | undefined, get: (id: number) => Task | undefined): DecorationSet {
  if (!marks.length) return Decoration.none;
  const out = [];
  for (const m of marks) {
    const t = get(m.id);
    if (!t) continue;
    if (m.sel !== undefined && m.sel < m.from) out.push(targetMark.range(m.sel, m.from));
    out.push(requestMark.range(m.from, m.to));
    // While its own gray text shows at the cursor, that says it all
    if (m.id !== showing) out.push(Decoration.widget({ widget: new TaskMarker(m.id, { state: t.state, mode: t.mode, startedAt: t.startedAt }, markLabel(t)), side: 1 }).range(m.to));
  }
  return Decoration.set(out, true);
}

/** Runs something right after the current editor update (never inside it: cancelling a task draws again). */
const later = (fn: () => void) => { void Promise.resolve().then(fn); };

/**
 * Follows one editor: tells the task service when a request was changed or deleted (its mark is gone), where the
 * requests are now, and when the editor shows another note. Its own class so tests can run it without a real editor.
 */
export class TaskWatch {
  private note: string;
  private dead = false;
  constructor(private host: TaskViewHost, private view: EditorView) {
    host.attach(view);
    this.note = host.noteOf(view.state);
    later(() => { if (!this.dead) host.restore(view); });
  }
  update(u: Pick<ViewUpdate, "startState" | "state" | "docChanged"> & Partial<Pick<ViewUpdate, "changes" | "transactions">>) {
    const before = u.startState.field(taskMarks, false) ?? [], after = u.state.field(taskMarks, false) ?? [];
    if (before !== after || (u.docChanged && after.length)) this.host.seen(after, u.state.doc);
    if (before !== after) {
      const lost = lostMarks(before, after);
      if (lost.length) later(() => { if (!this.dead) this.host.lost(lost, this.view); });
      // Undo took a piece out of the note again: it goes back to the front of its answer (never lost, never twice)
      const back = u.transactions?.some(t => t.isUserEvent("undo")) ? untaken(before, after) : [];
      if (back.length) later(() => { if (!this.dead) for (const p of back) this.host.gaveBack(p.id, p.text); });
    }
    if (!u.docChanged) return;
    // Redo put a piece back right before a request: it counts as taken again
    if (after.length && u.changes && u.transactions?.some(t => t.isUserEvent("redo"))) {
      u.changes.iterChanges((_a, _b, fromB, toB) => {
        const m = toB > fromB ? after.find(x => x.from === toB) : undefined;
        if (m) later(() => { if (!this.dead) this.host.retook(this.view, m.id, fromB, toB); });
      });
    }
    // The same editor shows another note now: that note's tasks get their marks back
    const note = this.host.noteOf(u.state);
    if (note !== this.note) { this.note = note; later(() => { if (!this.dead) this.host.restore(this.view); }); }
  }
  destroy() { this.dead = true; this.host.detach(this.view); }
}

export function makeTaskView(host: TaskViewHost, ghost: StateField<Ghost | null>): Extension {
  return [taskMarks, closedTask, taskRev, talkAnchors,
    EditorView.decorations.compute([taskMarks, taskRev, ghost], state => {
      const g = state.field(ghost, false);
      return taskDecorations(state.field(taskMarks), g?.items[g.index]?.task, id => host.get(id));
    }),
    ViewPlugin.define(view => new TaskWatch(host, view))];
}
