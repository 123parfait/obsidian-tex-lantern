// Selected text, then a short pause: gray text offers what it could become (features/intents/selection.ts).
// Only here is the editor touched: which text is selected, in which zone, and showing the result.
import { StateField } from "@codemirror/state";
import { EditorView, ViewPlugin, ViewUpdate } from "@codemirror/view";
import type { SettingsCtx } from "../plugin-context";
import { contextAt } from "../core";
import { selectionSuggestions } from "../features/intents";
import { Ghost, setEffect, suggestOpen } from "./state";
import { mayTakeSelectionKey } from "./guard";
import { barOpen } from "./sel-bar";
import { askBoxField } from "./ask-box";

const PAUSE = 700;

export function makeSelectionWatcher(plugin: SettingsCtx, field: StateField<Ghost | null>) {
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
        if (now.from !== sel.from || now.to !== sel.to || st.field(field, false) || suggestOpen() || barOpen(st) || st.field(askBoxField, false)) return; // the toolbar says it, or a request is being written
        if (!mayTakeSelectionKey(this.view, now.from, now.to)) return;
        if (contextAt(st.doc, now.from).zone !== "text") return; // not inside formulas or code
        const line = st.doc.lineAt(now.from);
        const atLineStart = !st.doc.sliceString(line.from, now.from).trim();
        const items = selectionSuggestions(st.doc.sliceString(now.from, now.to), now.from, now.to, now.head, atLineStart);
        if (items.length) this.view.dispatch({ effects: setEffect.of({ items, index: 0 }) });
      }, PAUSE);
    }
    destroy() { if (this.timer !== null) window.clearTimeout(this.timer); }
  });
}
