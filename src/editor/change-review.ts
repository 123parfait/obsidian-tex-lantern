// AI's change of a thing in the note (a table, a drawing), drawn in its place before anything is written (0.5.5 灯笺): what
// is new in green, what goes struck through, and right under it the keys, with only what is wrong or cannot be seen in it
// (user 12-27: the same feel as a rewrite of words, no bar on top, no step before it).
//   an answer at its request   is that answer's gray text (editor/ghost-field.ts), so it shows, stays (editor/stays.ts), is
//                              taken with Tab and left with Esc by the same rules as every other answer
//   one put in from a box      you pressed 插入正文: shown over the thing until you take it (Tab, Enter) or do anything else
// Taking it writes once: one Ctrl+Z gives yours back.
import { isolateHistory } from "@codemirror/commands";
import { type EditorState, type Extension, Prec, type Range, StateEffect, StateField, Transaction } from "@codemirror/state";
import { Decoration, EditorView, WidgetType } from "@codemirror/view";
import type { Suggestion } from "../core";
import type { ChangeOwner, ThingChange } from "../core/thing-change";
import { platform } from "../platform";
import type { GhostCtx } from "../plugin-context";
export type { ChangeOwner } from "../core/thing-change";
import { type LineActs, type LineWords, answerLine, notYet, saysAnything, setAway } from "./answer-line";
import { mayTakeKey } from "./guard";
import { imeKey } from "./ime";
import { KEYS_OPEN, keysHeight } from "./over-keys";
import { type Ghost, clearEffect } from "./state";
import { type Stay, backTo } from "./stays";
import { openTask } from "./task-marks";
import { type Swap, swapRounds } from "./task-undo";
import { aiWrote } from "./trace-mark";

export interface ChangeHost {
  /** It went in: [from, to) in the note now. */
  taken(view: EditorView, owner: ChangeOwner, from: number, to: number): void;
  /** Which rounds stand in the note once `text` is in: an undo turns it round (task-undo.ts). */
  swap?(owner: ChangeOwner, text: string): Swap | null;
}

const setChange = StateEffect.define<ThingChange | null>();
export const changeField = StateField.define<ThingChange | null>({
  create: () => null,
  update(r, tr) {
    for (const e of tr.effects) if (e.is(setChange)) return e.value;
    if (!r || !tr.docChanged) return r;
    if (r.to > r.from && tr.changes.touchesRange(r.from, r.to)) return null; // the thing itself changed meanwhile: this no longer fits it
    const map = (p: number, side: number) => tr.changes.mapPos(p, side);
    return { ...r, from: map(r.from, 1), to: r.to > r.from ? map(r.to, -1) : map(r.from, 1), ...(r.drop ? { drop: { from: map(r.drop.from, 1), to: map(r.drop.to, -1) } } : {}) };
  },
});
export const changeOf = (state: EditorState) => state.field(changeField, false) ?? null;

export function showChange(view: EditorView, c: ThingChange) {
  view.dispatch({ effects: setChange.of(c) });
  view.dispatch({ effects: EditorView.scrollIntoView(c.from, { y: "nearest", yMargin: 40 }) });
  // On a phone the on-screen keyboard makes room for the picture; its buttons stand in the bar at the bottom (touch-acts.ts)
  // (a moment later: the button that led here gives the keyboard back to the note, press.ts)
  if (platform.touch && keysHeight(view.dom.ownerDocument) > KEYS_OPEN) window.setTimeout(() => {
    if (!changeOf(view.state)) return;
    view.contentDOM.blur();
    // the new one from its top on, now that the line above it has taken its room
    view.requestMeasure({ read: () => { const el = view.contentDOM.querySelector(".tl-tr"); return el ? el.getBoundingClientRect().top - view.scrollDOM.getBoundingClientRect().top - 24 : 0; }, write: by => { if (by < 0) view.scrollDOM.scrollTop += by; } });
  }, 0); else view.focus();
}

class ChangeView extends WidgetType {
  constructor(readonly draw: ThingChange["draw"], readonly w: LineWords, readonly acts: LineActs, readonly task?: number, readonly away = false) { super(); }
  private get sig() { return JSON.stringify(this.w); }
  eq(o: ChangeView) { return o.draw === this.draw && o.away === this.away && o.sig === this.sig; }
  /** Only the cursor came or went: what is drawn stays drawn. */
  updateDOM(dom: HTMLElement, _view: EditorView, from: ChangeView) { if (from.draw !== this.draw || from.sig !== this.sig) return false; setAway(dom.querySelector(".tl-ans-line"), this.away); return true; }
  toDOM(view: EditorView) {
    const el = createDiv({ cls: "tl-tr" });
    this.draw(el);
    if (saysAnything(this.w)) el.append(answerLine(view, this.w, this.acts));
    notYet(el, () => el.querySelector(".tl-ans-line"));
    setAway(el.querySelector(".tl-ans-line"), this.away);
    el.addEventListener("mousedown", e => { if (e.button === 0 && backTo(view, this.task)) { e.preventDefault(); e.stopPropagation(); } });
    return el;
  }
  ignoreEvent() { return false; }
}

const drawAt = (c: ThingChange, widget: WidgetType): Range<Decoration> => (c.to > c.from ? Decoration.replace({ widget, block: true }).range(c.from, c.to) : Decoration.widget({ widget, block: true, side: 1 }).range(c.from));
/** What is said under it: orange when something of yours goes. */
const wordsOf = (c: ThingChange, s?: Suggestion): LineWords => ({ warn: [...(s?.taskUi?.warns ?? []), ...(c.loses ? [c.title] : [])], plain: [...(s?.hint ? [s.hint] : []), ...(s?.taskUi?.says ?? []), ...c.notes] });

let theHost: ChangeHost | null = null;
export function leaveChange(view: EditorView): boolean {
  if (!changeOf(view.state)) return false;
  view.dispatch({ effects: [setChange.of(null), openTask.of(null)] }); // (the answer shows again where it waits)
  return true;
}
/** The change AI's answer at the cursor shows (null = none). */
let ghosts: StateField<Ghost | null> | null = null;
const shownThing = (state: EditorState): Suggestion | null => { const g = ghosts && state.field(ghosts, false), s = g ? g.items[g.index] : null; return s?.thing ? s : null; };

const saving = new WeakSet<EditorView>();
/** Its picture is written first; then it goes in as the paragraph of its own it is. */
async function saved(view: EditorView, r: ThingChange, save: () => Promise<string | null>) {
  if (saving.has(view)) return;
  saving.add(view);
  const text = await save().catch(() => null).finally(() => saving.delete(view)), now = changeOf(view.state);
  if (text === null || now?.draw !== r.draw) return;
  const doc = view.state.doc, end = Math.max(now.to, now.drop?.to ?? 0);
  const lead = now.to > now.from || !doc.sliceString(doc.lineAt(now.from).from, now.from).trim() ? "" : "\n\n", tail = doc.sliceString(end, doc.lineAt(end).to).trim() ? "\n\n" : "";
  view.dispatch({ effects: setChange.of({ ...now, text: lead + text + tail, parts: [[lead.length, lead.length + text.length]], save: undefined }) });
  takeChange(view);
}
/** Into the note, once: what an answer at the cursor shows (`c`), or what was put in from a box. */
export function takeChange(view: EditorView, c?: ThingChange): boolean {
  // (a picture file takes a moment to write: what you see stays until then)
  if (c?.save) view.dispatch({ effects: [clearEffect.of(null), setChange.of(c)] });
  const r = c?.save ? changeOf(view.state) : c ?? changeOf(view.state);
  if (!r) return false;
  if (r.save) { void saved(view, r, r.save); return true; }
  const { text, parts, before } = r, did = r.did ?? r.title, own = r.to > r.from ? [0, text.length] : parts[0] ?? [0, text.length], swap = theHost?.swap?.(r.owner, text.slice(own[0], own[1]));
  view.dispatch({ effects: c ? clearEffect.of(null) : setChange.of(null) });
  // the request typed after it goes first, outside undo: one Ctrl+Z then gives back yours alone
  if (r.drop && r.drop.to > r.drop.from) view.dispatch({ changes: r.drop, annotations: Transaction.addToHistory.of(false) });
  // (the cursor after a table or a drawing, not in it: Obsidian would open its text)
  view.dispatch({ changes: { from: r.from, to: r.to, insert: text }, selection: { anchor: r.from + text.length + (/^\s*(?:\||```)/.test(text) && r.to < view.state.doc.length ? 1 : 0) }, userEvent: "input.review",
    annotations: [isolateHistory.of("full"), aiWrote.of({ ...(typeof r.owner === "number" ? { task: r.owner } : r.owner), kind: r.to > r.from ? "rewrite" : "insert", parts: parts.map(([a, b]): [number, number] => [r.from + a, r.from + b]), before, did })], effects: swap ? [swapRounds.of(swap)] : [] });
  theHost?.taken(view, r.owner, r.from + own[0], r.from + own[1]);
  return true;
}

type Host = Pick<GhostCtx, "acceptNow" | "dismissNow">;
export function changeReview(plugin: Host, ghost: StateField<Ghost | null>, stays: StateField<readonly Stay[]>, host: ChangeHost): Extension {
  theHost = host;
  ghosts = ghost;
  const here: LineActs = { take: v => { takeChange(v); }, leave: v => { leaveChange(v); } }, acts: LineActs = { take: v => { plugin.acceptNow(v); }, leave: v => { plugin.dismissNow(v); } };
  return [changeField,
    Prec.highest(EditorView.decorations.compute([changeField, ghost, stays], state => {
      const c = state.field(changeField), s = shownThing(state), out = c ? [drawAt(c, new ChangeView(c.draw, wordsOf(c), here))] : [];
      if (!c && s) out.push(drawAt(s.thing!, new ChangeView(s.thing!.draw, wordsOf(s.thing!, s), acts, s.task)));
      for (const x of state.field(stays)) if (x.s.thing && !out.some(r => r.from < x.s.thing!.to && r.to > x.s.thing!.from)) out.push(drawAt(x.s.thing, new ChangeView(x.s.thing.draw, wordsOf(x.s.thing, x.s), acts, x.id, true)));
      return out.length ? Decoration.set(out, true) : Decoration.none;
    })),
    Prec.highest(EditorView.domEventHandlers({
      keydown: (e, view) => {
        const undo = (e.ctrlKey || e.metaKey) && /^[zy]$/i.test(e.key);
        // Nothing is written yet: nothing to undo, it closes the answer
        if (!changeOf(view.state)) return undo && !e.shiftKey && !!shownThing(view.state) && mayTakeKey(view) ? (e.preventDefault(), plugin.dismissNow(view)) : false;
        if (imeKey(e) || ["Shift", "Control", "Alt", "Meta"].includes(e.key)) return false;
        const bare = !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey;
        if (bare && (e.key === "Enter" || e.key === "Tab")) { e.preventDefault(); if (!e.repeat) takeChange(view); return true; }
        if (e.key === "Escape" || undo) { e.preventDefault(); return leaveChange(view); }
        if (e.key.length === 1 && !e.ctrlKey && !e.metaKey || e.key === "Backspace" || e.key === "Delete") leaveChange(view);
        return false;
      },
      mousedown: (e, view) => {
        if (!changeOf(view.state) || (e.target as HTMLElement).closest?.(".tl-tr")) return false;
        leaveChange(view);
        return false;
      },
    }))];
}
