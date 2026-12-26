// 逐处审阅 that was not finished (spec v0.9 「审阅进度」「被动恢复」). Its progress is kept per note on this device,
// like a draft (the text under review, the versions of the answer, each decision):
//   you go to another note in the same tab and come back   → the review simply goes on where you were
//   Obsidian was closed                                    → one line at its place, waiting for a click:
//                                                            「🏮 有一轮修改尚未审完 · 17/25  继续审阅  放弃」
// Coming back never enters the review by itself after a restart, never writes and never asks AI. The place is checked
// again first: when the text under review is not there as it was, the line says so and only 放弃 is offered.
import { type EditorState, StateEffect, StateField } from "@codemirror/state";
import { Decoration, EditorView, ViewPlugin, WidgetType } from "@codemirror/view";
import { T } from "../i18n";
import { type Decision, type Review, resumeReview, reviewField } from "./review";
import { loadLocal, saveLocal } from "../platform/vault-local";
import { forgetDrafts } from "./ask-drafts";

const KEY = "tex-lantern-reviews";
const MAX = 20;
export interface KeptReview { from: number; to: number; old: string; versions: string[]; v: number; d: Decision[]; at: number; drop?: { from: number; to: number }; when: number }

/** This session: reviews left by going to another note (they go on by themselves when you come back). */
const thisRun = new Set<string>();
/** The editor where each note is being reviewed now: a second pane of the same note leaves it to that one. */
const liveIn = new Map<string, EditorView>();
const elsewhere = (note: string, view: EditorView) => { const v = liveIn.get(note); return !!v && v !== view && v.dom.isConnected && !!v.state.field(reviewField, false); };

// kept for this vault only (platform/vault-local.ts)
function all(): Record<string, KeptReview> { const v = loadLocal<Record<string, KeptReview>>(KEY); return v && typeof v === "object" ? v : {}; }
function write(list: Record<string, KeptReview>) {
  const keys = Object.keys(list).sort((a, b) => list[b].when - list[a].when).slice(0, MAX);
  saveLocal(KEY, Object.fromEntries(keys.map(k => [k, list[k]])));
}
export const keptReview = (note: string): KeptReview | null => (note ? all()[note] ?? null : null);
export function keepReview(note: string, r: Review) {
  if (!note) return;
  const list = all();
  list[note] = { from: r.from, to: r.to, old: r.old, versions: r.versions, v: r.v, d: r.hunks.map(h => h.d), at: r.at, ...(r.drop ? { drop: r.drop } : {}), when: Date.now() };
  write(list);
}
export function forgetReview(note: string) {
  thisRun.delete(note);
  const list = all();
  if (!(note in list)) return;
  delete list[note];
  write(list);
}
/** 清除全部 AI 数据: unfinished reviews go too, and questions not sent. */
export function forgetAllReviews() { thisRun.clear(); saveLocal(KEY, null); forgetDrafts(); }

/** Where the text under review is now: where it was, or the one place it stands (null: changed, or in several places). */
export function placeOf(doc: string, k: KeptReview): number | null {
  if (doc.slice(k.from, k.to) === k.old) return k.from;
  const i = doc.indexOf(k.old);
  return i >= 0 && k.old.length >= 8 && doc.indexOf(k.old, i + 1) < 0 ? i : null;
}

interface Offer { note: string; pos: number; done: number; n: number; changed: boolean }
const setOffer = StateEffect.define<Offer | null>();
const offerField = StateField.define<Offer | null>({
  create: () => null,
  update(o, tr) {
    for (const e of tr.effects) if (e.is(setOffer)) return e.value;
    return o && tr.docChanged ? { ...o, pos: tr.changes.mapPos(o.pos) } : o;
  },
  provide: f => EditorView.decorations.from(f, o => (o ? Decoration.set([Decoration.widget({ widget: new OfferLine(o), block: true, side: -1 }).range(o.pos)]) : Decoration.none)),
});

class OfferLine extends WidgetType {
  constructor(readonly o: Offer) { super(); }
  eq(x: OfferLine) { return x.o.pos === this.o.pos && x.o.done === this.o.done && x.o.changed === this.o.changed; }
  toDOM(view: EditorView) {
    const el = createDiv({ cls: "tl-pending is-passive tl-rv-offer" }), head = el.createDiv({ cls: "tl-pending-head" });
    head.createSpan({ cls: "tl-pending-t", text: this.o.changed ? T("🏮 有一轮修改尚未审完，但原文已经变了", "🏮 A review was not finished, but the text has changed since") : T(`🏮 有一轮修改尚未审完 · ${this.o.done}/${this.o.n}`, `🏮 A review was not finished · ${this.o.done}/${this.o.n}`) });
    const b = (text: string, run: () => void, cls = "") => {
      const x = head.createSpan({ cls: "tl-pending-b " + cls, text, attr: { role: "button" } });
      x.addEventListener("mousedown", e => { e.preventDefault(); e.stopPropagation(); run(); });
    };
    if (!this.o.changed) b(T("继续审阅", "Go on"), () => goOn(view, this.o.note), "is-put");
    b(T("放弃", "Drop"), () => { forgetReview(this.o.note); view.dispatch({ effects: setOffer.of(null) }); });
    return el;
  }
  ignoreEvent() { return true; }
}

let ownerAt: ((view: EditorView, from: number) => { owner: number; drop: { from: number; to: number } } | null) | null = null;

/** Back into the kept review (checked at its place again; false = it cannot go on). */
export function goOn(view: EditorView, note: string): boolean {
  const k = keptReview(note);
  view.dispatch({ effects: setOffer.of(null) });
  if (!k) return false;
  const at = placeOf(view.state.doc.toString(), k);
  if (at === null) { view.dispatch({ effects: setOffer.of({ note, pos: Math.min(k.from, view.state.doc.length), done: 0, n: 0, changed: true }) }); return false; }
  const o = ownerAt?.(view, at) ?? null;
  return resumeReview(view, { ...k, from: at, to: at + k.old.length, ...(o ? { owner: o.owner, drop: o.drop } : { drop: undefined }) });
}

/**
 * Keeps the progress of a review in this note, and brings it back when the note opens: by itself when you only went
 * to another note, as a line to click after a restart.
 */
export function reviewKeep(noteOf: (s: EditorState) => string, owner?: typeof ownerAt) {
  ownerAt = owner ?? null;
  return [offerField, ViewPlugin.define(view => {
    const note = noteOf(view.state);
    const k = keptReview(note);
    if (k && !view.state.field(reviewField, false)) window.setTimeout(() => {
      if (!view.dom.isConnected || noteOf(view.state) !== note || view.state.field(reviewField, false) || elsewhere(note, view)) return;
      if (thisRun.has(note)) { goOn(view, note); return; }
      const at = placeOf(view.state.doc.toString(), k), n = k.d.length;
      view.dispatch({ effects: setOffer.of({ note, pos: Math.min(at ?? k.from, view.state.doc.length), done: k.d.filter(d => d !== 0).length, n, changed: at === null }) });
    }, 0);
    let was: Review | null = view.state.field(reviewField, false) ?? null;
    return {
      update(u) {
        const r = u.state.field(reviewField, false) ?? null, path = noteOf(u.state);
        if (r === was) return;
        if (r) { keepReview(path, r); thisRun.add(path); liveIn.set(path, view); }
        else if (was) { forgetReview(path); if (liveIn.get(path) === view) liveIn.delete(path); } // it ended (written or not)
        was = r;
      },
      destroy() { for (const [n, v] of liveIn) if (v === view) liveIn.delete(n); },
    };
  })];
}
