// AI tasks in the editor: ";;request" (quick) and ";;;request" (deep) become tasks that work in the background while
// you keep writing. Each one stays at its own request: a small mark at the end of that line says how far it is, and
// its answer only shows when the cursor comes back there. Nothing is ever put into the note by itself: Tab takes an
// answer (one undo gives the request back), Esc cancels, and changing or deleting the request cancels too.
// With no tasks, nothing here runs: no timer, no AI program, no work per keystroke beyond one empty-list check.
//
// This is where a request comes in (what was typed → what is asked). The other layers each do one job:
//   discussion  discuss/rounds.ts       the answers of a request (versions, pieces taken)
//               discuss/talks.ts        what each discussion remembers (its own rounds only)
//   context     context/request.ts      what goes along with it (the part of the note, the prompt)
//   queue       tasks/board.ts          when it runs (how many at once, cancelling)
//   AI          ai/                     how it is sent (task-runner.ts is the bridge)
// and task-places.ts keeps each task at its place in the open editors.
import type { EditorState, Text } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import type { AskImage } from "../ai/provider";
import { Suggestion, contextAt } from "../core";
import { T } from "../i18n";
import { aboutNote, aboutText } from "../context/identity";
import { aiOffFor } from "../context/privacy";
import { withBlock, withEarlier } from "../context/prompts";
import { buildChange, buildNew } from "../context/request";
import { whereOf } from "../context/where";
import { addAnswer, addQuestion, gaveBack, step, took } from "../discuss/rounds";
import { Talks } from "../discuss/talks";
import { selTarget, targetEffect } from "../editor/sel-guard";
import type { Ghost } from "../editor/state";
import { setEffect } from "../editor/state";
import { anchorTalk, talkAnchors } from "../editor/talk-anchors";
import { settleTalk } from "../editor/talk-block";
import { TaskMark, markTask, setMarkRules, taskMarks, tookPiece } from "../editor/task-marks";
import { TaskBoard } from "../tasks/board";
import { parallelFor } from "../settings/settings";
import { Task, answerOf, limitsFor } from "../tasks/types";
import { changeIn, placeOf, startsRequest } from "./ask";
import { SENDS } from "./send-line";
import { taskGhostAt } from "./task-ghost";
import { keptItems } from "./task-kept";
import { TaskPlaces } from "./task-places";
import { PictureHost, PicsChoice, PicturePlan, TaskPictures } from "./task-pictures";
import { DeskHost, TalkDesk } from "./task-talks";
import { RunnerHost, runTask } from "./task-runner";

/** What the tasks need from the app. */
export interface TaskHost extends RunnerHost, PictureHost, DeskHost {
  /** AI may be asked now: you turned it on and the mode allows it (auto = sent by itself after a pause). */
  mayAsk(auto: boolean): boolean;
  /** The same question without saying anything when the answer is no (for the gray hints). */
  aiOn(): boolean;
  styleNote(): string;
  /** Fills in what the note will look like once the answer is taken. */
  preview?(state: EditorState, items: Suggestion[]): void;
}

export class TaskService {
  readonly board: TaskBoard;
  /** What each discussion remembers. */
  readonly talks: Talks;
  private places: TaskPlaces;
  /** Where discussions are in the editors, and what is said about them. */
  readonly desk: TalkDesk;
  /** The pictures that go with deep requests, and those of the request being sent right now. */
  private pictures: TaskPictures;
  private fresh: PicturePlan | null = null;
  /** Pictures pasted into a discussion box, for the request being sent right now. */
  private pasted?: AskImage[];

  constructor(private host: TaskHost) {
    this.places = new TaskPlaces(() => this.board, state => host.noteOf(state));
    // A discussion still at work, or with a follow-up typed and not sent, is never let go
    this.talks = new Talks({ busy: talk => this.board.busy(talk) || !!this.drafts.get(talk)?.trim() });
    this.desk = new TalkDesk(() => this.board, this.talks, host);
    this.pictures = new TaskPictures(host);
    this.board = new TaskBoard({
      limits: () => limitsFor(parallelFor(host.settings())),
      run: (t, h) => this.pictures.run(t.id, t.round, this.promptOf(t), (prompt, images) => runTask(host, t, h, prompt, images)),
      settle: (t, answer, short, more) => {
        // AI asked back: its question waits for your reply (never an answer to take)
        if (more.asked) addQuestion(t, answer); else addAnswer(t, answer, short);
        this.talks.answered(t.talk, t.note, t.id, t.asking, answer, !!more.asked);
        if (more.seen) this.talks.saw(t.talk, more.seen);
      },
      // A task that ends without its answer going in: what it was told is not remembered
      changed: (t, removed) => {
        // A request just sent: its pictures are read from now, before it runs (the queue tells of it first)
        if (this.fresh) { this.pictures.start(t.id, t.note, this.fresh); this.fresh = null; }
        if (this.pasted) { this.pictures.attach(t.id, this.pasted); this.pasted = undefined; }
        if (removed) { this.talks.ended(t.talk, t.id); this.pictures.forget(t.id); }
        this.places.changed(t, removed); this.sendAhead(t, removed);
      },
    });
    // A change may be typed right after the request of a task that has an answer (";;换成标幺值")
    setMarkRules({ open: id => this.board.get(id)?.state === "ready", follows: text => startsRequest(text, host.settings().askTrigger) });
  }

  /** Answers whose place was lost: the command "Bring back the latest AI answer" offers them. */
  get kept() { return this.places.kept; }

  /**
   * What is sent for a task: its prompt (fixed when it was sent) and, when it goes on with a discussion, what came
   * back before in that discussion (read when it runs: the requests of one discussion run in order). The version a
   * change is asked for on is in the prompt already, so it is not sent twice.
   */
  private promptOf(t: Task): string {
    return withEarlier(t.prompt, this.talks.recall(t.talk, r => t.prompt.includes(`"""${r.answer}"""`)), this.talks.seenIn(t.talk));
  }

  // ---- sending ---------------------------------------------------------------------------------------------------

  /**
   * The request from `from` to the cursor becomes a task. deep = ";;;": the note around it goes along and AI thinks
   * it through. No request at all (";;" then Tab after text you wrote) = go on writing from there. A request typed
   * right after selected text changes that text. The note itself is not changed: only a mark is put on the request.
   */
  send(view: EditorView, from: number, request: string, deep = false, auto = false, pics?: PicsChoice): Task | null {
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
    const at = sel ? sel.from : from, math = contextAt(doc, at).mode !== "none", note = host.noteOf(state);
    if (aiOffFor(note, s.aiOffPaths)) return null; // AI is off here (settings › AI context): nothing leaves
    if (to <= from || (!request && (!!sel || deep || !this.goesOn(state, from, to, math))) || !host.mayAsk(auto)) return null;
    // Asked again at the same place: the older task there is replaced
    for (const m of marks) if (m.from < to && from < m.to) this.board.remove(m.id);
    const selected = sel ? doc.sliceString(sel.from, sel.to) : undefined;
    const built = buildNew(doc, { request, deep, math, at, to, selected, where: whereOf(doc.lineAt(at).text, math), rules: s.aiRules, style: host.styleNote(),
      about: aboutText(aboutNote(note, doc, at, s.aiContext)) });
    const talk = sel ? undefined : this.desk.talkAbove(state, from);
    // Pictures near a deep request go with it (not with one about selected text)
    this.fresh = deep && !sel ? this.pictures.plan(doc, from, to, pics) : null;
    const t = this.board.add({ mode: deep ? "deep" : "quick", note, source: doc.sliceString(from, to), request, prompt: built.prompt, math, auto, selected,
      ...(built.partly ? { partly: true } : {}), ...(talk === undefined ? {} : { talk }) });
    this.places.placed(t.id, from);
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
    const m = view.state.field(taskMarks, false)?.find(x => x.id === id);
    if (!m || m.base === undefined) return false;
    const c = changeIn(view.state.doc.sliceString(m.base, m.to), this.host.settings().askTrigger);
    if (!c || !c.request || !this.changeOn(view, id, c.request, c.deep)) return false;
    // What you typed is part of the request now
    view.dispatch({ effects: markTask.of({ id, from: m.from, to: m.to, sel: m.sel, took: m.took }) });
    return true;
  }

  /** The next round of a task with an answer: `request` asked about the version on screen. */
  private changeOn(view: EditorView, id: number, request: string, deep: boolean, pics?: AskImage[]): boolean {
    const state = view.state, doc = state.doc, m = state.field(taskMarks, false)?.find(x => x.id === id), t = this.board.get(id);
    if (!m || !t || t.state !== "ready") return false;
    const s = this.host.settings(), note = this.host.noteOf(state);
    if (aiOffFor(note, s.aiOffPaths) || !this.host.mayAsk(false)) return false;
    this.pictures.attach(id, pics);
    // AI asked you something: what you type is your reply, and the request it asked about goes again with it
    if (t.asked) return this.board.again(id, { mode: deep ? "deep" : t.mode, source: doc.sliceString(m.from, m.to), request,
      prompt: withBlock(t.prompt, `You asked the user before answering:\n"""${t.asked}"""\nTheir reply: ${request}\nNow answer the request with this in mind.`) });
    const prompt = buildChange(doc, { request, deep, math: t.math, answer: answerOf(t), at: m.sel ?? m.from, to: m.to, rules: s.aiRules, style: this.host.styleNote(),
      about: aboutText(aboutNote(note, doc, m.sel ?? m.from, s.aiContext)) });
    return this.board.again(id, { mode: deep ? "deep" : "quick", prompt, source: doc.sliceString(m.from, m.to), request });
  }

  /** What you typed in a discussion box and did not send yet (kept when you go back to the note). */
  readonly drafts = new Map<number, string>();
  /** Follow-ups typed in a discussion box while its request was still at work: sent as soon as its answer is there. */
  readonly ahead = new Map<number, { text: string; pics?: AskImage[] }>();

  /**
   * Enter in a discussion box. A request still on the board gets its next round (typed while it works: sent once
   * its answer is back). A discussion whose answer you took goes on with a new request on the line right below that
   * answer, the same as typing it there.
   */
  followUp(view: EditorView, talk: number, text: string, pics?: AskImage[]): boolean {
    text = text.trim() || (pics?.length ? T("看看图", "Look at the picture" + (pics.length > 1 ? "s" : "")) : "");
    if (!text) return false;
    const live = this.desk.liveOf(talk);
    if (live) {
      if (live.state === "ready") return this.changeOn(view, live.id, text, live.mode === "deep", pics);
      if (live.state === "failed") this.board.again(live.id);
      this.ahead.set(live.id, { text, pics });
      return true;
    }
    const a = view.state.field(talkAnchors, false)?.find(x => x.talk === talk);
    if (!a) return false;
    const line = view.state.doc.lineAt(a.to), request = this.host.settings().askTrigger + text.replace(/\s*\n\s*/g, " ");
    view.dispatch({ changes: { from: line.to, insert: "\n" + request }, selection: { anchor: line.to + 1 + request.length }, userEvent: "input" });
    this.pasted = pics?.length ? pics : undefined;
    const sent = !!this.send(view, line.to + 1, text);
    this.pasted = undefined;
    return sent;
  }

  /** A task whose follow-up was typed ahead got its answer: the follow-up goes now (from an editor that shows it). */
  private sendAhead(t: Task, removed: boolean) {
    const next = this.ahead.get(t.id);
    if (next === undefined || (!removed && t.state !== "ready")) return;
    this.ahead.delete(t.id);
    if (removed) return;
    queueMicrotask(() => {
      const view = [...this.places.views].find(v => v.state.field(taskMarks, false)?.some(m => m.id === t.id));
      if (view) this.changeOn(view, t.id, next.text, t.mode === "deep", next.pics);
    });
  }

  // ---- what you do with a task -----------------------------------------------------------------------------------

  /**
   * Its answer went into the note (Tab) at [from, to): the task is done, its discussion stays with the answer (a
   * request typed right below it goes on with it).
   */
  taken(id: number, view?: EditorView, from?: number, to?: number) {
    const t = this.board.get(id);
    if (!t) return;
    this.talks.taken(t.talk, id, answerOf(t));
    this.board.remove(id);
    if (view && from !== undefined && to !== undefined && to > from && this.talks.get(t.talk)) view.dispatch({ effects: [anchorTalk.of({ talk: t.talk, from, to }), settleTalk.of(t.talk)] });
  }
  /**
   * Esc on a task that is waiting, working or failed. A change being made to an answer only stops that change (the
   * answer it had is back); otherwise the task is gone.
   */
  cancel(id: number) { if (!this.board.back(id)) this.board.remove(id); }
  /** Alt+[ / Alt+]: show the version before (-1) or after (+1). */
  step(id: number, dir: number) { return this.edit(id, t => step(t, dir)); }
  /** The first piece of the answer went into the note: what is left is the answer now. */
  took(id: number, rest: string) { return this.edit(id, t => took(t, rest)); }
  /** A piece taken before came out of the note again (undone): it is the start of the answer again. */
  gaveBack(id: number, piece: string) { this.edit(id, t => gaveBack(t, piece)); }
  /** Redo put a piece back into the note at [from, to): it counts as taken again (else it would be there twice). */
  retook(view: EditorView, id: number, from: number, to: number) {
    const t = this.board.get(id), text = view.state.doc.sliceString(from, to), m = view.state.field(taskMarks, false)?.find(x => x.id === id);
    if (!t || !m || m.from !== to || t.state !== "ready" || !text || answerOf(t).length <= text.length || !answerOf(t).startsWith(text)) return;
    this.took(id, answerOf(t).slice(text.length));
    view.dispatch({ effects: tookPiece.of({ id, from, to, text }) });
  }
  /** A change to a task's answers (the discussion layer), then the editors that show it are told. */
  private edit(id: number, change: (t: Task) => boolean): boolean {
    const t = this.board.get(id);
    if (!t || !change(t)) return false;
    this.board.touch(id);
    return true;
  }
  /** Tab on a failed task: ask again, this one only. */
  again(id: number) { this.board.again(id); }
  /** A note was renamed or deleted. */
  renamed(from: string, to: string) { this.board.moved(from, to); this.talks.moved(from, to); }
  deleted(note: string) { for (const t of this.board.inNote(note)) this.board.remove(t.id); this.talks.deleted(note); }
  /** Plugin off: every request is stopped, every task and discussion forgotten. */
  stop() { this.board.stop(); this.places.clear(); this.talks.clear(); this.pictures.clear(); }
  /** The command "Bring back the latest AI answer": the kept answers at the cursor, Tab puts one in. */
  bringBack(view: EditorView) {
    const items = keptItems(this.kept.all(), view.state.selection.main.head);
    this.host.preview?.(view.state, items);
    view.dispatch({ effects: setEffect.of({ items, index: 0 }) });
  }

  // ---- editors (task-places.ts) ----------------------------------------------------------------------------------

  attach(view: EditorView) { this.places.attach(view); }
  detach(view: EditorView) { this.places.detach(view); }
  seen(marks: readonly TaskMark[], doc?: Text) { this.places.seen(marks, doc); }
  lost(ids: number[], view: EditorView) { this.places.lost(ids, view); }
  restore(view: EditorView) { this.places.restore(view); if (this.places.views.has(view)) this.desk.findAnswers(view); }

  // ---- what shows at the cursor ----------------------------------------------------------------------------------

  /** Gray text that would send a request: one more line says what goes along (or that AI is off here). */
  sendLine(state: EditorState, items: Suggestion[]): Suggestion[] { return this.desk.sendLine(state, items); }

  /** The gray text for the task whose request the cursor is on, or for a request about selected text; else null. */
  ghost(state: EditorState): Ghost | null {
    const g = this.taskGhost(state);
    if (!g || !SENDS.includes(g.items[g.index]?.id ?? "")) return g;
    return { ...g, items: this.desk.sendLine(state, g.items) };
  }

  private taskGhost(state: EditorState): Ghost | null {
    const host = this.host;
    return taskGhostAt({ get: id => this.board.get(id), trigger: () => host.settings().askTrigger, aiOn: () => host.aiOn(),
      preview: host.settings().showPreview && host.preview ? (st, items) => host.preview?.(st, items) : null }, state);
  }
}
