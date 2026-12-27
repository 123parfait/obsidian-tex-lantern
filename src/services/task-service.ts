// AI tasks in the editor: ";;request" (quick) and ";;;request" (deep) become tasks that work in the background while
// you keep writing. Each one stays at its own request: a small mark at the end of that line says how far it is, and
// its answer only shows when the cursor comes back there. Nothing is ever put into the note by itself: Tab takes an
// answer (one undo gives the request back), Esc cancels, and changing or deleting the request cancels too.
// With no tasks, nothing here runs: no timer, no AI program, no work per keystroke beyond one empty-list check.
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
import type { Suggestion } from "../core";
import { aiOffFor } from "../context/privacy";
import { addAnswer, addQuestion, step } from "../discuss/rounds";
import { Talks } from "../discuss/talks";
import { targetEffect } from "../editor/sel-guard";
import { type Ghost, setEffect } from "../editor/state";
import { anchorTalk } from "../editor/talk-anchors";
import { foldTalk, openTalk } from "../editor/talk-ui";
import { TaskMark, markTask, setMarkRules, taskMarks } from "../editor/task-marks";
import { TaskBoard } from "../tasks/board";
import { parallelFor } from "../settings/settings";
import { Task, TaskSpec, answerOf, limitsFor, settled } from "../tasks/types";
import { changeIn, startsRequest } from "./ask";
import { SENDS } from "../editor/send-line";
import type { Followed } from "./follow-types";
import { FollowUps } from "./task-follow";
import { type TaskGhostDeps, answerAway, boxedGhost, taskGhostAt } from "./task-ghost";
import { keptItems } from "./task-kept";
import { TaskPlaces } from "./task-places";
import { PicsChoice, PicturePlan, TaskPictures } from "./task-pictures";
import { TalkDesk } from "./task-talks";
import { runChecked } from "./task-check";
import { TaskHistory } from "./task-history";
import type { TaskHost } from "./task-host";
import { typedRequest } from "./task-typed";
import { giveWay } from "./task-hosts";
import { TakeStash } from "./take-stash"; import { SourceFinder, isOld } from "./source-find";
import { gateOf, mayPut } from "./gate-ways"; import { NumberGate } from "./number-gate"; import { quotedIn } from "./task-prompt";
import { BoxHow, BoxRefusal, boxSpec } from "./task-box";
import { revive } from "./task-revive";
import { watchPicking } from "../editor/talk-pick";
import type { Attached } from "../context/attached"; import { TaskNeeds } from "./task-need";

export class TaskService {
  readonly board: TaskBoard;
  readonly talks: Talks; // what each discussion remembers
  places: TaskPlaces;
  readonly desk: TalkDesk; // where discussions are in the editors, and what is said about them
  private pictures: TaskPictures; private fresh: PicturePlan | null = null; private pasted?: AskImage[]; // pictures pasted into a discussion box, for the request being sent right now
  readonly follow: FollowUps; // going on with a discussion from its box (task-follow.ts)
  readonly history: TaskHistory; // deep discussions kept on this device (task-history.ts)
  readonly sources: SourceFinder; // the sentences answers rest on, as they stand now (source-find.ts)
  readonly gate = gateOf(this); // the look at those sentences right before an answer goes in (fresh-gate.ts)
  readonly numbers = new NumberGate(() => { const h = this.host; return h.askNumbers && (a => h.askNumbers?.(a)); }); // numbers a rewrite changes in your own text (number-gate.ts)
  readonly stash: TakeStash; // answers taken a moment ago, for Ctrl+Z (take-stash.ts)
  readonly needs = new TaskNeeds({ board: () => this.board, mayAsk: () => this.host.mayAsk(false), aiOff: p => aiOffFor(p, this.host.settings().aiOffPaths), redraw: talk => this.places.redraw(talk) }); // what AI said it lacks from other notes (task-need.ts)

  constructor(readonly host: TaskHost) {
    this.sources = new SourceFinder(host, path => this.history.store.adoptsIn(path));
    this.places = new TaskPlaces(() => this.board, state => host.noteOf(state), talk => this.history.lose(talk), t => ({ answer: this.talks.forNote(t.talk, t.id, answerOf(t)), rests: this.talks.roundOf(t.talk, t.id, answerOf(t)) }));
    // A discussion still at work, with a follow-up typed and not sent, or with an answer not looked at, is never let go
    this.talks = new Talks({ busy: talk => this.board.busy(talk) || this.follow.holds(talk) || this.follow.floats.has(talk) || !!this.talks.get(talk)?.unread, changed: talk => this.history.changed(talk), stay: talk => this.follow.floats.has(talk) });
    this.history = new TaskHistory({ settings: () => host.settings(), talks: this.talks, board: () => this.board, io: host.historyIo, placeOf: talk => this.places.placeOf(talk, this.talks.get(talk)?.note), refind: () => { for (const v of [...this.places.views]) this.restore(v); },
      stands: talk => !!this.places.viewOf(talk), landed: talk => { this.follow.floats.delete(talk); } });
    watchPicking(talk => this.history.changed(talk)); this.history.floating = talk => this.follow.floats.has(talk);
    this.desk = new TalkDesk(() => this.board, this.talks, host, () => this.follow, mayPut(this), this.numbers);
    this.pictures = new TaskPictures(host);
    this.follow = new FollowUps({ settings: () => host.settings(), noteOf: st => host.noteOf(st), mayAsk: auto => host.mayAsk(auto), styleNote: () => host.styleNote(),
      board: () => this.board, talks: this.talks, liveOf: talk => this.desk.liveOf(talk), views: () => this.places.views,
      add: (spec, pics) => this.add(spec, pics), attach: (id, pics) => this.pictures.attach(id, pics), redraw: talk => this.places.redraw(talk), changedIn: talk => new Set(quotedIn(this.talks, talk).filter(s => isOld(this.sources.now(s)))) });
    this.board = new TaskBoard({
      limits: () => limitsFor(parallelFor(host.settings())),
      // Asked, then compared with what was sent before it counts as an answer (task-check.ts)
      run: (t, h) => runChecked({ host, talks: this.talks, sources: this.sources, wrote: path => this.history.store.adoptsIn(path), withPictures: (id, round, prompt, go) => this.pictures.run(id, round, prompt, go) }, t, h),
      settle: (t, answer, short, more) => {
        // AI asked back: its question waits for your reply (never an answer to take)
        if (more.asked) addQuestion(t, answer); else addAnswer(t, answer, short);
        this.talks.answered(t.talk, t.note, t.id, t.asking, answer, { asked: !!more.asked, deep: t.mode === "deep", quote: t.quote, read: t.read?.filter(r => t.sent?.some(x => x.path === r.path && (x.heading ?? "") === r.heading)), scope: t.scope, sources: more.sources, marks: more.marks, loose: more.loose, think: more.think, partly: t.partly });
        if (more.seen) this.talks.saw(t.talk, more.seen); const need = more.need ? this.needs.needed(t, more.need) : Promise.resolve();
        this.follow.answered(t);
        // Asked in the box of an answer you took: the discussion keeps the round (said on its line until you look); one AI said lacks something stays while 给 / 不给 waits
        if (t.loose) { this.talks.unread(t.talk, true); void need.then(() => queueMicrotask(() => { if (settled(t) && !this.needs.waits(t.id)) this.board.remove(t.id); })); }
      },
      ended: (t, how) => { if (how === "done") host.ready?.(t.talk); },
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
    const typed = typedRequest(host, state, { from, request, deep, auto }, (at, sel) => {
      giveWay(this, marks.filter(m => m.from < to && at < m.to));
      return sel ? undefined : this.desk.talkAbove(state, at);
    });
    if (!typed) return null;
    const { sel, spec } = typed;
    from = typed.from; deep = spec.mode === "deep";
    // Pictures near a deep request go with it (not with one about selected text)
    this.fresh = deep && !sel ? this.pictures.plan(doc, from, to, pics) : null;
    const t = this.add(spec);
    this.places.placed(t.id, from);
    // A deep request opens its discussion box as it is sent (it folds when you go on writing somewhere else)
    view.dispatch({ effects: [markTask.of({ id: t.id, from, to, ...(sel ? { sel: sel.from } : {}) }), ...(sel ? [targetEffect.of(null)] : []), ...(deep ? [openTalk.of(t.talk)] : [])] });
    return t;
  }

  /**
   * A request from the request box (0.5.3): written only in the box, never in the note. Its answer goes to `pos`; the
   * note is not changed, only a point is put there. Returns the task, or why it was not sent (an AI_OFF-style code).
   */
  // Nothing opens here: its 灯痕 says it is thinking. Only the box you ask in lets a question's box stay open (box-send.ts)
  sendAt(view: EditorView, pos: number, request: string, deep: boolean, pics?: PicsChoice, sel?: { from: number; to: number }, how?: BoxHow): Task | BoxRefusal {
    const marks = view.state.field(taskMarks, false);
    const spec = marks ? boxSpec(this.host, view.state, pos, request, deep, sel, how) : "PLACE";
    if (typeof spec === "string") return spec;
    giveWay(this, (marks ?? []).filter(m => m.point && m.from === pos));
    this.fresh = deep && !sel ? this.pictures.plan(view.state.doc, pos, pos, pics) : null;
    const t = this.add(spec);
    this.places.placed(t.id, pos);
    view.dispatch({ effects: markTask.of({ id: t.id, from: pos, to: pos, point: true, ...(sel ? { sel: sel.from } : {}) }) });
    return t;
  }

  /** A new task on the board; pictures pasted for it go with its first answer. */
  private add(spec: TaskSpec, pics?: AskImage[]): Task {
    this.pasted = pics?.length ? pics : undefined;
    try { return this.board.add(spec); } finally { this.pasted = undefined; }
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
  renamed(from: string, to: string) { this.board.moved(from, to); this.talks.moved(from, to); this.history.renamed(from, to); this.sources.moved(from, to); }
  deleted(note: string) { this.history.deleted(note); for (const t of this.board.inNote(note)) this.board.remove(t.id); this.talks.deleted(note); }
  /** Plugin off: every request is stopped, every task and discussion forgotten (what is kept on this device is written first). */
  stop() { watchPicking(null); void this.history.close(); this.board.stop(); this.places.clear(); this.talks.clear(); this.pictures.clear(); this.follow.clear(); }
  /** The command "Bring back the latest AI answer": the kept answers at the cursor, Tab puts one in. */
  bringBack(view: EditorView) {
    const items = keptItems(this.kept.all(), view.state.selection.main.head);
    this.host.preview?.(view.state, items);
    view.dispatch({ effects: setEffect.of({ items, index: 0 }) });
  }
  // editors (task-places.ts)
  attach(view: EditorView) { this.places.attach(view); } detach(view: EditorView) { this.places.detach(view); }
  seen(marks: readonly TaskMark[], doc?: Text) { this.places.seen(marks, doc); if (doc) { this.history.moved(); queueMicrotask(() => this.history.back()); } }
  lost(ids: number[], view: EditorView) { this.places.lost(ids, view); }
  restore(view: EditorView) {
    this.places.restore(view);
    if (!this.places.views.has(view)) return;
    this.history.back();
    // Those kept on this device for this note come back (task-revive.ts); then answers you took are found
    revive(view, { history: this.history, board: () => this.board, talks: this.talks, noteOf: v => this.host.noteOf(v.state), placed: (id, from) => this.places.placed(id, from), noteExists: p => this.host.noteExists?.(p) ?? true, floats: this.follow.floats, carry: (a, b) => this.follow.carry(a, b) });
    this.desk.findAnswers(view, talk => this.history.waitsOff(talk) || this.history.tookOff(talk));
  }
  /** Where a kept discussion stands in this editor: its request line, or the answer you took (null = not here). */
  keptAt(view: EditorView, key: string): { talk: number; to: number } | null { const talk = this.history.talkOf(key); return talk === undefined ? null : this.desk.standsAt(view.state, talk); }
  /** Read the kept discussions (start-up), then bring back those of the notes already open. */
  async loadHistory() { await this.history.load(); for (const v of [...this.places.views]) this.restore(v); }

  // ---- what shows at the cursor ----------------------------------------------------------------------------------
  /** Gray text that would send a request: one more line says what goes along (or that AI is off here). */
  sendLine(state: EditorState, items: Suggestion[]): Suggestion[] { return this.desk.sendLine(state, items); }

  /** The gray text for the task whose request the cursor is on, or for a request about selected text; else null. */
  ghost(state: EditorState): Ghost | null {
    const g = taskGhostAt(this.ghostDeps(), state);
    const box = g ? this.desk.boxOf(state, g.items[g.index]) : undefined;
    if (g && box) return boxedGhost(g, box, id => !!this.board.get(id)?.partly);
    if (!g || !SENDS.includes(g.items[g.index]?.id ?? "")) return g;
    return { ...g, items: this.desk.sendLine(state, g.items) };
  }

  answerAt(state: EditorState, id: number) { const s = answerAway(this.ghostDeps(), state, id); return s && this.desk.boxOf(state, s) ? null : s; }
  private ghostDeps(): TaskGhostDeps {
    const host = this.host;
    return { get: id => this.board.get(id), roundOf: t => this.talks.roundOf(t.talk, t.id, answerOf(t)), from: this.sources, offer: talk => this.needs.offer(talk), trigger: () => host.settings().askTrigger, aiOn: () => host.aiOn(),
      preview: host.settings().showPreview && host.preview ? (st, items) => host.preview?.(st, items) : null };
  }
}
