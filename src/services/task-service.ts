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
import { aboutAll, aboutFor, aboutText, bodyStart } from "../context/identity";
import { aiOffFor } from "../context/privacy";
import { withAbout, withEarlier } from "../context/prompts";
import { buildFollow, buildNew, readPartly } from "../context/request";
import { whereOf } from "../context/where";
import { addAnswer, addQuestion, step } from "../discuss/rounds";
import { Talks } from "../discuss/talks";
import { selTarget, targetEffect } from "../editor/sel-guard";
import type { Ghost } from "../editor/state";
import { setEffect } from "../editor/state";
import { anchorTalk, talkAnchors } from "../editor/talk-anchors";
import { foldTalk, openTalk } from "../editor/talk-ui";
import { TaskMark, markTask, setMarkRules, taskMarks } from "../editor/task-marks";
import { TaskBoard } from "../tasks/board";
import { parallelFor } from "../settings/settings";
import { Task, TaskSpec, answerOf, limitsFor, settled } from "../tasks/types";
import { changeIn, placeOf, startsRequest } from "./ask";
import { SENDS } from "./send-line";
import { FollowUps, Followed } from "./task-follow";
import { foldHint, taskGhostAt } from "./task-ghost";
import { keptItems } from "./task-kept";
import { TaskPlaces } from "./task-places";
import { PictureHost, PicsChoice, PicturePlan, TaskPictures } from "./task-pictures";
import { DeskHost, TalkDesk } from "./task-talks";
import { RunnerHost, runTask } from "./task-runner";
import { HistoryIo, TaskHistory } from "./task-history";
import { TakeStash } from "./take-stash";
import { revive } from "./task-revive";
import { watchPicking } from "../editor/talk-pick";
import type { Attached } from "../context/attached";

/** What the tasks need from the app. */
export interface TaskHost extends RunnerHost, PictureHost, DeskHost {
  /** The same question without saying anything when the answer is no (for the gray hints). */
  aiOn(): boolean;
  /** Where deep discussions are kept on this device (none = kept in memory only). */
  historyIo?: HistoryIo;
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
  /** Going on with a discussion from its box (task-follow.ts). */
  readonly follow: FollowUps;
  /** Deep discussions kept on this device (task-history.ts). */
  readonly history: TaskHistory;
  /** Answers taken a moment ago, for Ctrl+Z (take-stash.ts). */
  readonly stash: TakeStash;

  constructor(private host: TaskHost) {
    this.places = new TaskPlaces(() => this.board, state => host.noteOf(state));
    // A discussion still at work, with a follow-up typed and not sent, or with an answer not looked at, is never let go
    this.talks = new Talks({ busy: talk => this.board.busy(talk) || this.follow.holds(talk) || !!this.talks.get(talk)?.unread, changed: talk => this.history.changed(talk) });
    this.history = new TaskHistory({ settings: () => host.settings(), talks: this.talks, board: () => this.board, io: host.historyIo });
    watchPicking(talk => this.history.changed(talk));
    this.desk = new TalkDesk(() => this.board, this.talks, host, () => this.follow);
    this.pictures = new TaskPictures(host);
    this.follow = new FollowUps({ settings: () => host.settings(), noteOf: st => host.noteOf(st), mayAsk: auto => host.mayAsk(auto), styleNote: () => host.styleNote(),
      board: () => this.board, talks: this.talks, liveOf: talk => this.desk.liveOf(talk), views: () => this.places.views,
      add: (spec, pics) => this.add(spec, pics), attach: (id, pics) => this.pictures.attach(id, pics), redraw: talk => this.places.redraw(talk) });
    this.board = new TaskBoard({
      limits: () => limitsFor(parallelFor(host.settings())),
      run: (t, h) => this.pictures.run(t.id, t.round, this.promptOf(t), (prompt, images) => runTask(host, t, h, prompt, images)),
      settle: (t, answer, short, more) => {
        // AI asked back: its question waits for your reply (never an answer to take)
        if (more.asked) addQuestion(t, answer); else addAnswer(t, answer, short);
        this.talks.answered(t.talk, t.note, t.id, t.asking, answer, { asked: !!more.asked, deep: t.mode === "deep", quote: t.quote });
        if (more.seen) this.talks.saw(t.talk, more.seen);
        this.follow.answered(t);
        // Asked in the box of an answer you took: the discussion keeps the round (said on its line until you look)
        if (t.loose) { this.talks.unread(t.talk, true); queueMicrotask(() => this.board.remove(t.id)); }
      },
      // A task that ends without its answer going in: what it was told is not remembered
      changed: (t, removed) => {
        // A request just sent: its pictures are read from now, before it runs (the queue tells of it first)
        if (this.fresh) { this.pictures.start(t.id, t.note, this.fresh); this.fresh = null; }
        if (this.pasted) { this.pictures.attach(t.id, this.pasted); this.pasted = undefined; }
        if (removed) { if (!(t.loose && settled(t))) this.talks.ended(t.talk, t.id); this.pictures.forget(t.id); this.stash.remember(t); }
        this.places.changed(t, removed); this.follow.changed(t, removed);
      },
    });
    this.stash = new TakeStash(this.board, this.talks, answerOf);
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
    // What is said about the note is chosen now, by the settings as they are when it is really sent
    const prompt = withAbout(t.prompt, t.about ? aboutText(aboutFor(t.about, this.host.settings().aiContext)) : "");
    return withEarlier(prompt, this.talks.recall(t.talk, r => t.prompt.includes(`"""${r.answer}"""`)), this.talks.seenIn(t.talk));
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
    if (aiOffFor(note, s.aiOffPaths) || at < bodyStart(doc)) return null; // AI is off here, or this is inside the properties: nothing leaves
    if (to <= from || (!request && (!!sel || deep || !this.goesOn(state, from, to, math))) || !host.mayAsk(auto)) return null;
    // Asked again at the same place: the older task there is replaced
    for (const m of marks) if (m.from < to && from < m.to) this.board.remove(m.id);
    const selected = sel ? doc.sliceString(sel.from, sel.to) : undefined;
    const talk = sel ? undefined : this.desk.talkAbove(state, from), rules = s.aiRules, style = host.styleNote();
    // A request written right below a discussion goes on with it: the same prompt as one typed in its box
    const built = talk !== undefined && request ? { prompt: buildFollow(doc, { request, deep, math, at, to, rules, style }), partly: readPartly(doc, deep, at, to) }
      : buildNew(doc, { request, deep, math, at, to, selected, where: whereOf(doc.lineAt(at).text, math), rules, style });
    // Pictures near a deep request go with it (not with one about selected text)
    this.fresh = deep && !sel ? this.pictures.plan(doc, from, to, pics) : null;
    const t = this.add({ mode: deep ? "deep" : "quick", note, source: doc.sliceString(from, to), request, prompt: built.prompt, math, auto, selected, about: aboutAll(note, doc, at),
      ...(built.partly ? { partly: true } : {}), ...(talk === undefined ? {} : { talk }) });
    this.places.placed(t.id, from);
    // A deep request opens its discussion box as it is sent (it folds when you go on writing somewhere else)
    view.dispatch({ effects: [markTask.of({ id: t.id, from, to, ...(sel ? { sel: sel.from } : {}) }), ...(sel ? [targetEffect.of(null)] : []), ...(deep ? [openTalk.of(t.talk)] : [])] });
    return t;
  }

  /** A new task on the board; pictures pasted for it go with its first answer. */
  private add(spec: TaskSpec, pics?: AskImage[]): Task {
    this.pasted = pics?.length ? pics : undefined;
    try { return this.board.add(spec); } finally { this.pasted = undefined; }
  }

  /** ";;" alone goes on writing only right after text you wrote (not on an empty spot, not inside a formula). */
  private goesOn(state: EditorState, from: number, to: number, math: boolean): boolean {
    const line = state.doc.lineAt(from);
    return placeOf(state.doc.sliceString(Math.max(0, line.from - 400), to), state.doc.sliceString(line.from, to), from - line.from, math) === "prose";
  }

  /**
   * Tab on what you typed right after a finished answer (";;换成标幺值", ";;;为什么"): the next round of its
   * discussion. The answers the task already has stay, whatever comes back.
   */
  revise(view: EditorView, id: number): boolean {
    const m = view.state.field(taskMarks, false)?.find(x => x.id === id);
    if (!m || m.base === undefined) return false;
    const c = changeIn(view.state.doc.sliceString(m.base, m.to), this.host.settings().askTrigger);
    if (!c || !c.request || !this.follow.changeOn(view, id, c.request, c.deep)) return false;
    // What you typed is part of the request now
    view.dispatch({ effects: markTask.of({ id, from: m.from, to: m.to, sel: m.sel }) });
    return true;
  }

  /** Enter in a discussion box: its next round (task-follow.ts). Nothing is written into the note. */
  followUp(view: EditorView, talk: number, text: string, pics?: AskImage[], quote?: string, files?: Attached[]): Followed { return this.follow.followUp(view, talk, text, pics, quote, files); }

  /** "Put into note" in a discussion, and choosing one of its rounds (task-talks.ts). */
  put(view: EditorView, talk: number, index?: number, text?: string): boolean { return this.desk.put(view, talk, index, text); }
  pick(talk: number, to: number | "prev" | "next"): boolean { return this.desk.pick(talk, to, t => this.places.redraw(t)); }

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
    if (view && from !== undefined && to !== undefined && to > from && this.talks.get(t.talk)) view.dispatch({ effects: [anchorTalk.of({ talk: t.talk, from, to }), foldTalk.of(t.talk)] });
  }
  /**
   * Esc on a task that is waiting, working or failed. A change being made to an answer only stops that change (the
   * answer it had is back); otherwise the task is gone.
   */
  cancel(id: number) { if (!this.board.back(id)) this.board.remove(id); }
  /** Alt+[ / Alt+] on the answer at a request: the round before (-1) or after (+1) is the chosen one. */
  step(id: number, dir: number) {
    const t = this.board.get(id);
    if (!t || !this.edit(id, x => step(x, dir))) return false;
    const rounds = this.talks.get(t.talk)?.rounds ?? [];
    for (let i = rounds.length - 1; i >= 0; i--) if (rounds[i].task === id && !rounds[i].asked && rounds[i].answer === answerOf(t)) { this.talks.pick(t.talk, i); break; }
    return true;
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
  renamed(from: string, to: string) { this.board.moved(from, to); this.talks.moved(from, to); this.history.renamed(from, to); }
  deleted(note: string) { for (const t of this.board.inNote(note)) this.board.remove(t.id); this.talks.deleted(note); this.history.deleted(note); }
  /** Plugin off: every request is stopped, every task and discussion forgotten (what is kept on this device is written first). */
  stop() { watchPicking(null); void this.history.close(); this.board.stop(); this.places.clear(); this.talks.clear(); this.pictures.clear(); this.follow.clear(); }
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
  restore(view: EditorView) {
    this.places.restore(view);
    if (!this.places.views.has(view)) return;
    // Deep discussions kept on this device for this note come back (task-revive.ts); then answers you took are found
    revive(view, { history: this.history, board: () => this.board, talks: this.talks, noteOf: v => this.host.noteOf(v.state), placed: (id, from) => this.places.placed(id, from) });
    this.desk.findAnswers(view);
  }
  /** Where a kept discussion stands in this editor: its request line, or the answer you took (null = not here). */
  keptAt(view: EditorView, key: string): { talk: number; to: number } | null {
    const talk = this.history.talkOf(key);
    if (talk === undefined) return null;
    const m = view.state.field(taskMarks, false)?.find(x => this.board.get(x.id)?.talk === talk);
    const a = m ? undefined : view.state.field(talkAnchors, false)?.find(x => x.talk === talk);
    return m ? { talk, to: m.to } : a ? { talk, to: a.to } : null;
  }
  /** Read the kept discussions (start-up), then bring back those of the notes already open. */
  async loadHistory() { await this.history.load(); for (const v of [...this.places.views]) this.restore(v); }

  // ---- what shows at the cursor ----------------------------------------------------------------------------------

  /** Gray text that would send a request: one more line says what goes along (or that AI is off here). */
  sendLine(state: EditorState, items: Suggestion[]): Suggestion[] { return this.desk.sendLine(state, items); }

  /** The gray text for the task whose request the cursor is on, or for a request about selected text; else null. */
  ghost(state: EditorState): Ghost | null {
    const g = this.taskGhost(state);
    // It has a discussion: never the old gray answer there. Open: the box says it all (Tab and Esc act on the box,
    // editor/task-keys.ts). Folded: one short line, and Tab opens the box first, so nothing goes in unseen
    const box = g ? this.desk.boxOf(state, g.items[g.index]) : undefined;
    if (g && box) return { ...g, items: g.items.map(x => ({ ...x, id: box === "open" ? "task-box" : "task-fold", insert: "", hint: box === "open" ? "" : foldHint(x.id, x.task !== undefined && !!this.board.get(x.task)?.partly), preview: undefined, learnAs: undefined, taskUi: undefined })) };
    if (!g || !SENDS.includes(g.items[g.index]?.id ?? "")) return g;
    return { ...g, items: this.desk.sendLine(state, g.items) };
  }

  private taskGhost(state: EditorState): Ghost | null {
    const host = this.host;
    return taskGhostAt({ get: id => this.board.get(id), trigger: () => host.settings().askTrigger, aiOn: () => host.aiOn(),
      preview: host.settings().showPreview && host.preview ? (st, items) => host.preview?.(st, items) : null }, state);
  }
}
