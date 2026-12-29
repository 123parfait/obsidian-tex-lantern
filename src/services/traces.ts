// AI 痕迹 kept (spec v0.9 T5): one record per piece AI wrote into a note (an answer put in, the changes taken in a
// review), in that note's file next to its discussions (discuss/adopt-format.ts). The editor (editor/trace-mark.ts)
// holds where the words are now; this keeps the record in step:
//   - AI writes in → a record: its discussion and round (or the rewrite), what was asked, where the words are, and
//     the text it replaced only when 「保存改写前的原文」 is on
//   - you edit → the parts follow; words you rewrite leave it; once none of its words is left the record goes (an
//     undo brings words and record back)
//   - a note opens → each record is found again; only one found for sure is drawn (never a guess, never written)
// Nothing is kept while 「记录 AI 写入的内容」 is off or for a note where AI is off (what it has stays).
import { later } from "../discuss/last-wins";
import type { EditorState } from "@codemirror/state";
import { Transaction } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { Notice } from "obsidian";
import { anchorOf, findAnchor } from "../core/anchor";
import { headingsAt } from "../context/identity";
import { aiOffFor } from "../context/privacy";
import type { KeptAdopt } from "../discuss/history-format";
import { type LiveAnchor, anchorsIn, setAnchors } from "../editor/anchor-field";
import { type AiWrite, TRACE, type TraceHost, type TraceInfo, type UnsureTrace, traceRedraw } from "../editor/trace-mark";
import { openTalk } from "../editor/talk-ui";
import { T } from "../i18n";
import type { CoachSettings } from "../settings/settings";
import { openKeptTalk } from "../ui/recent-talks";
import { relinkThings, stepsOver } from "./thing-steps";
import type { TaskService } from "./task-service";

export interface TraceDeps { tasks: () => TaskService; settings: () => CoachSettings; noteOf: (s: EditorState) => string; now?: () => number }
const SYNC_AFTER = 1200;

const partsOf = (state: EditorState, a: LiveAnchor) => {
  const doc = state.doc.toString();
  return a.parts.filter(([x, y]) => y > x).map(([x, y]) => anchorOf(doc, x, y, headingsAt(state.doc, x)));
};
const same = (a: KeptAdopt["parts"], b: KeptAdopt["parts"]) => a.length === b.length && a.every((p, i) => p.from === b[i].from && p.to === b[i].to && p.text === b[i].text && p.left === b[i].left && p.right === b[i].right);
const idsIn = (live: ReadonlyMap<string, LiveAnchor>) => [...live.keys()].filter(k => k.startsWith(TRACE)).map(k => k.slice(TRACE.length));

export const traceHost = (d: TraceDeps) => new Traces(d);

export class Traces implements TraceHost {
  /** Records whose words are all gone (you rewrote them): an undo can bring them back. */
  private gone = new Map<string, KeptAdopt>();
  /** Discussions with no kept name yet when they wrote (it is filled in later). */
  private talkOf = new Map<string, number>();
  private timers = new Map<EditorView, number>();
  /**
   * The traces drawn in each editor for the note it shows (so one whose words all went can be told from one never
   * found). Another note in the same editor starts afresh: a trace of an earlier visit is never taken for one deleted.
   */
  private shown = new WeakMap<EditorView, { note: string; ids: Set<string> }>();
  /** Traces found in several places when the note opened (never drawn): you point at the right one. */
  private several = new WeakMap<EditorView, { note: string; list: UnsureTrace[] }>();

  constructor(private d: TraceDeps) {}

  private now() { return this.d.now ? this.d.now() : Date.now(); }
  private store() { return this.d.tasks().history.store; }
  private shownIn(view: EditorView, note: string) { const s = this.shown.get(view); return s && s.note === note ? s.ids : new Set<string>(); }

  /** The records of this note follow its anchors now. */
  sync(view: EditorView) {
    const note = this.d.noteOf(view.state), live = anchorsIn(view.state), h = this.d.tasks().history, moved = new Set<string>();
    if (!note) return;
    for (const [id, a] of live) {
      if (!id.startsWith(TRACE)) continue;
      const k = id.slice(TRACE.length), rec = this.store().adopt(k) ?? this.gone.get(k);
      if (!rec) continue;
      const parts = partsOf(view.state, a), t = this.talkOf.get(k), key = rec.talk ?? (t !== undefined ? h.keyOf(t) : undefined);
      if (parts.length && key && !this.store().adopt(k)) moved.add(key);
      if (parts.length && (!this.store().adopt(k) || rec.note !== note || !same(parts, rec.parts) || key !== rec.talk)) { this.store().putAdopt({ ...rec, note, parts, ...(key ? { talk: key } : {}) }); this.gone.delete(k); }
    }
    const was = this.shownIn(view, note);
    for (const rec of this.store().adoptsIn(note)) if (was.has(rec.id) && !live.has(TRACE + rec.id)) { this.gone.set(rec.id, rec); this.store().dropAdopt(rec.id); if (rec.talk) moved.add(rec.talk); }
    this.shown.set(view, { note, ids: new Set(idsIn(live)) });
    h.saveSoon();
    // Its discussion says where its answers went: a record that left, or came back with a redo, changes that
    for (const key of moved) { const talk = h.talkOf(key); if (talk !== undefined) this.d.tasks().places.redraw(talk); }
  }

  may(state: EditorState) {
    const s = this.d.settings(), note = this.d.noteOf(state);
    return s.traceKeep && !!note && !aiOffFor(note, s.aiOffPaths);
  }
  wrote(view: EditorView, w: AiWrite, id: string, tr?: Transaction) {
    const tasks = this.d.tasks(), task = w.task !== undefined ? tasks.board.get(w.task) : undefined, talk = w.talk ?? task?.talk;
    const tk = talk !== undefined ? tasks.talks.get(talk) : undefined, round = w.round ?? (talk !== undefined ? tasks.talks.picked(talk) : undefined);
    const a = anchorsIn(view.state).get(TRACE + id), note = this.d.noteOf(view.state);
    if (!a || !note) return;
    const key = w.key ?? (talk !== undefined ? tasks.history.keyOf(talk) : undefined);
    if (key === undefined && talk !== undefined) this.talkOf.set(id, talk);
    const past = tr ? stepsOver(this.store(), tr) : [];
    this.store().putAdopt({
      id, note, kind: w.kind, request: (round !== undefined ? tk?.rounds[round]?.request : undefined) ?? task?.request ?? "", parts: partsOf(view.state, a), at: this.now(),
      ...(key ? { talk: key } : {}), ...(round !== undefined ? { round } : {}), ...(round !== undefined && tk?.rounds[round]?.id ? { roundId: tk.rounds[round].id } : {}), ...(w.before !== undefined && this.d.settings().traceBefore ? { before: w.before } : {}),
      ...(w.did ? { did: w.did } : {}), ...(past.length ? { past } : {}),
    });
    this.shown.set(view, { note, ids: new Set([...this.shownIn(view, note), id]) });
    tasks.history.saveSoon();
  }
  moved(view: EditorView) {
    const t = this.timers.get(view);
    if (t !== undefined) window.clearTimeout(t);
    this.timers.set(view, window.setTimeout(() => { this.timers.delete(view); if (view.dom.isConnected) this.sync(view); }, SYNC_AFTER));
  }
  restore(view: EditorView) {
    const note = this.d.noteOf(view.state), live = anchorsIn(view.state), doc = view.state.doc.toString(), put: LiveAnchor[] = [], maybe: UnsureTrace[] = [];
    for (const rec of note ? this.store().adoptsIn(note) : []) {
      if (live.has(TRACE + rec.id)) continue;
      const found = rec.parts.map(p => findAnchor(doc, p, { headsAt: pos => headingsAt(view.state.doc, pos) }));
      // only what is found for sure is drawn: several possible places or none = not marked
      if (found.every(f => f.found === "exact")) put.push({ id: TRACE + rec.id, parts: found.map(f => (f.found === "exact" ? [f.from, f.to] as const : [0, 0] as const)) });
      // one piece in several places, the rest for sure: 位置不确定, you point at the right one (spec v0.9 T3)
      else if (found.every(f => f.found !== "lost") && found.filter(f => f.found === "many").length === 1) {
        const i = found.findIndex(f => f.found === "many"), m = found[i], len = rec.parts[i].to - rec.parts[i].from;
        if (m.found === "many") maybe.push({ id: rec.id, request: rec.request, at: m.at.map(x => [x, x + len] as const), parts: found.map(f => (f.found === "exact" ? [f.from, f.to] as const : null)) });
      }
    }
    // what this editor shows now: this note's traces only (another note's from an earlier visit are forgotten)
    this.shown.set(view, { note, ids: new Set([...idsIn(live), ...put.map(a => a.id.slice(TRACE.length))]) });
    this.several.set(view, { note, list: maybe });
    if (put.length) view.dispatch({ effects: setAnchors.of(put), annotations: Transaction.addToHistory.of(false) });
    relinkThings(this.d.tasks(), view, v => this.d.noteOf(v.state));
  }
  unsure(view: EditorView) { const u = this.several.get(view); return u && u.note === this.d.noteOf(view.state) ? u.list : []; }
  pointAt(view: EditorView, id: string, at: readonly [number, number]) {
    const u = this.several.get(view), t = u?.list.find(x => x.id === id), note = this.d.noteOf(view.state);
    if (!u || !t || !note) return;
    const parts = t.parts.map(p => p ?? at);
    view.dispatch({ effects: [setAnchors.of([{ id: TRACE + id, parts }]), traceRedraw.of(null)], annotations: Transaction.addToHistory.of(false) });
    u.list = u.list.filter(x => x.id !== id);
    this.shown.set(view, { note, ids: new Set([...this.shownIn(view, note), id]) });
    this.sync(view);
  }
  info(id: string): TraceInfo | null {
    const r = this.store().adopt(id);
    if (!r) return null;
    const talk = !r.talk ? (this.talkOf.has(id) ? "ok" : "none") : this.store().get(r.talk) ? "ok" : r.talkGone ? "gone" : "missing";
    return { kind: r.kind, at: r.at, request: r.request, talk, checked: r.checked !== undefined, ...(r.before !== undefined ? { before: r.before } : {}) };
  }
  check(view: EditorView, id: string, on: boolean) {
    const r = this.store().adopt(id);
    if (!r) return;
    const { checked: _was, ...rest } = r;
    const at = later(this.now(), r.checkAt ?? r.checked);
    this.store().putAdopt({ ...rest, ...(on ? { checked: at } : {}), checkAt: at });
    this.d.tasks().history.saveSoon();
    view.dispatch({ effects: traceRedraw.of(null) });
  }
  openTalk(view: EditorView, id: string) {
    const r = this.store().adopt(id), h = this.d.tasks().history, talk = r?.talk ? h.talkOf(r.talk) : this.talkOf.get(id);
    if (talk !== undefined && this.d.tasks().talks.get(talk)) { view.dispatch({ effects: openTalk.of(talk) }); return; }
    if (r?.talk && openKeptTalk(r.talk)) return;
    new Notice(T("这段讨论现在打不开：可以在「最近的讨论」里找", "This discussion cannot be opened here: look in “Recent discussions”"));
  }
}
