// AI rewrote text you selected (user 12-27, after "越来越麻烦"): its changes show right in your text, the old words struck
// through and the new ones beside them. It is the gray text of that answer (editor/ghost-field.ts) drawn in another way,
// so it shows, hides and is taken by the same rules: with the cursor at its place, Tab takes it, Esc closes it, writing
// on hides it; going elsewhere leaves it standing (editor/stays.ts), and a click on it comes back. Nothing is in the note before Tab, and one Ctrl+Z gives your text back.
//   a click on a change   your words back at that one; again: the new ones
//   ← →  Enter            the same without a mouse: go to a change, change it over
// Only a number AI changed without being asked is orange; it is told, never held back.
import { type EditorState, type Extension, Prec, type Range, StateEffect, StateField } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, keymap } from "@codemirror/view";
import type { Suggestion } from "../core";
import type { GhostCtx } from "../plugin-context";
import { AnswerKeys, saysAnything } from "./answer-line";
import { mayTakeKey } from "./guard";
import { NewWords, rewriteSays } from "./review-bar";
import type { Ghost } from "./state";
import { type Stay, backTo, staysIn } from "./stays";

/** Of which answer (`of`), the changes put back, and the one the arrows went to (-1 = none). */
interface Picks { of: string; off: readonly number[]; at: number }
const setPicks = StateEffect.define<Picks>();
/** (of several: one may wait while you look at another, and what you put back there stays put back) */
const picks = StateField.define<readonly Picks[]>({
  create: () => [],
  update(l, tr) { for (const e of tr.effects) if (e.is(setPicks)) l = [...l.filter(p => p.of !== e.value.of), e.value].slice(-20); return l; },
});
const nameOf = (s: Suggestion) => `${s.task}\u0000${s.insert}`;
/** What you decided about the changes of this answer (another version starts anew). */
export function picksOf(state: EditorState, s: Suggestion): Picks {
  const of = nameOf(s);
  return state.field(picks, false)?.find(p => p.of === of) ?? { of, off: [], at: -1 };
}

let ghosts: StateField<Ghost | null> | null = null;
/** The rewrite whose changes show in this note now. */
export function shownRewrite(state: EditorState): Suggestion | null {
  const g = ghosts && state.field(ghosts, false), s = g ? g.items[g.index] : null;
  return s?.changes ? s : null;
}

function draw(plugin: Pick<GhostCtx, "acceptNow" | "dismissNow">, state: EditorState, s: Suggestion, away: boolean): Range<Decoration>[] {
  const r = s.changes!, p = picksOf(state, s), out: Range<Decoration>[] = [];
  r.hunks.forEach((h, i) => {
    const from = s.from + h.from, to = s.from + h.to, off = p.off.includes(i), cls = (h.odd ? " is-odd" : "") + (i === p.at ? " is-at" : ""), attributes = { "data-tl-rv": String(i) };
    // (inclusive: also around a formula that Obsidian draws as one piece there)
    if (to > from) out.push(Decoration.mark({ class: (off ? "tl-rv-mine" : "tl-rv-old") + cls, attributes, inclusive: true }).range(from, to));
    if (off) { if (to === from) out.push(Decoration.widget({ widget: new NewWords("＋", "is-off" + cls, i), side: 1 }).range(to)); }
    else if (h.insert) out.push(Decoration.widget({ widget: new NewWords(h.insert, "is-on" + (r.whole && r.old.length > 40 ? " is-whole" : "") + cls, i), side: 1 }).range(to));
  });
  const says = rewriteSays(r, p.off), words = { warn: [...(s.taskUi?.warns ?? []), says.warn].filter(Boolean), plain: [s.hint, ...(s.taskUi?.says ?? []), says.plain].filter(Boolean), quotes: s.taskUi?.quotes, ...(p.at >= 0 ? { on: p.off.includes(p.at) ? "back" as const : "new" as const } : {}) };
  if (saysAnything(words)) out.push(Decoration.widget({ widget: new AnswerKeys(words, { take: v => { plugin.acceptNow(v); }, leave: v => { plugin.dismissNow(v); }, go: s.taskUi?.from?.go }, undefined, away), side: 3 }).range(state.doc.lineAt(s.pos).to));
  return out;
}

function turn(view: EditorView, s: Suggestion, i: number) {
  const p = picksOf(view.state, s);
  view.dispatch({ effects: setPicks.of({ of: p.of, at: p.at < 0 ? -1 : i, off: p.off.includes(i) ? p.off.filter(x => x !== i) : [...p.off, i] }) });
}

export type ReviewKey = "left" | "right" | "turn";
/** ← → Enter while the changes show (false = the key is the editor's). ← from the end of the text goes to the last one. */
export function reviewKey(view: EditorView, k: ReviewKey): boolean {
  const s = shownRewrite(view.state);
  if (!s || !mayTakeKey(view)) return false;
  const p = picksOf(view.state, s), n = s.changes!.hunks.length;
  if (k === "turn") { if (p.at < 0) return false; turn(view, s, p.at); return true; }
  if (k === "right" && p.at < 0) return false;
  const next = k === "left" ? (p.at < 0 ? n - 1 : Math.max(0, p.at - 1)) : p.at + 1 < n ? p.at + 1 : -1, h = s.changes!.hunks[next];
  view.dispatch({ effects: [setPicks.of({ ...p, at: next }), EditorView.scrollIntoView(h ? s.from + h.from : s.pos)] });
  return true;
}

const isUndo = (e: KeyboardEvent) => (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "z";

export function review(plugin: Pick<GhostCtx, "acceptNow" | "dismissNow">, field: StateField<Ghost | null>, stays: StateField<readonly Stay[]>): Extension {
  ghosts = field;
  return [
    picks,
    EditorView.decorations.compute([field, picks, stays], (state): DecorationSet => {
      const s = shownRewrite(state), out = s ? draw(plugin, state, s, false) : [];
      for (const x of state.field(stays)) if (x.s.changes) out.push(...draw(plugin, state, x.s, true));
      return out.length ? Decoration.set(out, true) : Decoration.none;
    }),
    Prec.highest(keymap.of(([["ArrowLeft", "left"], ["ArrowRight", "right"], ["Enter", "turn"]] as [string, ReviewKey][]).map(([key, k]) => ({ key, run: v => reviewKey(v, k) })))),
    Prec.highest(EditorView.domEventHandlers({
      mousedown: (e, view) => {
        const s = shownRewrite(view.state), i = (e.target as HTMLElement).closest?.("[data-tl-rv]")?.getAttribute("data-tl-rv");
        if (!i || e.button !== 0) return false;
        const at = view.posAtDOM(e.target as HTMLElement), other = staysIn(view.state).find(x => x.s.changes && x.s.from <= at && at <= x.s.pos);
        if (!s && !other) return false;
        e.preventDefault();
        if (other) return backTo(view, other.id);
        if (!s) return false;
        turn(view, s, Number(i));
        return true;
      },
      // Nothing is written yet: Ctrl+Z would undo what you typed before (real-device test 12-23). It closes the answer
      keydown: (e, view) => (isUndo(e) && !!shownRewrite(view.state) && mayTakeKey(view) ? (e.preventDefault(), plugin.dismissNow(view)) : false),
    })),
  ];
}
