// Going on with a discussion: what you type in its box (or ";;…" right after its request) becomes its next round.
// There is one way for it, whether the answer before went into the note or not: the rounds so far go along and AI
// tells a question from a change (context/prompts.ts followPrompt). Nothing is ever written into the note here.
// This is also the "input" side of a discussion: the line you are typing (draft, pictures, the part you quoted), the
// one follow-up that waits for the round at work, and the ones that were not sent or got no answer. Those stay in
// the discussion as messages of their own (try again, edit, or drop): the line you are typing is never overwritten.
import type { EditorView } from "@codemirror/view";
import type { AskImage } from "../ai/provider";
import { aboutAll, bodyStart } from "../context/identity";
import { aiOffFor } from "../context/privacy";
import { withBlock } from "../context/prompts";
import { buildNext } from "../context/request";
import { sentFiles, sentHere } from "../context/sent";
import { talkAnchors } from "../editor/talk-anchors";
import { taskMarks } from "../editor/task-marks";
import { T } from "../i18n";
import { type Task, type ThinkPick, answerOf } from "../tasks/types";
import type { Attached } from "../context/attached";
import { refOf } from "./follow-sent";
import { FREE_NOTE } from "../discuss/free-note";
import { clipQuote } from "../context/quotes";
import { type FollowDeps, type FollowHow, type Followed, type Held, NO_NOTE, type Said } from "./follow-types";

export class FollowUps {
  /** The line you are typing in a discussion box: its words, its pictures, the part you quoted (kept when you leave the box). */
  readonly drafts = new Map<number, string>();
  readonly pics = new Map<number, AskImage[]>();
  readonly quotes = new Map<number, string[]>();
  /** The notes and text files put on the next question (at most ATTACH_MAX). */
  readonly files = new Map<number, Attached[]>();
  /** How the next question goes (chosen in a tab; none = as the discussion is). */
  readonly hows = new Map<number, FollowHow>();
  /**
   * Discussions with no place in an open note (a new one with no note, or one whose place is gone that you go on
   * with in a tab): their questions go with the rounds only, never with text of a note.
   */
  readonly floats = new Set<number>();
  /** The follow-up of a discussion that waits for the round at work (one per discussion; on = the task it waits for). */
  private ahead = new Map<number, Said & { on: number; got?: boolean }>();
  /** Follow-ups that were not sent or got no answer, oldest first. */
  private held = new Map<number, Held[]>();
  /** What the round at work was asked with (task → what you said), to keep it when that round fails or is stopped. */
  private sent = new Map<number, Said>();
  private nextId = 1;

  constructor(readonly d: FollowDeps) {}

  queued(talk: number): string | undefined { return this.ahead.get(talk)?.text; }
  /** × on the waiting follow-up: you do not want it asked. */
  unqueue(talk: number) { if (this.ahead.delete(talk)) this.d.redraw(talk); }
  heldIn(talk: number): readonly Held[] { return this.held.get(talk) ?? []; }
  /** Something of this discussion is not finished: typed and not sent, waiting, or not sent. */
  holds(talk: number): boolean { return !!this.drafts.get(talk)?.trim() || this.ahead.has(talk) || !!this.held.get(talk)?.length; }
  clear() { this.hows.clear(); this.floats.clear(); this.drafts.clear(); this.pics.clear(); this.quotes.clear(); this.files.clear(); this.ahead.clear(); this.held.clear(); this.sent.clear(); }

  /**
   * Enter in a discussion box. While a round is at work the follow-up waits for its answer (only one may wait: a
   * second one is refused and stays in your line). Otherwise it is the next round at once.
   */
  followUp(view: EditorView | null, talk: number, text: string, pics?: AskImage[], quote?: string, files?: Attached[], fresh = false): Followed {
    text = text.trim() || (pics?.length ? T("看看图", "Look at the picture" + (pics.length > 1 ? "s" : "")) : files?.length ? T("看看这些文件", "Look at the files") : "");
    if (!text) return "no";
    const off = this.d.settings().aiOffPaths, note = view ? this.d.noteOf(view.state) : this.d.talks.get(talk)?.note ?? "";
    if (!view && !this.floats.has(talk)) return "no";
    if (aiOffFor(note, off) || !this.d.mayAsk(false)) return "off";
    // A note put on the question is checked again now: its folder may have been closed to AI since
    if (files?.some(f => f.path !== undefined && (!f.path || aiOffFor(f.path, off)))) return "fileOff";
    const said: Said = { text, ...(pics?.length ? { pics } : {}), ...(quote?.trim() ? { quote: clipQuote(quote) } : {}), ...(files?.length ? { files } : {}), ...(fresh ? { fresh } : {}) };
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

  /** 思考 for the next question of a discussion: chosen under its box in a tab, else as chosen for the question before (自动 when nothing was). */
  thinkIn(talk: number): ThinkPick {
    const was = this.d.talks.get(talk)?.rounds.filter(r => r.think).pop()?.think?.chosen;
    return this.hows.get(talk)?.think ?? (was === "low" || was === "high" ? was : "auto");
  }

  /**
   * The next round of a discussion, now: on its request still in the note, or in the box of the answer you took.
   * What you say in a box is a talk: asked like ";;;", also when the discussion began with ";;" (0.5.3). Only a
   * reply to what AI asked about a ";;" request leaves it one: that text is still to be written.
   */
  private ask(view: EditorView | null, talk: number, said: Said): boolean {
    const live = this.d.liveOf(talk);
    if (this.floats.has(talk) || !view) { const t = view && !this.floats.has(talk) ? null : this.floating(talk, said); if (t) this.sent.set(t.id, said); return !!t; }
    if (live) { if (!this.changeOn(view, live.id, said.text, live.mode === "deep" || !live.asked, said.pics, said.quote, said.files, said.fresh)) return false; this.sent.set(live.id, said); return true; }
    const t = this.loose(view, talk, said);
    if (t) this.sent.set(t.id, said);
    return !!t;
  }

  /** The next round of a task whose answer waits at its request: `request` goes on with its discussion. */
  changeOn(view: EditorView, id: number, request: string, deep: boolean, pics?: AskImage[], quote?: string, files?: Attached[], fresh = false): boolean {
    const d = this.d, state = view.state, doc = state.doc, m = state.field(taskMarks, false)?.find(x => x.id === id), t = d.board().get(id);
    if (!m || !t || t.state !== "ready") return false;
    const s = d.settings();
    if (aiOffFor(d.noteOf(state), s.aiOffPaths) || !d.mayAsk(false)) return false;
    d.attach(id, pics);
    this.sent.delete(id);
    const scope = this.scopeOf(t.talk);
    if (scope) t.scope = scope;
    const source = doc.sliceString(m.from, m.to);
    // AI asked you something: what you type is your reply, and the request it asked about goes again with it
    if (t.asked) return d.board().again(id, { mode: deep ? "deep" : t.mode, source, request,
      prompt: withBlock(t.prompt, `You asked the user before answering:\n"""${t.asked}"""\nTheir reply: ${request}\nNow answer the request with this in mind.`) });
    // An earlier answer is the one chosen (not the newest): what is said now is about that one
    const on = quote ?? (!fresh && t.shown < t.versions.length - 1 ? answerOf(t) : undefined);
    const how = this.hows.get(t.talk), at = m.sel ?? m.from;
    const { prompt, partly, here } = buildNext(doc, { request, deep, math: t.math, selected: t.selected, quote: on, files, at, to: m.to, rules: s.aiRules, style: d.styleNote(), ...refOf(state, how, at) });
    t.think = this.thinkIn(t.talk);
    return d.board().again(id, { mode: deep ? "deep" : "quick", prompt, source, request, quote, partly, fresh, sent: [...sentHere(d.noteOf(state), doc, here), ...sentFiles(files)] });
  }

  /**
   * The next round of a discussion whose answer is in the note already: a request with no line of its own (the note
   * is not touched). The note around the answer goes along as it stands now.
   */
  private loose(view: EditorView, talk: number, said: Said): Task | null {
    const d = this.d, state = view.state, doc = state.doc, a = state.field(talkAnchors, false)?.find(x => x.talk === talk), tk = d.talks.get(talk);
    if (!a || !tk) return null;
    const s = d.settings(), note = d.noteOf(state);
    if (aiOffFor(note, s.aiOffPaths) || a.to <= bodyStart(doc) || !d.mayAsk(false)) return null;
    const how = this.hows.get(talk);
    const { prompt, partly, here } = buildNext(doc, { request: said.text, deep: true, math: false, quote: said.quote, files: said.files, at: a.to, to: a.to, rules: s.aiRules, style: d.styleNote(), ...refOf(state, how, a.to) });
    return d.add({ mode: "deep", sent: [...sentHere(note, doc, here), ...sentFiles(said.files)], ...(partly ? { partly } : {}), note, source: "", request: said.text, prompt, math: false, auto: false, talk, loose: true, fresh: said.fresh, quote: said.quote, about: aboutAll(note, doc, a.to), ...this.scoped(talk), think: this.thinkIn(talk) }, said.pics);
  }

  /** A question of a discussion with no place in an open note: only the rounds go along (and what you put on it). */
  private floating(talk: number, said: Said): Task | null {
    const d = this.d, tk = d.talks.get(talk);
    if (!tk) return null;
    const s = d.settings(), free = tk.note.startsWith(FREE_NOTE);
    const { prompt } = buildNext(NO_NOTE, { request: said.text, deep: true, math: false, quote: said.quote, files: said.files, at: 0, to: 0, rules: s.aiRules, style: d.styleNote(), ...(free ? { free: true } : {}) });
    return d.add({ mode: "deep", sent: sentFiles(said.files), note: tk.note, source: "", request: said.text, prompt, math: false, auto: false, talk, loose: true, fresh: said.fresh, quote: said.quote, ...this.scoped(talk), think: this.thinkIn(talk) }, said.pics);
  }

  /**
   * The 「会读」 range of a follow-up (review 12-22): the one chosen for it now, else the one the discussion was asked
   * with. Unknown (a discussion brought back after a restart) = none: then anything found is offered, never sent.
   */
  private scopeOf(talk: number): string | undefined {
    return this.hows.get(talk)?.ref ?? this.d.board().list().find(x => x.talk === talk && x.scope)?.scope ?? this.d.talks.get(talk)?.scope;
  }
  private scoped(talk: number): { scope?: string } { const scope = this.scopeOf(talk); return scope ? { scope } : {}; }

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
    list.push({ id: this.nextId++, text: said.text, pics: said.pics, quote: said.quote, files: said.files, fresh: said.fresh, why });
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
  retry(view: EditorView | null, talk: number, id: number): Followed {
    const list = this.held.get(talk), i = list ? list.findIndex(h => h.id === id) : -1;
    if (!list || i < 0) return "no";
    const h = list[i], went = this.followUp(view, talk, h.text, h.pics, h.quote, h.files, h.fresh);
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
      if ((view || this.floats.has(t.talk)) && this.ask(view ?? null, t.talk, next)) return;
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
