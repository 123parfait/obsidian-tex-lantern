// Selected text + the ";;" trigger: AI changes that text, and the text is never lost on the way.
// Typing ";" over selected text would normally replace it. Here the first ";" is held back (the selection stays as
// it is), the second one opens a request right after the selected text (";;" and then what to change), and a third
// makes it a deep one. Any other key after the first ";" goes in as usual: the selection is replaced by ";" and
// that key, exactly what the editor would have done. Esc or Backspace gives the ";" up. Esc while writing the
// request takes the request away and selects the text again. Enter gives the ";" up too: it never puts an empty line in
// place of the text (user's bottom line: nothing of a note is changed unasked). "；；" from a Chinese input method works the same.
// With no AI set up it is the same (user 12-26: ";;" had replaced the selected text there): the text stays, and the
// request box opens and leads to the setup. Only with TeX Lantern off is ";" an ordinary key.
import { EditorSelection, Extension, Prec, StateEffect, StateField, Transaction } from "@codemirror/state";
import { Decoration, EditorView, keymap } from "@codemirror/view";
import { contextAt } from "../core";
import { T as plainT, withKeys } from "../i18n";
import { DEFAULT_TRIGGER, countChars, startsRequest } from "../context/request-line";
import { openBoxFor } from "./ask-box";
import { mayTakeSelectionKey } from "./guard";
import { clearEffect, setEffect, suggestOpen } from "./state";
export type { SelRange } from "./table-pick";

/** Texts here name Tab and Esc: shown as the keys you chose, or as the ✓ / ✕ buttons on a phone. */
const T = (zh: string, en: string) => withKeys(plainT(zh, en));

/** The most text one request may change (characters). */
export const MAX_REWRITE = 4000;

/** The first sign of the trigger was typed over this selection and is held back. */
export interface Held { from: number; to: number; typed: string }
/** Selected text with a request being written right after it: the text is [from, to), the request [to, end). */
export interface SelTarget { from: number; to: number; end: number }

export const holdEffect = StateEffect.define<Held | null>();
export const targetEffect = StateEffect.define<SelTarget | null>();

/** What this part needs of the app. */
export interface SelGuardHost {
  /** TeX Lantern is on (whether AI is set up is said by the request box, not here). */
  on(): boolean;
  trigger(): string;
  /** A request is about to be written: have the AI program ready (sends nothing). */
  warm?(): void;
}
let trigger: () => string = () => DEFAULT_TRIGGER;

const isTrigger = (typed: string, t: string) => (t || DEFAULT_TRIGGER) === DEFAULT_TRIGGER ? /^[;；]{2}$/.test(typed) : typed === t;

export const selHold = StateField.define<Held | null>({
  create: () => null,
  update(v, tr) {
    for (const e of tr.effects) { if (e.is(holdEffect)) return e.value; if (e.is(clearEffect)) v = null; }
    return v && (tr.docChanged || tr.selection) ? null : v; // anything else you do: the ";" is given up
  },
});

const targetMark = Decoration.mark({ class: "tl-sel-target" });

export const selTarget = StateField.define<SelTarget | null>({
  create: () => null,
  update(v, tr) {
    for (const e of tr.effects) if (e.is(targetEffect)) return e.value;
    if (!v || !tr.docChanged) return v;
    let hit = false, grows = false;
    tr.changes.iterChanges((a, b, _fromB, _toB, text) => {
      if (a === b) { if (a > v.from && a < v.to) hit = true; else if (a === v.end && text.length > 0 && text.sliceString(0, 1) !== "\n") grows = true; }
      else if (a < v.to && b > v.from) hit = true;
    });
    if (hit) return null; // the text itself was changed: nothing is asked about it any more
    const from = tr.changes.mapPos(v.from, 1), to = tr.changes.mapPos(v.to, -1), end = tr.changes.mapPos(v.end, grows ? 1 : -1);
    // The request is gone (deleted, or undone)
    const t = trigger();
    if (to <= from || end <= to || !startsRequest(tr.newDoc.sliceString(to, Math.min(end, to + t.length + 1)), t)) return null;
    return from === v.from && to === v.to && end === v.end ? v : { from, to, end };
  },
  // The text stays marked while its request is written (the real selection is gone once the cursor moved there)
  provide: f => EditorView.decorations.from(f, v => (v ? Decoration.set([targetMark.range(v.from, v.to)]) : Decoration.none)),
});

/** Take the request [to, end) away and select the text [from, to) again: as if nothing had been asked. */
export function exitRequest(view: EditorView, from: number, to: number, end: number) {
  view.dispatch({
    changes: { from: to, to: end },
    selection: EditorSelection.range(from, to),
    effects: [clearEffect.of(null), targetEffect.of(null)],
    annotations: Transaction.addToHistory.of(false), // the request you typed leaves no trace in undo either
  });
}

function hold(view: EditorView, h: Held, note = "") {
  const st = view.state, t = trigger() || DEFAULT_TRIGGER, n = countChars(st.doc.sliceString(h.from, h.to));
  const sign = t === DEFAULT_TRIGGER ? h.typed : t.charAt(h.typed.length);
  const head = st.selection.main.head;
  view.dispatch({ effects: [holdEffect.of(h), setEffect.of({ index: 0, items: [{ id: "sel-hold", from: head, pos: head, insert: "", replace: false, math: false, keepHint: true,
    hint: note || T(`再打一个 ${sign} ：让 AI 改选中的 ${n} 个字（打别的字照常替换，Esc 退出）`, `Type ${sign} once more: AI changes the ${n} selected characters (any other key replaces them as usual, Esc to leave)`) }] })] });
}

/** AI is made ready after the key is done with: starting it may take a moment or fail, and the text must not depend on that. */
const warmSoon = (host: SelGuardHost) => { window.setTimeout(() => host.warm?.(), 0); };

/** The trigger is complete: the request starts right after the selected text, which stays where it is. */
function open(host: SelGuardHost, view: EditorView, h: Held, typed: string): boolean {
  const text = view.state.doc.sliceString(h.from, h.to);
  const from = h.from + (text.length - text.trimStart().length), to = h.to - (text.length - text.trimEnd().length);
  // Only empty lines or spaces selected: nothing to change there, it is a request at that place (nothing is replaced)
  if (to <= from) {
    if (!openBoxFor(view, h.from, false, typed)) return false;
    view.dispatch({ effects: [holdEffect.of(null), clearEffect.of(null)] });
    warmSoon(host);
    return true;
  }
  if (to - from > MAX_REWRITE) {
    hold(view, h, T(`选得太多了：一次最多改 ${MAX_REWRITE} 个字（Esc 退出，原文不动）`, `Too much selected: at most ${MAX_REWRITE} characters at a time (Esc to leave, your text stays)`));
    return true;
  }
  // The request box: nothing goes into the note, the text stays as it is and is only marked
  if (openBoxFor(view, to, false, typed, { from, to })) {
    view.dispatch({ effects: [holdEffect.of(null), clearEffect.of(null)] });
    warmSoon(host);
    return true;
  }
  view.dispatch({
    changes: { from: to, insert: typed },
    selection: { anchor: to + typed.length },
    effects: [holdEffect.of(null), targetEffect.of({ from, to, end: to + typed.length })],
    userEvent: "input.type", scrollIntoView: true,
  });
  warmSoon(host);
  return true;
}

function onInput(host: SelGuardHost, view: EditorView, from: number, to: number, text: string): boolean {
  if (view.composing) return false; // an input method is at work: its text goes in the usual way
  const st = view.state, t = host.trigger(), held = st.field(selHold, false);
  if (held) {
    const typed = held.typed + text;
    if (isTrigger(typed, t) && open(host, view, held, typed)) return true;
    if (!isTrigger(typed, t) && startsRequest(typed, t)) { hold(view, { ...held, typed }); return true; } // a longer trigger of your own
    // An ordinary key after all: what the editor would have done with both keys
    view.dispatch({ changes: { from: held.from, to: held.to, insert: typed }, selection: { anchor: held.from + typed.length },
      effects: [holdEffect.of(null), clearEffect.of(null)], userEvent: "input.type", scrollIntoView: true });
    return true;
  }
  const sel = st.selection.main;
  if (sel.empty || from !== sel.from || to !== sel.to || !text || !startsRequest(text, t) || !host.on()) return false;
  if (!mayTakeSelectionKey(view, from, to, true) || suggestOpen()) return false; // in a table cell too: its text is not lost to the first sign
  const zone = contextAt(st.doc, from).zone;
  if (zone !== "text" && zone !== "math") return false; // code stays code
  const h = { from, to, typed: text };
  if (isTrigger(text, t)) return open(host, view, h, text); // both signs at once (some input methods)
  hold(view, h);
  return true;
}

/** Esc: the held ";" is given up, or the request being written goes and the text is selected again. */
export function leave(view: EditorView): boolean {
  if (view.composing || suggestOpen()) return false;
  const st = view.state;
  if (st.field(selHold, false)) { view.dispatch({ effects: [holdEffect.of(null), clearEffect.of(null)] }); return true; }
  const t = st.field(selTarget, false), sel = st.selection.main;
  if (!t || !sel.empty || sel.head <= t.to || sel.head > t.end) return false;
  exitRequest(view, t.from, t.to, t.end);
  return true;
}

/**
 * A sign typed over a selection, before the browser writes anything (12-27). With 40 lines or more selected it wrote the
 * second ";" into our own hint instead of the note, the editor never heard of it, and the next Enter replaced the text.
 */
function beforeInput(host: SelGuardHost, view: EditorView, e: InputEvent): boolean {
  if (e.inputType !== "insertText" || !e.data || e.isComposing) return false;
  const at = view.state.field(selHold, false) ?? view.state.selection.main;
  return onInput(host, view, at.from, at.to, e.data);
}

export function makeSelGuard(host: SelGuardHost): Extension {
  trigger = () => host.trigger();
  return [selHold, selTarget,
    EditorView.inputHandler.of((view, from, to, text) => onInput(host, view, from, to, text)),
    Prec.highest(EditorView.domEventHandlers({ beforeinput: (e, view) => beforeInput(host, view, e) })),
    Prec.highest(keymap.of([
      { key: "Escape", run: leave },
      ...["Backspace", "Enter"].map(key => ({ key, run: (v: EditorView) => { if (v.composing || !v.state.field(selHold, false)) return false; v.dispatch({ effects: [holdEffect.of(null), clearEffect.of(null)] }); return true; } })),
    ]))];
}
