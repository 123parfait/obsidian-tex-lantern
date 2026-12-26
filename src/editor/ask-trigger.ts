// The ";;" that opens the request box (ask-box.ts), read from what is typed: by keys, or by an input method after it
// committed. Only signs typed one right after the other count, never pasted ones or a ";" typed long ago.
import { type EditorState, StateField } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { type AskBoxHost, askBoxField, openBox } from "./ask-box";
import { loneSign, placeAllows, signsOf, triggerAtEnd } from "./ask-sign";

/** The signs typed last, one right after the other, ending at `end` (only keyboard input; anything else clears it). */
interface Tail { end: number; text: string }
const tailField = StateField.define<Tail | null>({
  create: () => null,
  update(tail, tr) {
    if (!tr.docChanged) return tr.selection ? (tail && tr.newSelection.main.head === tail.end ? tail : null) : tail;
    if (!tr.isUserEvent("input.type")) return null;
    // one insertion at one place; an input method may replace what it is composing (the end of the run)
    let n = 0, fromB = 0, cut = 0, endA = 0, ins = "";
    tr.changes.iterChanges((fA, tA, fB, _tB, t) => { n++; fromB = fB; cut = tA - fA; endA = tA; ins = t.toString(); });
    if (n !== 1) return null;
    let joined: string;
    if (tail && endA === tail.end && cut <= tail.text.length) joined = tail.text.slice(0, tail.text.length - cut) + ins;
    else if (cut === 0) joined = ins;
    else return null;
    const end = fromB + ins.length;
    return { end, text: joined.slice(-8) };
  },
});

/**
 * One sign was typed just now, alone, where a request could start: its place, or -1. An iPhone goes back to letters after
 * every ";", so the bar above the keyboard offers the box after the first one (touch-bar.ts).
 */
export function signJustTyped(state: EditorState, host: AskBoxHost): number {
  const tail = state.field(tailField, false), { head, empty } = state.selection.main;
  if (!tail || !empty || tail.end !== head || !tail.text || state.field(askBoxField, false)) return -1;
  if (!loneSign(state.sliceDoc(Math.max(0, head - 2), head), host.trigger())) return -1;
  return placeAllows(state, head - 1) && host.offersAt?.(state) !== false ? head - 1 : -1;
}

/** take = typed by keys (true: it was the trigger, the box is open); soon = look once the input method is done. */
export function typedTrigger(host: AskBoxHost) {
  /**
   * The trigger was just completed by keys, ending at `end` in the note (typed signs included): take the typed signs
   * out of the note (not as a step of undo) and open the box there. `inserted` = what this input would add.
   */
  const take = (view: EditorView, from: number, to: number, text: string): boolean => {
    const st = view.state;
    if (st.field(askBoxField, false) || from !== to || !text) return false;
    const sign = signsOf(host.trigger());
    let k = text.length;
    while (k > 0 && sign(text.charAt(k - 1))) k--;
    if (k === text.length) return false; // this input ends in no sign
    const lead = text.slice(0, k), signsHere = text.slice(k);
    // signs typed just before, right here, join the run (only when this input is signs alone)
    const tail = st.field(tailField, false);
    let typedBefore = "";
    if (!lead && tail && tail.end === from) { let j = tail.text.length; while (j > 0 && sign(tail.text.charAt(j - 1))) j--; typedBefore = tail.text.slice(j); }
    const run = typedBefore + signsHere;
    const found = triggerAtEnd(run, run.length, host.trigger());
    if (!found) return false;
    const fromText = Math.min(found.len, signsHere.length), fromNote = found.len - fromText;
    const keep = text.slice(0, text.length - fromText);
    const start = from - fromNote + keep.length;
    if (!placeAllows(st, from - fromNote) || host.allowedAt?.(st, from - fromNote) === false) return false;
    const typed = run.slice(run.length - found.len);
    // what this input adds before the signs is normal writing ("好；；" committed at once: "好" stays)
    if (keep) view.dispatch({ changes: { from, insert: keep }, selection: { anchor: from + keep.length }, userEvent: "input.type" });
    openBox(view, host, start, found.deep, typed, fromNote ? { changes: { from: from - fromNote, to: from } } : undefined);
    return true;
  };

  /** After an input method committed: the signs it put into the note are read now and taken out again. */
  const afterCompose = (view: EditorView) => {
    if (view.composing || view.state.field(askBoxField, false)) return;
    const st = view.state, sel = st.selection.main;
    if (!sel.empty) return;
    const tail = st.field(tailField, false);
    if (!tail || tail.end !== sel.head) return;
    const found = triggerAtEnd(tail.text, tail.text.length, host.trigger());
    if (!found) return;
    const start = sel.head - found.len;
    if (!placeAllows(st, start) || host.allowedAt?.(st, start) === false) return;
    const typed = st.sliceDoc(start, sel.head);
    openBox(view, host, start, found.deep, typed, { changes: { from: start, to: sel.head } });
  };

  /** Read the note once the input method is done: right away, and again while it still composes (up to 2 s). */
  const waiting = new WeakSet<EditorView>();
  const soon = (view: EditorView) => {
    if (waiting.has(view)) return;
    waiting.add(view);
    let tries = 0;
    const check = () => {
      if (view.composing && ++tries < 40) { window.setTimeout(check, 50); return; }
      waiting.delete(view);
      afterCompose(view);
    };
    window.setTimeout(check, 0);
  };

  return { ext: tailField, take, soon };
}
