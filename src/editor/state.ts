// Editor state shared by the ghost text, the keys and the watcher.
import { Facet, MapMode, StateEffect, StateField, type Transaction } from "@codemirror/state";
import { Decoration, EditorView, WidgetType } from "@codemirror/view";
import type { Suggestion } from "../core";

export const clearEffect = StateEffect.define<null>();
export const cycleEffect = StateEffect.define<number>();
export const setEffect = StateEffect.define<Ghost>();

/** Candidates for the cursor; only the selected one is shown, Alt+] / Alt+[ switch like Copilot. */
export interface Ghost { items: Suggestion[]; index: number; key?: string }
/** Gray text (or its box) shows now: the empty-line lantern steps aside (real-device test 12-23: they overlapped).
 *  Not for the light tip of an empty line: that one is about the same line, and the lantern stays (12-26). */
export const ghostShowing = Facet.define<boolean, boolean>({ combine: v => v.some(Boolean) });

/** Empty boxes left by the last template; Tab visits them in order. `all` = every place of it with what is written there
 *  (phones and tablets: the bar above the keyboard goes back and forth between them, editor/places.ts). */
export interface Slots { list: number[]; from: number; to: number; all?: readonly Place[] }
export interface Place { a: number; b: number }
export const slotEffect = StateEffect.define<Slots | null>();

class SlotWidget extends WidgetType {
  eq() { return true; }
  toDOM() { return createSpan({ cls: "tl-slot" }); }
  ignoreEvent() { return true; }
}

/**
 * What was typed says the template is behind you: a new line started from its last line. (Typing at its end alone
 * makes it longer: that is its last place being filled.) `filled` = places just written in: nothing to go back to.
 */
function typedInto(v: Slots, tr: Transaction): { left: boolean; filled: Set<number> } {
  const out = { left: false, filled: new Set<number>() };
  if (!tr.isUserEvent("input") || tr.isUserEvent("input.complete")) return out;
  const last = tr.startState.doc.lineAt(v.to).from;
  tr.changes.iterChanges((from, to, _fromB, _toB, text) => {
    if (text.lines > 1 && from >= last && to <= v.to) out.left = true;
    if (from === to && text.length) out.filled.add(from);
  });
  return out;
}

/** The boxes to draw: on a phone every empty place but the one the cursor is in, else the ones Tab still goes to. */
const toDraw = (v: Slots, head: number) => (v.all ? v.all.filter(p => p.a === p.b && p.a !== head).map(p => p.a) : v.list);

export const slotField = StateField.define<Slots | null>({
  create: () => null,
  update(v, tr) {
    for (const e of tr.effects) if (e.is(slotEffect)) return e.value;
    if (!v) return v;
    if (tr.docChanged) {
      // A box whose place was deleted goes too (it would be left over as an empty dashed box somewhere else)
      const { left, filled } = typedInto(v, tr);
      if (left) return null;
      const list = v.list.filter(p => !filled.has(p)).map(p => tr.changes.mapPos(p, 1, MapMode.TrackDel)).filter((p): p is number => p !== null);
      const all = v.all?.map(p => ({ a: tr.changes.mapPos(p.a, -1), b: tr.changes.mapPos(p.b, 1) })).filter((p, i, l) => !l.slice(0, i).some(q => q.a === p.a));
      v = { list: list.filter((p, i) => list.indexOf(p) === i), from: tr.changes.mapPos(v.from, -1), to: tr.changes.mapPos(v.to, 1), ...(all ? { all } : {}) };
    }
    const h = tr.state.selection.main.head;
    return h < v.from || h > v.to ? null : v; // left the template: forget its boxes
  },
  provide: f => EditorView.decorations.compute([f, "selection"], state => {
    const v = state.field(f), at = v ? toDraw(v, state.selection.main.head) : [];
    return at.length ? Decoration.set(at.map(p => Decoration.widget({ widget: new SlotWidget(), side: 1 }).range(p)), true) : Decoration.none;
  }),
});


/** Obsidian's own popup (tags, links, slash commands) is open: step aside. */
export function suggestOpen(): boolean {
  return !!activeDocument.querySelector(".suggestion-container");
}
