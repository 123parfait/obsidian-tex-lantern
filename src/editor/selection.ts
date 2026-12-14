// Selected text, then a short pause: gray text offers what it could become (features/intents/selection.ts).
// Only here is the editor touched: which text is selected, in which zone, and showing the result.
import { StateField } from "@codemirror/state";
import { EditorView, ViewPlugin, ViewUpdate } from "@codemirror/view";
import type { PluginContext } from "../plugin-context";
import { mathContext } from "../core";
import { selectionSuggestions } from "../features/intents";
import { Ghost, setEffect, suggestOpen } from "./state";
import { mayTakeSelectionKey } from "./guard";

const PAUSE = 700;

export function makeSelectionWatcher(plugin: PluginContext, field: StateField<Ghost | null>) {
  return ViewPlugin.fromClass(class {
    timer: number | null = null;
    constructor(readonly view: EditorView) {}
    update(u: ViewUpdate) {
      if (!u.selectionSet && !u.docChanged) return;
      if (this.timer !== null) { window.clearTimeout(this.timer); this.timer = null; }
      const sel = u.state.selection.main;
      if (sel.empty || u.docChanged || !plugin.settings.enabled || !plugin.settings.selectionTips) return;
      this.timer = window.setTimeout(() => {
        this.timer = null;
        const st = this.view.state, now = st.selection.main;
        if (now.from !== sel.from || now.to !== sel.to || st.field(field, false) || suggestOpen()) return;
        if (!mayTakeSelectionKey(this.view, now.from, now.to)) return;
        if (mathContext(st.doc.sliceString(0, now.from)).zone !== "text") return; // not inside formulas or code
        const line = st.doc.lineAt(now.from), endLine = st.doc.lineAt(now.to);
        const atLineStart = !st.doc.sliceString(line.from, now.from).trim();
        const wholeLine = line.number === endLine.number && atLineStart && !st.doc.sliceString(now.to, endLine.to).trim();
        const items = selectionSuggestions(st.doc.sliceString(now.from, now.to), now.from, now.to, now.head, atLineStart, wholeLine);
        if (items.length) this.view.dispatch({ effects: setEffect.of({ items, index: 0 }) });
      }, PAUSE);
    }
    destroy() { if (this.timer !== null) window.clearTimeout(this.timer); }
  });
}
