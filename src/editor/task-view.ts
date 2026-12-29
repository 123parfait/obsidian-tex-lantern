// What an AI task looks like in the note while the cursor is somewhere else: its request is lightly underlined and a
// small mark at the end of that line says how far it is (waiting, writing, ready, failed). Clicking the mark puts the
// cursor there, which opens the answer. Also tells the task service when a request was changed or deleted, and when
// an editor opens a note that has tasks. With no tasks none of this draws or runs anything.
import type { Extension, Range, StateField } from "@codemirror/state";
import { Decoration, DecorationSet, EditorView, ViewPlugin, ViewUpdate, WidgetType } from "@codemirror/view";
import { T } from "../i18n";
import type { Task } from "../tasks/types";
import type { Ghost } from "./state";
import { Lamp, LampKind, LampShow, lampRanges } from "./lamps";
import { movedText } from "./anchor-back";
import { staysIn } from "./stays";
import { talkAnchors, talkLives } from "./talk-anchors";
import { talkUi } from "./talk-ui";
import { TaskMark, closedTask, lostMarks, taskMarks, taskRev, unmarkTask } from "./task-marks";
import { type Swap, takeUndo, undoneTakes } from "./task-undo";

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
  /** Is this discussion still there (talk-anchors.ts talkLives)? */
  lives?(talk: number): boolean;
  /** The discussions that show their own line or box in this editor now (their requests get no mark at the line end). */
  lined?(state: EditorView["state"]): Set<number>;
  /** true: a ready request gets no "✓ ready" at its line end either (settings: 讨论好了怎么告诉你 → nothing). */
  quiet?(): boolean;
  /** Ctrl+Z gave back the request of an answer that was taken: its task is ready there again (task-undo.ts). */
  untake?(id: number): boolean;
  /** Undone or done again: these rounds of a discussion stand in the note now, those do not. */
  stands?(s: Swap): void;
  /** Ctrl+Y took it again. */
  retake?(id: number): void;
  /** The 灯痕 of the discussions in this editor (see lamps.ts), and which of them show (settings). */
  lamps?(state: EditorView["state"]): Lamp[];
  lampShow?(): LampShow;
  /** false = TeX Lantern is paused: nothing of this is drawn (editor/on-off.ts). */
  on?(): boolean;
  /** The answer of this task showed (its gray text at the cursor): it is not new any more. */
  look?(id: number): void;
}

/** The state of a request's mark: at work, failed, or ready (it is not in the note yet) and looked at or not. */
export function taskLamp(t: Pick<Task, "state" | "looked">): LampKind {
  return t.state === "failed" ? "fail" : t.state === "ready" ? (t.looked ? "kept" : "fresh") : "think";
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
export function taskDecorations(marks: readonly TaskMark[], showing: number | undefined, get: (id: number) => Task | undefined, lined?: Set<number>, quiet = false): DecorationSet {
  return marks.length ? Decoration.set(taskRanges(marks, showing, get, lined, quiet), true) : Decoration.none;
}

function taskRanges(marks: readonly TaskMark[], showing: number | undefined, get: (id: number) => Task | undefined, lined?: Set<number>, quiet = false): Range<Decoration>[] {
  const out: Range<Decoration>[] = [];
  for (const m of marks) {
    const t = get(m.id);
    if (!t) continue;
    if (m.point) {
      if (m.sel !== undefined && m.sel < m.from) out.push(targetMark.range(m.sel, m.from));
      // Nothing else: its 灯痕 at the line end says how far it is (user 12-20: one thing said in one place)
      continue;
    }
    if (m.sel !== undefined && m.sel < m.from) out.push(targetMark.range(m.sel, m.from));
    out.push(requestMark.range(m.from, m.to));
    // While its own gray text shows at the cursor, or its discussion has a line or box of its own, that says it all
    if (m.id !== showing && !lined?.has(t.talk) && !(quiet && t.state === "ready")) out.push(Decoration.widget({ widget: new TaskMarker(m.id, { state: t.state, mode: t.mode, startedAt: t.startedAt }, markLabel(t)), side: 1 }).range(m.to));
  }
  return out;
}

/** The task whose answer the gray text at the cursor shows (a folded discussion's short line shows none of it). */
export const shownTask = (g: Ghost | null | undefined): number | undefined => { const it = g?.items[g.index]; return it && it.id !== "task-fold" ? it.task : undefined; };

/** Runs something right after the current editor update (never inside it: cancelling a task draws again). */
const later = (fn: () => void) => { void Promise.resolve().then(fn); };

/**
 * Follows one editor: tells the task service when a request was changed or deleted (its mark is gone), where the
 * requests are now, and when the editor shows another note. Its own class so tests can run it without a real editor.
 */
/**
 * Keeps the cursor's line at the same height on screen while what comes back after an undo is drawn (it used to
 * move the view by about a line, user 12-18). Reads where it is now, and puts it back after the next drawings.
 */
export function holdCursor(view: EditorView) {
  if (typeof view.coordsAtPos !== "function" || !view.scrollDOM) return;
  const top = () => { try { return view.coordsAtPos(view.state.selection.main.head)?.top ?? null; } catch { return null; } };
  const was = top();
  if (was === null) return;
  const fix = () => view.requestMeasure({ key: "tl-hold-cursor", read: top, write: now => { if (now !== null && Math.abs(now - was) > 1) view.scrollDOM.scrollTop += now - was; } });
  for (const ms of [0, 50, 200]) window.setTimeout(fix, ms);
}

export class TaskWatch {
  private note: string;
  private dead = false;
  /** showing: the task whose gray text is at the cursor now (it counts as looked at). */
  constructor(private host: TaskViewHost, private view: EditorView, private showing?: (state: EditorView["state"]) => number | undefined) {
    host.attach(view);
    this.note = host.noteOf(view.state);
    later(() => { if (!this.dead) host.restore(view); });
  }
  update(u: Pick<ViewUpdate, "startState" | "state" | "docChanged">) {
    const shown = this.showing?.(u.state);
    if (shown !== undefined && this.host.get(shown)?.state === "ready" && !this.host.get(shown)?.looked) later(() => { if (!this.dead) this.host.look?.(shown); });
    const undone = u.state.field(undoneTakes, false);
    if (undone && undone !== u.startState.field(undoneTakes, false)) later(() => {
      if (this.dead) return;
      // The request and its answer come back above or at the cursor: the cursor's line stays where it is on screen
      holdCursor(this.view);
      // Too long ago (or not known any more): the request is back as a line not sent yet, with no mark
      const gone = undone.untook.filter(t => !this.host.untake?.(t.id)).map(t => unmarkTask.of(t.id));
      if (gone.length) this.view.dispatch({ effects: gone });
      for (const t of undone.retook) this.host.retake?.(t.id);
      for (const s of undone.swaps) this.host.stands?.(s);
      // The answer that stands in the note is another one now: the discussion is reached from that one
      if (undone.swaps.length) this.host.restore(this.view);
    });
    const before = u.startState.field(taskMarks, false) ?? [], after = u.state.field(taskMarks, false) ?? [];
    // Text moved around a request, or around an answer that was taken: the places of their discussions are noted again
    if (before !== after || (u.docChanged && (after.length || u.state.field(talkAnchors, false)?.length || u.startState.field(talkAnchors, false)?.length))) this.host.seen(after, u.state.doc);
    if (before !== after) {
      const lost = lostMarks(before, after);
      if (lost.length) later(() => { if (!this.dead) this.host.lost(lost, this.view); });
    }
    if (!u.docChanged) return;
    // The same editor shows another note now: that note's tasks get their marks back
    const note = this.host.noteOf(u.state);
    if (note !== this.note) { this.note = note; later(() => { if (!this.dead) this.host.restore(this.view); }); }
  }
  destroy() { this.dead = true; this.host.detach(this.view); }
}

export function makeTaskView(host: TaskViewHost, ghost: StateField<Ghost | null>): Extension {
  return [taskMarks, closedTask, taskRev, talkAnchors, movedText, talkLives.of(id => host.lives?.(id) ?? true), takeUndo,
    EditorView.decorations.compute([taskMarks, taskRev, ghost, talkUi, talkAnchors, "selection"], state => {
      const g = state.field(ghost, false), marks = state.field(taskMarks), anchors = state.field(talkAnchors);
      if ((!marks.length && !anchors.length) || host.on?.() === false) return Decoration.none;
      const lined = host.lined?.(state), lineEnd = (pos: number) => state.doc.lineAt(Math.min(pos, state.doc.length)).to;
      const out = marks.length ? taskRanges(marks, g?.items[g.index]?.task, id => host.get(id), lined, host.quiet?.()) : [];
      // 灯痕: not for an old request line (its own line end says it). One that shows now (its box open, its gray text at the
      // cursor) keeps its mark whatever the setting, so a second click folds it
      const lamps = host.lamps?.(state).filter(l => !l.line) ?? [];
      const showing = g?.items[g.index]?.task, open = state.field(talkUi, false)?.open ?? [], keep = new Set(open);
      // Said already: in its box, open or standing aside, or by the answer itself that shows now
      const aside = state.field(talkUi, false)?.aside, answered = g?.items[g.index]?.id === "task" ? showing : undefined;
      const stays = staysIn(state).map(x => x.id);
      for (const l of lamps) if (l.talk === aside || open.includes(l.talk) || (l.task !== undefined && (l.task === answered || stays.includes(l.task)))) l.quiet = true;
      for (const l of lamps) if (!l.thing && !state.doc.lineAt(Math.min(l.at, state.doc.length)).text.trim()) l.alone = true;
      for (const l of lamps) if (l.task !== undefined && (l.task === showing || stays.includes(l.task))) keep.add(l.talk);
      out.push(...lampRanges(lamps, host.lampShow?.() ?? "open", lineEnd, keep));
      return out.length ? Decoration.set(out, true) : Decoration.none;
    }),
    ViewPlugin.define(view => new TaskWatch(host, view, state => shownTask(state.field(ghost, false))))];
}
