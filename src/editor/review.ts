// 逐处审阅 (spec v0.9 T4): AI rewrote text you selected; each change is shown in your text, one at a time, and you
// decide each. Nothing is written until the review ends, and then once (one Ctrl+Z gives the old text back).
//   ← →          the change before / after
//   Enter        take this change, go to the next
//   Shift+Enter  keep your words here, go to the next
//   Tab          take all the rest and end. With 重要变化 (numbers, units, formulas, references, no/not, more/less)
//                not looked at yet, the first Tab goes to the first of them instead and says so; a second Tab (not a
//                held key) takes them all. A new version of the answer asks again.
//   Alt+[ / ]    the version before / after (a new version: every decision starts again)
//   Esc, typing, a click elsewhere: the review ends with what you took; the rest stays as you wrote it
// Deciding the last change ends it too. Only the change you are on shows both the old words (struck through) and
// the new ones; the others show only the new words over a faint line (orange when it is an important change).
import { T } from "../i18n";
import { EditorSelection, type EditorState, type Extension, Prec, StateEffect, StateField, Transaction } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, keymap } from "@codemirror/view";
import { isolateHistory } from "@codemirror/commands";
import { NewWords, reviewBar } from "./review-bar";
import { aiWrote } from "./trace-mark";

import { type Decision, type Hunk, hunksOf } from "./review-hunks";
export type { Decision, Hunk } from "./review-hunks";

export interface Review {
  id: number;
  /** The text under review: [from, to) in the note. */
  from: number; to: number; old: string;
  hunks: Hunk[]; at: number; whole: boolean;
  /** The versions of the answer, and the one shown. */
  versions: string[]; v: number;
  /** A first Tab went to an important change not looked at: the next Tab takes all. */
  armed: boolean;
  /** One line said in the bar (empty = none). */
  say: string;
  /** Text to take away before writing, outside undo (the request typed after the selection). */
  drop?: { from: number; to: number };
  /** Whose review it is (a task's number). */
  owner?: number;
}

export interface ReviewEnd { written: boolean; text: string; /** Where the taken changes stand in the note now. */ parts: [number, number][] }
export interface ReviewHost {
  ended(view: EditorView, r: Review, end: ReviewEnd): void;
  /** A short note (Obsidian's Notice). */
  said?(text: string): void;
}

const setReview = StateEffect.define<Review | null>();
let ids = 0;

export const reviewField = StateField.define<Review | null>({
  create: () => null,
  update(r, tr) {
    for (const e of tr.effects) if (e.is(setReview)) return e.value;
    if (!r || !tr.docChanged) return r;
    // text changed by something else meanwhile (sync, another pane): the changes it touched stop; the rest go on
    const map = (p: number, side: number) => tr.changes.mapPos(p, side);
    const hunks = r.hunks.map(h => (tr.changes.touchesRange(h.from, h.to) ? { ...h, stale: true, from: map(h.from, 1), to: map(h.to, -1) } : { ...h, from: map(h.from, 1), to: map(h.to, -1) }));
    return { ...r, from: map(r.from, 1), to: map(r.to, -1), hunks, ...(r.drop ? { drop: { from: map(r.drop.from, 1), to: map(r.drop.to, -1) } } : {}) };
  },
  provide: f => EditorView.decorations.from(f, r => (r ? decorate(r) : Decoration.none)),
});

function decorate(r: Review): DecorationSet {
  const out: import("@codemirror/state").Range<Decoration>[] = [];
  r.hunks.forEach((h, i) => {
    if (h.stale || h.d === 2) return;
    const cur = i === r.at, imp = h.why.length > 0;
    if (h.d === 1) { out.push(h.to > h.from ? Decoration.replace({ widget: new NewWords(h.insert, "is-taken", i) }).range(h.from, h.to) : Decoration.widget({ widget: new NewWords(h.insert, "is-taken", i), side: 1 }).range(h.from)); return; }
    if (cur) {
      if (h.to > h.from) out.push(Decoration.mark({ class: "tl-rv-old" + (imp ? " is-important" : "") }).range(h.from, h.to));
      if (h.insert) out.push(Decoration.widget({ widget: new NewWords(h.insert, "is-at" + (imp ? " is-important" : ""), i), side: 1 }).range(h.to));
      return;
    }
    const w = new NewWords(h.insert, "is-other" + (imp ? " is-important" : ""), i);
    out.push(h.to > h.from ? Decoration.replace({ widget: w }).range(h.from, h.to) : Decoration.widget({ widget: w, side: 1 }).range(h.from));
  });
  return Decoration.set(out, true);
}

export const reviewOf = (state: EditorState) => state.field(reviewField, false) ?? null;
const put = (view: EditorView, r: Review | null) => view.dispatch({ effects: setReview.of(r) });

/** Start reviewing `neu` over [from, to) of the note (false = nothing changed: there is nothing to review). */
export function startReview(view: EditorView, from: number, to: number, versions: string[], v: number, opts: { drop?: { from: number; to: number }; owner?: number } = {}): boolean {
  const old = view.state.sliceDoc(from, to), neu = versions[v] ?? "";
  const { hunks, whole } = hunksOf(from, old, neu);
  if (!hunks.length) return false;
  const r: Review = { id: ++ids, from, to, old, hunks, whole, at: 0, versions, v, armed: false, say: "", ...opts };
  r.hunks[0].seen = true;
  put(view, r);
  view.dispatch({ selection: EditorSelection.cursor(hunks[0].from), scrollIntoView: true });
  return true;
}

/** A review kept from before (editor/review-keep.ts) goes on: the same changes, with the decisions made then. */
export function resumeReview(view: EditorView, k: { from: number; to: number; versions: string[]; v: number; d: Decision[]; at: number; drop?: { from: number; to: number }; owner?: number }): boolean {
  if (!startReview(view, k.from, k.to, k.versions, k.v, { ...(k.drop ? { drop: k.drop } : {}), ...(k.owner === undefined ? {} : { owner: k.owner }) })) return false;
  const r = reviewOf(view.state);
  if (!r || r.hunks.length !== k.d.length) return true; // the changes came out differently: start again
  const hunks = r.hunks.map((h, i) => ({ ...h, d: k.d[i] ?? 0, seen: (k.d[i] ?? 0) !== 0 || i === k.at }));
  go(view, { ...r, hunks }, Math.min(Math.max(0, k.at), hunks.length - 1));
  return true;
}

const live = (r: Review) => r.hunks.filter(h => !h.stale);
const next = (r: Review, from: number, dir: 1 | -1) => { for (let i = from + dir; i >= 0 && i < r.hunks.length; i += dir) if (!r.hunks[i].stale) return i; return -1; };
const firstOpen = (r: Review, from = 0) => { for (let k = 0; k < r.hunks.length; k++) { const i = (from + k) % r.hunks.length; if (!r.hunks[i].stale && r.hunks[i].d === 0) return i; } return -1; };

function go(view: EditorView, r: Review, at: number, say = "") {
  const hunks = r.hunks.map((h, i) => (i === at ? { ...h, seen: true } : h));
  put(view, { ...r, hunks, at, say });
  const h = hunks[at];
  if (h) view.dispatch({ selection: EditorSelection.cursor(h.from), scrollIntoView: true });
}

function line(view: EditorView, r: Review, dir: 1 | -1) {
  const doc = view.state.doc, here = doc.lineAt(r.hunks[r.at]?.from ?? r.from).number;
  for (let i = r.at + dir; i >= 0 && i < r.hunks.length; i += dir) {
    const h = r.hunks[i];
    if (!h.stale && doc.lineAt(h.from).number !== here) { go(view, r, i); return; }
  }
  const i = next(r, r.at, dir);
  if (i >= 0) go(view, r, i);
}

/** Take (1) or keep (2) the change you are on, then on to the next one not decided; the last one ends the review. */
function decide(view: EditorView, r: Review, d: Decision, host: ReviewHost) {
  const hunks = r.hunks.map((h, i) => (i === r.at ? { ...h, d, seen: true } : h));
  const n: Review = { ...r, hunks };
  const i = firstOpen(n, r.at + 1);
  if (i < 0) { end(view, n, host); return; }
  go(view, n, i);
}

/** Tab: take every change not decided yet, unless an important one was not looked at (then go there first). */
function takeAll(view: EditorView, r: Review, repeat: boolean, host: ReviewHost) {
  const unseen = r.hunks.findIndex(h => !h.stale && h.d === 0 && h.why.length > 0 && !h.seen);
  const left = r.hunks.filter(h => !h.stale && h.d === 0 && h.why.length > 0).length;
  if (!r.armed && unseen >= 0) {
    const n = { ...r, armed: true };
    go(view, n, unseen, T(`还有 ${left} 处重要变化没看，再按 Tab 全部接受`, `${left} important change${left > 1 ? "s" : ""} not looked at yet: Tab again accepts them all`));
    return;
  }
  if (repeat && r.armed) return; // a held Tab (key repeat) is never the second Tab
  end(view, { ...r, hunks: r.hunks.map(h => (!h.stale && h.d === 0 ? { ...h, d: 1 } : h)) }, host);
}

/** The review ends: what was taken goes into the note in one step; nothing taken = the note as it was. */
/** `here`: the cursor stays at the change you were on (typing during a review goes in there, not at the end). */
export function end(view: EditorView, r: Review, host: ReviewHost, here = false) {
  put(view, null);
  const taken = r.hunks.filter(h => h.d === 1 && !h.stale);
  if (!taken.length) { host.ended(view, r, { written: false, text: r.old, parts: [] }); return; }
  // the text with the taken changes (in note offsets, from the end so earlier ones stay right)
  let text = view.state.sliceDoc(r.from, r.to);
  const parts: [number, number][] = [];
  for (const h of [...taken].sort((a, b) => b.from - a.from)) text = text.slice(0, h.from - r.from) + h.insert + text.slice(h.to - r.from);
  let shift = 0;
  for (const h of [...taken].sort((a, b) => a.from - b.from)) { const at = h.from + shift; if (h.insert) parts.push([at, at + h.insert.length]); shift += h.insert.length - (h.to - h.from); }
  // the request typed after the selected text goes first, outside undo: one Ctrl+Z then gives back your text alone
  if (r.drop && r.drop.to > r.drop.from) view.dispatch({ changes: r.drop, annotations: Transaction.addToHistory.of(false) });
  // what was taken is kept as AI 痕迹 (T5): only the words AI changed, and the text they replaced (when you keep that)
  const before = taken.map(h => h.old).filter(Boolean).join(" … ");
  const on = r.hunks[r.at], at = here && on ? on.from + taken.filter(h => h.to <= on.from && h !== on).reduce((s, h) => s + h.insert.length - (h.to - h.from), 0) : r.from + text.length;
  view.dispatch({ changes: { from: r.from, to: r.to, insert: text }, selection: { anchor: at }, userEvent: "input.review",
    annotations: [isolateHistory.of("full"), aiWrote.of({ ...(r.owner !== undefined ? { task: r.owner } : {}), kind: "rewrite", parts, before })] });
  host.ended(view, r, { written: true, text, parts });
}

/** Alt+[ / Alt+]: the version before / after; every decision starts again (and so does the Tab check). */
function version(view: EditorView, r: Review, dir: 1 | -1) {
  const v = r.v + dir;
  if (v < 0 || v >= r.versions.length) return;
  const cur = view.state.sliceDoc(r.from, r.to);
  const { hunks, whole } = hunksOf(r.from, cur, r.versions[v]);
  if (!hunks.length) { put(view, { ...r, v, hunks: [], whole, say: T("这一版和原文一样", "This version is the same as the original") }); return; }
  hunks[0].seen = true;
  put(view, { ...r, v, hunks, whole, at: 0, armed: false, say: T(`第 ${v + 1}/${r.versions.length} 版`, `Version ${v + 1}/${r.versions.length}`) });
}

let theHost: ReviewHost | null = null;
export type ReviewKey = "left" | "right" | "up" | "down" | "take" | "keep" | "tab" | "esc" | "undo" | "prev-version" | "next-version";
/** A key on an open review (the keymap, the bar's buttons, tests): false = no review here. */
export function reviewKey(view: EditorView, k: ReviewKey, repeat = false): boolean {
  const r = reviewOf(view.state), host = theHost;
  if (!r || !host) return false;
  if (k === "left" || k === "right") { const i = next(r, r.at, k === "left" ? -1 : 1); if (i >= 0) go(view, r, i); }
  else if (k === "up" || k === "down") line(view, r, k === "up" ? -1 : 1);
  else if (k === "take" || k === "keep") decide(view, r, k === "take" ? 1 : 2, host);
  else if (k === "tab") takeAll(view, r, repeat, host);
  else if (k === "esc") end(view, r, host);
  else if (k === "undo") leaveUnwritten(view, r, host);
  else version(view, r, k === "prev-version" ? -1 : 1);
  return true;
}
/** Tab on an open review, from elsewhere (tests): false = no review here. */
export const reviewTab = (view: EditorView, repeat = false) => reviewKey(view, "tab", repeat);

/** The review: its field, keys, bar. */
export function review(host: ReviewHost): Extension {
  theHost = host;
  return [
    reviewField,
    reviewBar((view, act) => {
      const r = reviewOf(view.state);
      if (!r) return;
      if (act === "prev" || act === "next") { const i = next(r, r.at, act === "prev" ? -1 : 1); if (i >= 0) go(view, r, i); }
      else if (act === "take") decide(view, r, 1, host);
      else if (act === "keep") decide(view, r, 2, host);
      else if (act === "all") takeAll(view, r, false, host);
      else if (act === "end") end(view, r, host);
      else if (typeof act === "number") go(view, r, act);
      view.focus();
    }),
    Prec.highest(keymap.of(([["ArrowLeft", "left"], ["ArrowRight", "right"], ["ArrowUp", "up"], ["ArrowDown", "down"], ["Enter", "take"], ["Shift-Enter", "keep"], ["Escape", "esc"], ["Alt-[", "prev-version"], ["Alt-]", "next-version"]] as [string, ReviewKey][])
      .map(([key, k]) => ({ key, run: (v: EditorView) => reviewKey(v, k) })))),
    Prec.highest(EditorView.domEventHandlers({
      keydown: (e, view) => {
        const r = reviewOf(view.state);
        if (!r || e.isComposing) return false;
        if (e.key === "Tab" && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); takeAll(view, r, e.repeat, host); return true; }
        // Undo / redo while reviewing (real-device test 12-23): nothing is written yet, so Ctrl+Z would undo what you
        // typed before. It leaves the review instead, your text as it was
        if (isUndoKey(e)) { e.preventDefault(); return reviewKey(view, "undo"); }
        if ((e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) || e.key === "Backspace" || e.key === "Delete") {
        // typing ends the review (with what you took); the key goes into the note at the change you were on
          end(view, r, host, true);
        }
        return false;
      },
      mousedown: (e, view) => {
        const r = reviewOf(view.state);
        if (!r) return false;
        const act = (e.target as HTMLElement).closest?.("[data-tl-rv-do]"), w = (e.target as HTMLElement).closest?.("[data-tl-rv]");
        if (act && w) { e.preventDefault(); decide(view, { ...r, at: Number(w.getAttribute("data-tl-rv")) }, act.getAttribute("data-tl-rv-do") === "take" ? 1 : 2, host); return true; }
        if (w) { e.preventDefault(); go(view, r, Number(w.getAttribute("data-tl-rv"))); return true; }
        if ((e.target as HTMLElement).closest?.(".tl-rv-bar")) return false;
        end(view, r, host); // a click elsewhere: as Esc
        return false;
      },
    })),
  ];
}

/** Ctrl/⌘+Z, Ctrl+Y, Ctrl/⌘+Shift+Z. */
const isUndoKey = (e: KeyboardEvent) => (e.ctrlKey || e.metaKey) && !e.altKey && (e.key.toLowerCase() === "z" || (e.key.toLowerCase() === "y" && !e.shiftKey));

/** The review closes and nothing is written, whatever was taken in it. */
export function leaveUnwritten(view: EditorView, r: Review, host: ReviewHost) {
  put(view, null);
  host.ended(view, r, { written: false, text: r.old, parts: [] });
  host.said?.(T("已退出审阅，原文没有改动", "Review closed: your text is unchanged"));
}

/** Counts for the bar: changes left, important ones left, where you are. */
export function reviewCounts(r: Review) {
  const l = live(r), at = l.indexOf(r.hunks[r.at]);
  return { n: l.length, at: at + 1, important: l.filter(h => h.why.length && h.d === 0).length, done: l.filter(h => h.d !== 0).length, stale: r.hunks.length - l.length };
}
