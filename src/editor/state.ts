// Editor state shared by the ghost text, the keys and the watcher.
import { MapMode, StateEffect, StateField } from "@codemirror/state";
import { Decoration, EditorView, WidgetType } from "@codemirror/view";
import type { Suggestion } from "../core";

export const clearEffect = StateEffect.define<null>();
export const cycleEffect = StateEffect.define<number>();
export const setEffect = StateEffect.define<Ghost>();

/** Candidates for the cursor; only the selected one is shown, Alt+] / Alt+[ switch like Copilot. */
export interface Ghost { items: Suggestion[]; index: number; key?: string }

/** Empty boxes left by the last template; Tab visits them in order. */
export interface Slots { list: number[]; from: number; to: number }
export const slotEffect = StateEffect.define<Slots | null>();

class SlotWidget extends WidgetType {
  eq() { return true; }
  toDOM() { return createSpan({ cls: "tl-slot" }); }
  ignoreEvent() { return true; }
}

export const slotField = StateField.define<Slots | null>({
  create: () => null,
  update(v, tr) {
    for (const e of tr.effects) if (e.is(slotEffect)) return e.value;
    if (!v) return v;
    if (tr.docChanged) {
      // A box whose place was deleted goes too (it would be left over as an empty dashed box somewhere else)
      const list = v.list.map(p => tr.changes.mapPos(p, 1, MapMode.TrackDel)).filter((p): p is number => p !== null);
      v = { list: list.filter((p, i) => list.indexOf(p) === i), from: tr.changes.mapPos(v.from, -1), to: tr.changes.mapPos(v.to, 1) };
    }
    const h = tr.state.selection.main.head;
    return h < v.from || h > v.to ? null : v; // left the template: forget its boxes
  },
  provide: f => EditorView.decorations.from(f, v => v && v.list.length
    ? Decoration.set(v.list.map(p => Decoration.widget({ widget: new SlotWidget(), side: 1 }).range(p)), true)
    : Decoration.none),
});


/** Obsidian's own popup (tags, links, slash commands) is open: step aside. */
export function suggestOpen(): boolean {
  return !!activeDocument.querySelector(".suggestion-container");
}
