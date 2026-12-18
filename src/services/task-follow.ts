// Going on with a discussion: what you type in its box (or ";;…" right after its request) becomes its next round.
// There is one way for it, whether the answer before went into the note or not: the rounds so far go along and AI
// tells a question from a change (context/prompts.ts followPrompt). Nothing is ever written into the note here.
// This is also the "input" side of a discussion: the line you are typing (draft, pictures, the part you quoted), the
// one follow-up that waits for the round at work, and the ones that were not sent or got no answer. Those stay in
// the discussion as messages of their own (try again, edit, or drop): the line you are typing is never overwritten.
import type { EditorState } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import type { AskImage } from "../ai/provider";
import { aboutAll, bodyStart } from "../context/identity";
import { aiOffFor } from "../context/privacy";
import { withBlock } from "../context/prompts";
import { buildFollow } from "../context/request";
import type { Talks } from "../discuss/talks";
import { talkAnchors } from "../editor/talk-anchors";
import { taskMarks } from "../editor/task-marks";
import { T } from "../i18n";
import type { CoachSettings } from "../settings/settings";
import type { TaskBoard } from "../tasks/board";
import { Task, TaskSpec, answerOf } from "../tasks/types";
import type { Attached } from "../context/attached";

/**
 * What became of a follow-up: sent now, waiting for the round at work, refused because one waits already (full) or
 * because AI is off here (off), or not sent for another reason (nothing to ask, its discussion is gone).
 */
export type Followed = "sent" | "queued" | "full" | "off" | "fileOff" | "no";

/** What you say in a discussion: the words, pictures put with them, the part of the discussion pointed at. */
export interface Said { text: string; pics?: AskImage[]; quote?: string; files?: Attached[] }
/** A follow-up that was not sent or got no answer. why = a failure code, "stopped" (you stopped it) or "waited" (what it waited for never came). */
export interface Held extends Said { id: number; why: string }

/** A quoted part is cut to about this many characters. */
export const QUOTE_MAX = 1000;
/** At most this many parts are quoted in one question (user, 12-18). */
export const QUOTES_MAX = 5;
/** Several quoted parts go to AI numbered, in the order they were added; one goes as it is. */
export const joinQuotes = (qs: readonly string[]): string => (qs.length > 1 ? qs.map((q, i) => `[${i + 1}] ${q}`).join("\n\n") : qs[0] ?? "");
export const clipQuote = (q: string) => { const t = q.trim(); return t.length > QUOTE_MAX ? t.slice(0, QUOTE_MAX) + " […]" : t; };

export interface FollowDeps {
  settings(): CoachSettings;
  noteOf(state: EditorState): string;
  mayAsk(auto: boolean): boolean;
  styleNote(): string;
  board(): TaskBoard;
  talks: Talks;
  /** The newest request of a discussion still on the board. */
  liveOf(talk: number): Task | undefined;
  /** The editors open now. */
  views(): Iterable<EditorView>;
  /** A new task, with the pictures pasted for it. */
  add(spec: TaskSpec, pics?: AskImage[]): Task;
  /** Pictures pasted for the next round of a task already on the board. */
  attach(id: number, pics?: AskImage[]): void;
  /** Something a discussion box shows changed without its task changing. */
  redraw(talk: number): void;
}

export class FollowUps {
  /** The line you are typing in a discussion box: its words, its pictures, the part you quoted (kept when you leave the box). */
  readonly drafts = new Map<number, string>();
  readonly pics = new Map<number, AskImage[]>();
  readonly quotes = new Map<number, string[]>();
  /** The notes and text files put on the next question (at most ATTACH_MAX). */
  readonly files = new Map<number, Attached[]>();
  /** The follow-up of a discussion that waits for the round at work (one per discussion; on = the task it waits for). */
  private ahead = new Map<number, Said & { on: number; got?: boolean }>();
  /** Follow-ups that were not sent or got no answer, oldest first. */
  private held = new Map<number, Held[]>();
  /** What the round at work was asked with (task → what you said), to keep it when that round fails or is stopped. */
  private sent = new Map<number, Said>();
  private nextId = 1;

  constructor(private d: FollowDeps) {}

  queued(talk: number): string | undefined { return this.ahead.get(talk)?.text; }
  /** × on the waiting follow-up: you do not want it asked. */
  unqueue(talk: number) { if (this.ahead.delete(talk)) this.d.redraw(talk); }
  heldIn(talk: number): readonly Held[] { return this.held.get(talk) ?? []; }
  /** Something of this discussion is not finished: typed and not sent, waiting, or not sent. */
  holds(talk: number): boolean { return !!this.drafts.get(talk)?.trim() || this.ahead.has(talk) || !!this.held.get(talk)?.length; }
  clear() { this.drafts.clear(); this.pics.clear(); this.quotes.clear(); this.files.clear(); this.ahead.clear(); this.held.clear(); this.sent.clear(); }

  /**
   * Enter in a discussion box. While a round is at work the follow-up waits for its answer (only one may wait: a
   * second one is refused and stays in your line). Otherwise it is the next round at once.
   */
  followUp(view: EditorView, talk: number, text: string, pics?: AskImage[], quote?: string, files?: Attached[]): Followed {
    text = text.trim() || (pics?.length ? T("看看图", "Look at the picture" + (pics.length > 1 ? "s" : "")) : files?.length ? T("看看这些文件", "Look at the files") : "");
    if (!text) return "no";
    const off = this.d.settings().aiOffPaths;
    if (aiOffFor(this.d.noteOf(view.state), off) || !this.d.mayAsk(false)) return "off";
    // A note put on the question is checked again now: its folder may have been closed to AI since
    if (files?.some(f => f.path !== undefined && (!f.path || aiOffFor(f.path, off)))) return "fileOff";
    const said: Said = { text, ...(pics?.length ? { pics } : {}), ...(quote?.trim() ? { quote: clipQuote(quote) } : {}), ...(files?.length ? { files } : {}) };
    const live = this.d.liveOf(talk);
    if (live && (live.state !== "ready" || live.error)) {
      if (this.ahead.has(talk)) return "full";
      // The first request failed: it is tried again first (what is asked now builds on it)
      if (live.state !== "queued" && live.state !== "running" && !this.d.board().again(live.id)) return "no";
      this.ahead.set(talk, { ...said, on: live.id });
      this.d.redraw(talk);
      return "queued";
    }
    return this.ask(view, talk, said) ? "sent" : "no";
  }

  /** The next round of a discussion, now: on its request still in the note, or in the box of the answer you took. */
  private ask(view: EditorView, talk: number, said: Said): boolean {
    const live = this.d.liveOf(talk);
    if (live) { if (!this.changeOn(view, live.id, said.text, live.mode === "deep", said.pics, said.quote, said.files)) return false; this.sent.set(live.id, said); return true; }
    const t = this.loose(view, talk, said);
    if (t) this.sent.set(t.id, said);
    return !!t;
  }

  /** The next round of a task whose answer waits at its request: `request` goes on with its discussion. */
  changeOn(view: EditorView, id: number, request: string, deep: boolean, pics?: AskImage[], quote?: string, files?: Attached[]): boolean {
    const d = this.d, state = view.state, doc = state.doc, m = state.field(taskMarks, false)?.find(x => x.id === id), t = d.board().get(id);
    if (!m || !t || t.state !== "ready") return false;
    const s = d.settings();
    if (aiOffFor(d.noteOf(state), s.aiOffPaths) || !d.mayAsk(false)) return false;
    d.attach(id, pics);
    this.sent.delete(id);
    const source = doc.sliceString(m.from, m.to);
    // AI asked you something: what you type is your reply, and the request it asked about goes again with it
    if (t.asked) return d.board().again(id, { mode: deep ? "deep" : t.mode, source, request,
      prompt: withBlock(t.prompt, `You asked the user before answering:\n"""${t.asked}"""\nTheir reply: ${request}\nNow answer the request with this in mind.`) });
    // An earlier answer is the one chosen (not the newest): what is said now is about that one
    const on = quote ?? (t.shown < t.versions.length - 1 ? answerOf(t) : undefined);
    const prompt = buildFollow(doc, { request, deep, math: t.math, selected: t.selected, quote: on, files, at: m.sel ?? m.from, to: m.to, rules: s.aiRules, style: d.styleNote() });
    return d.board().again(id, { mode: deep ? "deep" : "quick", prompt, source, request, quote });
  }

  /**
   * The next round of a discussion whose answer is in the note already: a request with no line of its own (the note
   * is not touched). It is as deep as the discussion; the note around the answer goes along as it stands now.
   */
  private loose(view: EditorView, talk: number, said: Said): Task | null {
    const d = this.d, state = view.state, doc = state.doc, a = state.field(talkAnchors, false)?.find(x => x.talk === talk), tk = d.talks.get(talk);
    if (!a || !tk) return null;
    const s = d.settings(), note = d.noteOf(state);
    if (aiOffFor(note, s.aiOffPaths) || a.to <= bodyStart(doc) || !d.mayAsk(false)) return null;
    const prompt = buildFollow(doc, { request: said.text, deep: tk.deep, math: false, quote: said.quote, files: said.files, at: a.to, to: a.to, rules: s.aiRules, style: d.styleNote() });
    return d.add({ mode: tk.deep ? "deep" : "quick", note, source: "", request: said.text, prompt, math: false, auto: false, talk, loose: true, quote: said.quote, about: aboutAll(note, doc, a.to) }, said.pics);
  }

  /** A follow-up asked from a box (not the first request of a discussion, not one typed on its request line). */
  private fromBox(t: Task): boolean { return this.sent.has(t.id) && (!!t.loose || t.round > 0); }

  /**
   * Stop: the round at work is stopped (the answers before it stay). What was asked in it is not lost: it stays in
   * the discussion as a message that was not sent. A first request that is stopped is simply gone, as with Esc.
   */
  stop(talk: number) {
    const live = this.d.liveOf(talk), board = this.d.board();
    if (!live) return;
    const said = this.fromBox(live) && (live.state === "queued" || live.state === "running") ? this.sent.get(live.id) : undefined;
    this.sent.delete(live.id);
    if (said) this.hold(talk, said, "stopped");
    if (!board.back(live.id)) board.remove(live.id);
  }

  /** It was not sent, or got no answer: kept in the discussion as its own message. */
  private hold(talk: number, said: Said, why: string) {
    if (!this.d.talks.get(talk)) return; // the discussion itself is gone
    const list = this.held.get(talk) ?? [];
    list.push({ id: this.nextId++, text: said.text, pics: said.pics, quote: said.quote, files: said.files, why });
    this.held.set(talk, list);
    this.d.redraw(talk);
  }

  private take(talk: number, id: number): Held | undefined {
    const list = this.held.get(talk), i = list ? list.findIndex(h => h.id === id) : -1;
    if (!list || i < 0) return undefined;
    const [h] = list.splice(i, 1);
    if (!list.length) this.held.delete(talk);
    return h;
  }

  /** Try again: the message that was not sent is asked now (or waits, like any follow-up). Still not sent: it stays. */
  retry(view: EditorView, talk: number, id: number): Followed {
    const list = this.held.get(talk), i = list ? list.findIndex(h => h.id === id) : -1;
    if (!list || i < 0) return "no";
    const h = list[i], went = this.followUp(view, talk, h.text, h.pics, h.quote, h.files);
    if (went === "sent" || went === "queued") { this.take(talk, id); this.d.redraw(talk); }
    return went;
  }

  /** Edit: it goes back into your line. Only into an empty one: what you are typing is never overwritten. */
  edit(talk: number, id: number): boolean {
    if (this.drafts.get(talk)?.trim() || this.pics.get(talk)?.length || this.quotes.get(talk) || this.files.get(talk)?.length) return false;
    const h = this.take(talk, id);
    if (!h) return false;
    this.drafts.set(talk, h.text);
    if (h.pics?.length) this.pics.set(talk, h.pics);
    if (h.quote) this.quotes.set(talk, [h.quote]);
    if (h.files?.length) this.files.set(talk, h.files);
    this.d.redraw(talk);
    return true;
  }

  /** ×: it is not asked. */
  drop(talk: number, id: number) { if (this.take(talk, id)) this.d.redraw(talk); }

  /** The round a follow-up waits for came back (an answer, or AI's question to you). */
  answered(t: Task) {
    this.sent.delete(t.id);
    const next = this.ahead.get(t.talk);
    if (next?.on === t.id) next.got = true;
  }

  /**
   * A task changed. A follow-up from a box that failed stays in the discussion as a message not sent (the answers
   * before it are untouched). The follow-up that waited for an answer goes when that answer is back; when it will
   * not come (failed, stopped, its request deleted), it is kept the same way.
   */
  changed(t: Task, removed: boolean) {
    const board = this.d.board(), next = this.ahead.get(t.talk), waits = next?.on === t.id;
    if (!removed && this.fromBox(t) && (t.state === "failed" || (t.state === "ready" && !!t.error))) {
      const said = this.sent.get(t.id) ?? { text: t.asking }, why = t.error;
      this.sent.delete(t.id);
      this.hold(t.talk, said, why);
      if (waits && next) { this.ahead.delete(t.talk); this.hold(t.talk, next, "waited"); }
      // Off the board: the discussion is as it was before that question
      queueMicrotask(() => { if (t.loose) board.remove(t.id); else if (board.get(t.id) === t && t.error === why && t.state === "ready") { t.error = ""; board.touch(t.id); } });
      return;
    }
    if (removed) this.sent.delete(t.id);
    if (!waits || !next) return;
    // Still at work, or failed (the first request can be tried again): the follow-up goes on waiting
    if (!removed && (t.state !== "ready" || t.error)) return;
    // A request in a box is taken off the board once the discussion keeps its answer: the follow-up goes then
    if (t.loose && !removed && next.got) return;
    this.ahead.delete(t.talk);
    if (!next.got) { this.hold(t.talk, next, "waited"); return; }
    queueMicrotask(() => {
      const view = this.viewOf(t);
      if (view && this.ask(view, t.talk, next)) return;
      // Not sent after all: said why when AI was turned off here meanwhile
      const off = !!view && (aiOffFor(this.d.noteOf(view.state), this.d.settings().aiOffPaths) || !this.d.mayAsk(false));
      this.hold(t.talk, next, off ? "AI_OFF" : "waited");
    });
  }

  private viewOf(t: Task): EditorView | undefined {
    for (const v of this.d.views()) {
      if (v.state.field(taskMarks, false)?.some(m => m.id === t.id) || v.state.field(talkAnchors, false)?.some(a => a.talk === t.talk)) return v;
    }
    return undefined;
  }
}
