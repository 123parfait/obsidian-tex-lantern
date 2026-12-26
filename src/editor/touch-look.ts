// Phones and tablets: when the gray text is looked for. Soft keyboards send whole words through the input method, so key
// events say little; the line is read after a short pause instead. A pause is never lost: if the input method is still
// busy the line is read again a little later, and a cursor report that follows the text (iOS sends one) starts the
// pause again instead of ending it. An input method that never says it is done ("给我一个三行四列表格" got no gray text
// on an iPhone, 12-23) is taken as done once a Chinese line has stood still for a second.
import type { StateField, Text } from "@codemirror/state";
import { type EditorView, ViewPlugin, type ViewUpdate } from "@codemirror/view";
import type { GhostCtx } from "../plugin-context";
import { contextKey } from "../learning/habits";
import { composing, settled } from "./guard";
import { type Ghost, clearEffect, setEffect, suggestOpen } from "./state";

const PAUSE = 350, STILL = 3, TRIES = 20;
/** The cursor moved this soon after typing: still the same typing (ms). */
const SAME = 1500;

class TouchLook {
  private timer = 0;
  private typed: Text | null = null;
  private at = 0;
  private tries = 0;
  constructor(readonly view: EditorView, private plugin: GhostCtx, private field: StateField<Ghost | null>) {}
  update(u: ViewUpdate) {
    const closed = u.transactions.some(t => t.effects.some(e => e.is(clearEffect)));
    if (!u.docChanged && !u.selectionSet && !closed) return;
    window.clearTimeout(this.timer);
    if (closed || !this.plugin.settings.enabled) { this.typed = null; return; }
    if (u.docChanged) { this.typed = u.state.doc; this.at = Date.now(); this.tries = 0; }
    else if (this.typed !== u.state.doc || Date.now() - this.at > SAME) { this.typed = null; return; }
    this.soon();
  }
  private soon() { this.timer = window.setTimeout(() => this.look(), PAUSE); }
  private look() {
    const { view, field } = this, st = view.state, sel = st.selection.main, line = st.doc.lineAt(sel.head);
    if (st.doc !== this.typed || !sel.empty || !line.text || st.field(field, false) || suggestOpen()) return;
    const before = line.text.slice(0, sel.head - line.from);
    if (composing(view)) {
      if (++this.tries < STILL || !/[一-龥]\s*$/.test(before)) { if (this.tries < TRIES) this.soon(); return; }
      settled(view);
    }
    const items = this.plugin.compute(st);
    if (items.length) view.dispatch({ effects: setEffect.of({ items, index: 0, key: contextKey(before) }) });
  }
  destroy() { window.clearTimeout(this.timer); }
}

export const touchLook = (plugin: GhostCtx, field: StateField<Ghost | null>) => ViewPlugin.define(view => new TouchLook(view, plugin, field));
