// AI tasks in the editor: ";;request" (quick) and ";;;request" (deep) become tasks that work in the background while
// you keep writing. Each one stays at its own request: a small mark at the end of that line says how far it is, and
// its answer only shows when the cursor comes back there. Nothing is ever put into the note by itself: Tab takes an
// answer (one undo gives the request back), Esc cancels, and changing or deleting the request cancels too.
// With no tasks, nothing here runs: no timer, no AI program, no work per keystroke beyond one empty-list check.
import type { EditorState, Text } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { Suggestion, contextAt } from "../core";
import type { AskHow } from "../ai/client";
import { selTarget, targetEffect } from "../editor/sel-guard";
import type { Ghost } from "../editor/state";
import { TaskMark, markAt, markTask, setMarkRules, taskChanged, taskMarks, tookPiece, unmarkTask } from "../editor/task-marks";
import type { CoachSettings } from "../settings/settings";
import { RunHandle, TaskBoard } from "../tasks/board";
import { AROUND, Around, locate } from "../tasks/locate";
import { wholePieces } from "../tasks/pieces";
import { Task, TaskState, answerOf } from "../tasks/types";
import { ASK_TIMEOUT, DEEP_AFTER, DEEP_BEFORE, DEEP_TIMEOUT, MAX_ANSWER, MAX_DEEP_ANSWER, QUICK_AFTER, QUICK_BEFORE, askPrompt, changeIn, continuePrompt, deepPrompt, placeOf, readAskAnswer, revisePrompt, rewritePrompt, startsRequest } from "./ask";
import { whereOf } from "./selection-rewrite";
import { taskGhostAt } from "./task-ghost";
import { KeptAnswers, keptItems, lostItem } from "./task-kept";
import { setEffect } from "../editor/state";

/** What the tasks need from the app. */
export interface TaskHost {
  settings(): CoachSettings;
  saveSoon(): void;
  /** One AI request (the AI client's ask). */
  ask(prompt: string, how: AskHow): Promise<string>;
  /** AI may be asked now: you turned it on and the mode allows it (auto = sent by itself after a pause). */
  mayAsk(auto: boolean): boolean;
  /** The same question without saying anything when the answer is no (for the gray hints). */
  aiOn(): boolean;
  /** A request failed in a way the settings can fix (signed out, wrong key, program too old): show the ⚠. */
  failure(code: string): void;
  styleNote(): string;
  /** The path of the note an editor shows ("" = none). */
  noteOf(state: EditorState): string;
  /** Fills in what the note will look like once the answer is taken. */
  preview?(state: EditorState, items: Suggestion[]): void;
}

/** The answer so far is passed on at most this often (ms). */
const PARTIAL_EVERY = 120;
/** A quick request that hands text back changed (selected text, a change to an answer) may take this long. */
const CHANGE_TIMEOUT = 90000;
/**
 * The longest answer asked for, in tokens (web services count them): a quick answer is short on purpose, text that
 * comes back whole (selected text, a change to an answer, deep work) may be longer. An answer that still gets too
 * long keeps its whole pieces. Claude Code / Codex have no such limit: there the prompt asks for a short answer.
 */
const QUICK_TOKENS = 1200, LONG_TOKENS = 4000;

export class TaskService {
  readonly board: TaskBoard;
  /** The editors that are open now (editor/task-view.ts tells). */
  private views = new Set<EditorView>();
  /** Where each task's request was last seen (to find it again in a reopened note). */
  private where = new Map<number, number>();
  /** The text right around each request when it was last seen: a copy elsewhere, or a request changed while the note was closed, does not match. */
  private around = new Map<number, Around>();
  private states = new Map<number, TaskState>();
  /** Answers whose place was lost (see task-kept.ts), and tasks still working whose place was lost. */
  readonly kept = new KeptAnswers();
  private orphans = new Set<number>();

  constructor(private host: TaskHost) {
    this.board = new TaskBoard({ run: (t, h) => this.run(t, h), changed: (t, removed) => this.changed(t, removed) });
    // A change may be typed right after the request of a task that has an answer (";;换成标幺值")
    setMarkRules({ open: id => this.board.get(id)?.state === "ready", follows: text => startsRequest(text, host.settings().askTrigger) });
  }

  // ---- sending ---------------------------------------------------------------------------------------------------

  /**
   * The request from `from` to the cursor becomes a task. deep = ";;;": the note around it goes along and AI thinks
   * it through. No request at all (";;" then Tab after text you wrote) = go on writing from there. A request typed
   * right after selected text changes that text. The note itself is not changed: only a mark is put on the request.
   */
  send(view: EditorView, from: number, request: string, deep = false, auto = false): Task | null {
    const host = this.host, state = view.state, to = state.selection.main.head, doc = state.doc;
    const marks = state.field(taskMarks, false);
    if (!marks || !state.selection.main.empty) return null;
    const s = host.settings(), target = state.field(selTarget, false);
    const sel = target && to > target.to && to <= target.end ? target : null;
    if (sel) {
      const c = changeIn(doc.sliceString(sel.to, to), s.askTrigger);
      if (!c) return null;
      from = sel.to; request = c.request; deep = c.deep;
    }
    request = request.trim();
    const at = sel ? sel.from : from, math = contextAt(doc, at).mode !== "none";
    if (to <= from || (!request && (!!sel || deep || !this.goesOn(state, from, to, math))) || !host.mayAsk(auto)) return null;
    // Asked again at the same place: the older task there is replaced
    for (const m of marks) if (m.from < to && from < m.to) this.board.remove(m.id);
    const before = (n: number) => doc.sliceString(Math.max(0, at - n), at), after = (n: number) => doc.sliceString(to, Math.min(doc.length, to + n));
    const rules = s.aiRules, style = host.styleNote(), selected = sel ? doc.sliceString(sel.from, sel.to) : undefined;
    const prompt = selected !== undefined
      ? rewritePrompt({ request, text: selected, deep, math, before: deep ? before(DEEP_BEFORE) : undefined, after: deep ? after(DEEP_AFTER) : undefined }, whereOf(doc.lineAt(at).text, math), rules, style)
      : !request ? continuePrompt(before(QUICK_BEFORE), after(QUICK_AFTER), rules, style)
        : deep ? deepPrompt(request, before(DEEP_BEFORE), after(DEEP_AFTER), math, rules, style)
          : askPrompt(request, before(QUICK_BEFORE), math, rules, style);
    const partly = deep && (at > DEEP_BEFORE || doc.length - to > DEEP_AFTER);
    const t = this.board.add({ mode: deep ? "deep" : "quick", note: host.noteOf(state), source: doc.sliceString(from, to), request, prompt, math, auto, selected, ...(partly ? { partly } : {}) });
    this.where.set(t.id, from);
    view.dispatch({ effects: sel ? [markTask.of({ id: t.id, from, to, sel: sel.from }), targetEffect.of(null)] : markTask.of({ id: t.id, from, to }) });
    return t;
  }

  /** ";;" alone goes on writing only right after text you wrote (not on an empty spot, not inside a formula). */
  private goesOn(state: EditorState, from: number, to: number, math: boolean): boolean {
    const line = state.doc.lineAt(from);
    return placeOf(state.doc.sliceString(Math.max(0, line.from - 400), to), state.doc.sliceString(line.from, to), from - line.from, math) === "prose";
  }

  /**
   * Tab on a change typed right after a finished answer (";;换成标幺值", ";;;为什么"): the next version is asked
   * for. Only the version on screen goes along; the answers the task already has stay, whatever comes back.
   */
  revise(view: EditorView, id: number): boolean {
    const state = view.state, doc = state.doc, m = state.field(taskMarks, false)?.find(x => x.id === id), t = this.board.get(id);
    if (!m || !t || t.state !== "ready" || m.base === undefined) return false;
    const s = this.host.settings(), c = changeIn(doc.sliceString(m.base, m.to), s.askTrigger);
    if (!c || !c.request || !this.host.mayAsk(false)) return false;
    const at = m.sel ?? m.from;
    const prompt = revisePrompt({ request: c.request, text: answerOf(t), deep: c.deep, math: t.math,
      before: c.deep ? doc.sliceString(Math.max(0, at - DEEP_BEFORE), at) : undefined, after: c.deep ? doc.sliceString(m.to, Math.min(doc.length, m.to + DEEP_AFTER)) : undefined }, s.aiRules, this.host.styleNote());
    if (!this.board.again(id, { mode: c.deep ? "deep" : "quick", prompt, source: doc.sliceString(m.from, m.to) })) return false;
    // What you typed is part of the request now
    view.dispatch({ effects: markTask.of({ id, from: m.from, to: m.to, sel: m.sel, took: m.took }) });
    return true;
  }

  private run(t: Task, h: RunHandle): Promise<string> {
    const deep = t.mode === "deep", s = this.host.settings();
    // Selected text, or a change to an answer, comes back whole: it may be as long as what went in
    const long = deep || t.selected !== undefined || t.round > 0, max = long ? MAX_DEEP_ANSWER : MAX_ANSWER;
    let shownAt = 0, stopped = false;
    return this.host.ask(t.prompt, {
      kind: t.mode, auto: t.auto, parallel: true, effort: deep ? "high" : "low", model: deep ? s.aiModelDeep ?? undefined : undefined,
      timeoutMs: deep ? DEEP_TIMEOUT : long ? CHANGE_TIMEOUT : ASK_TIMEOUT, maxTokens: long ? LONG_TOKENS : QUICK_TOKENS,
      onStop: stop => h.onCancel(stop),
      onCut: () => { stopped = true; },
      onPartial: text => {
        const now = Date.now();
        if (now - shownAt < PARTIAL_EVERY) return;
        shownAt = now;
        const part = readAskAnswer(text, max);
        if (part) h.partial(part);
      },
    }).then(raw => {
      if (h.cancelled()) return ""; // cancelled, or the plugin was turned off meanwhile: touch nothing
      if (s.aiReady !== true) { s.aiReady = true; this.host.saveSoon(); } // it works (whether it may run by itself stays your choice)
      const answer = readAskAnswer(raw, Infinity) ?? "";
      if (!stopped && answer.length <= max) return answer;
      // Too long: what is whole is kept. Text that takes the place of your own (selected text, a formula) is
      // never put in half
      const kept = t.selected !== undefined || t.math ? "" : wholePieces(answer, max, stopped);
      if (!kept) throw new Error("TOO_LONG");
      h.short();
      return kept;
    }).catch((e: unknown) => {
      const code = e instanceof Error ? e.message : String(e);
      if (!h.cancelled()) this.host.failure(code);
      throw e instanceof Error ? e : new Error(code);
    });
  }

  // ---- what you do with a task -----------------------------------------------------------------------------------

  /** Its answer went into the note (Tab): the task is done. */
  taken(id: number) { this.board.remove(id); }
  /**
   * Esc on a task that is waiting, working or failed. A change being made to an answer only stops that change (the
   * answer it had is back); otherwise the task is gone.
   */
  cancel(id: number) { if (!this.board.back(id)) this.board.remove(id); }
  /** Alt+[ / Alt+]: show the version before (-1) or after (+1). */
  step(id: number, dir: number) { return this.board.step(id, dir); }
  /** The first piece of the answer went into the note: what is left is the answer now. */
  took(id: number, rest: string) { return this.board.took(id, rest); }
  /** A piece taken before came out of the note again (undone): it is the start of the answer again. */
  gaveBack(id: number, piece: string) { this.board.gaveBack(id, piece); }
  /** Redo put a piece back into the note at [from, to): it counts as taken again (else it would be there twice). */
  retook(view: EditorView, id: number, from: number, to: number) {
    const t = this.board.get(id), text = view.state.doc.sliceString(from, to), m = view.state.field(taskMarks, false)?.find(x => x.id === id);
    if (!t || !m || m.from !== to || t.state !== "ready" || !text || answerOf(t).length <= text.length || !answerOf(t).startsWith(text)) return;
    this.board.took(id, answerOf(t).slice(text.length));
    view.dispatch({ effects: tookPiece.of({ id, from, to, text }) });
  }
  /** Tab on a failed task: ask again, this one only. */
  again(id: number) { this.board.again(id); }
  /** A note was renamed or deleted. */
  renamed(from: string, to: string) { this.board.moved(from, to); }
  deleted(note: string) { for (const t of this.board.inNote(note)) this.board.remove(t.id); }
  /** Plugin off: every request is stopped, every task forgotten. */
  stop() { this.board.stop(); this.views.clear(); this.where.clear(); this.around.clear(); this.states.clear(); this.kept.clear(); this.orphans.clear(); }
  /** The command "Bring back the latest AI answer": the kept answers at the cursor, Tab puts one in. */
  bringBack(view: EditorView) {
    const items = keptItems(this.kept.all(), view.state.selection.main.head);
    this.host.preview?.(view.state, items);
    view.dispatch({ effects: setEffect.of({ items, index: 0 }) });
  }

  // ---- editors ---------------------------------------------------------------------------------------------------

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
    const note = this.host.noteOf(view.state);
    for (const id of ids) {
      const t = this.board.get(id);
      if (t && (!t.note || t.note === note) && !this.heldElsewhere(id, view)) this.board.remove(id);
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
    if (!this.board.size || !this.views.has(view)) return;
    const state = view.state, note = this.host.noteOf(state), marks = state.field(taskMarks, false);
    if (!note || !marks) return;
    const mine = this.board.inNote(note).filter(t => !marks.some(m => m.id === t.id));
    if (!mine.length) return;
    const doc = state.doc.toString(), taken = marks.map(m => ({ from: m.from, to: m.to }));
    const effects = [];
    let lost: "ready" | "running" | null = null;
    for (const t of mine) {
      // A request about selected text: locate() also checks that text still stands right before it, unchanged
      const p = locate(doc, t.source, this.where.get(t.id) ?? 0, taken, t.selected, this.around.get(t.id));
      const sel = p && t.selected !== undefined ? p.from - t.selected.length : undefined;
      if (p) { taken.push(p); effects.push(markTask.of({ id: t.id, from: p.from, to: p.to, ...(sel === undefined ? {} : { sel }) })); }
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
    if (ready) this.kept.keep({ answer: answerOf(t), request: t.request, note: t.note, math: t.math, deep: t.mode === "deep" });
    this.board.remove(t.id);
    return ready ? "ready" : null;
  }

  /** A task changed: the editors that show its request draw it again. Nothing is sent to an editor that would look the same. */
  private changed(t: Task, removed: boolean) {
    if (this.orphans.has(t.id)) {
      if (removed || t.state === "ready" || t.state === "failed") this.orphans.delete(t.id);
      if (!removed && t.versions.length && t.state === "ready") this.kept.keep({ answer: answerOf(t), request: t.request, note: "", math: t.math, deep: t.mode === "deep" });
      if (!removed && (t.state === "ready" || t.state === "failed")) queueMicrotask(() => this.board.remove(t.id));
    }
    const was = this.states.get(t.id);
    if (removed) { this.states.delete(t.id); this.where.delete(t.id); this.around.delete(t.id); } else this.states.set(t.id, t.state);
    // Only the answer so far grew: that shows nowhere but under the cursor
    const onlyPartial = !removed && was === "running" && t.state === "running";
    for (const v of [...this.views]) {
      const m = v.state.field(taskMarks, false)?.find(x => x.id === t.id);
      if (!m) continue;
      if (onlyPartial && markAt([m], v.state.selection.main.head) === null) continue;
      try { v.dispatch({ effects: removed ? [unmarkTask.of(t.id), taskChanged.of(t.id)] : taskChanged.of(t.id) }); } catch { /* that editor is closing */ }
    }
  }

  // ---- what shows at the cursor ----------------------------------------------------------------------------------

  /** The gray text for the task whose request the cursor is on, or for a request about selected text; else null. */
  ghost(state: EditorState): Ghost | null {
    const host = this.host;
    return taskGhostAt({ get: id => this.board.get(id), trigger: () => host.settings().askTrigger, aiOn: () => host.aiOn(),
      preview: host.settings().showPreview && host.preview ? (st, items) => host.preview?.(st, items) : null }, state);
  }
}
