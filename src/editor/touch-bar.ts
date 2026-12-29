// Phones and tablets: one bar above the keyboard whose buttons follow what you are doing (user 12-23: like the
// computer, but its own). A gray text: 「不要」「✓ 用它」. A template or a matrix: back, how far, 「完成」, 「下一格」. One
// ";": 「✦ 提问」. Plain writing: nothing, Obsidian's own toolbar is there. A press never takes the keyboard away (press.ts). With a real
// keyboard the bar stands at the bottom and its buttons also say their keys.
import type { Extension, StateField } from "@codemirror/state";
import { EditorView, ViewPlugin, type ViewUpdate } from "@codemirror/view";
import { T } from "../i18n";
import type { GhostCtx } from "../plugin-context";
import { askAfterSign, askBoxField } from "./ask-box";
import { barSource } from "./ghost-field";
import { matrixAt } from "./matrix-cells";
import { KEYS_OPEN, keysHeight, keysTop, onKeys, overKeys } from "./over-keys";
import { ownBar, ownBarField } from "./own-bar";
import { press } from "./press";
import { type Ghost, suggestOpen } from "./state";
import { type BarModel, ghostBar, pickedBar, placesBar } from "./touch-acts";

/** A low keyboard counts as a real one only once the on-screen one had time to come up (ms). */
const COMES_UP = 800;
/** Room left under a matrix, and over the line you are in (Obsidian's round buttons float there), in px. */
const UNDER = 32, OVER = 120;

/** What the bar shows for this editor now (null = no bar). */
export function barModel(plugin: GhostCtx, field: StateField<Ghost | null>, view: EditorView): BarModel | null {
  const state = view.state, g = state.field(field, false);
  if (state.field(askBoxField, false)) return null; // the request box stands there
  if (g) {
    const s = g.items[g.index], w = barSource(plugin, g), bar = w && ghostBar(w, state.sliceDoc(s.from, s.pos).trim());
    if (bar) return bar;
  }
  const places = placesBar(state);
  if (places) return places;
  // one ";" typed on the on-screen keyboard (a real one types the second as easily)
  const ask = keysHeight(view.dom.ownerDocument) > KEYS_OPEN && askAfterSign(state);
  return ask ? { words: "", acts: [{ kind: "main", text: T("✦ 提问", "✦ Ask AI"), run: ask }] } : null;
}

const sig = (m: BarModel, keys: boolean) => [m.words, keys, ...m.acts.map(a => a.kind + a.text + (a.off ? "-" : ""))].join("|");

class TouchBar {
  private strip: ReturnType<typeof overKeys> | null = null;
  private sig = "";
  private since = 0;
  private later = 0;
  private matrix = false;
  private model: BarModel | null = null;
  private stop: () => void;
  constructor(readonly view: EditorView, private plugin: GhostCtx, private field: StateField<Ghost | null>) {
    this.stop = onKeys(view.dom.win ?? window, () => this.sync());
  }
  update(u: ViewUpdate) { if (u.docChanged || u.selectionSet || u.focusChanged || u.transactions.length) this.sync(); }

  /** The bar as it should be now. It changes in the same step as the note: a press finds the button it sees. */
  sync() {
    const { view } = this, own = ownBar(view.state) ?? pickedBar(view.state);
    const model = own ?? (view.hasFocus && !suggestOpen() ? barModel(this.plugin, this.field, view) : null);
    if (!model) { this.close(); return; }
    if (!this.strip) { this.strip = overKeys(view.dom.ownerDocument, "tl-bar"); this.since = Date.now(); this.matrix = false; if (!own) this.reveal(); }
    const matrix = !!matrixAt(view.state);
    if (matrix && !this.matrix) this.reveal();
    this.matrix = matrix;
    const low = keysHeight(view.dom.ownerDocument) < KEYS_OPEN, keys = low && Date.now() - this.since > COMES_UP;
    window.clearTimeout(this.later);
    if (low && !keys) this.later = window.setTimeout(() => this.sync(), COMES_UP + 50);
    const now = sig(model, keys);
    this.model = model;
    if (now === this.sig) return;
    this.sig = now;
    this.draw(this.strip.el, model, keys, !own);
  }

  private draw(el: HTMLElement, m: BarModel, keys: boolean, writing: boolean) {
    el.empty();
    el.setAttribute("role", "toolbar");
    const back = m.acts.filter(a => a.kind === "back"), rest = m.acts.filter(a => a.kind !== "back");
    const button = (a: BarModel["acts"][number]) => {
      const i = m.acts.indexOf(a);
      const b = el.createDiv({ cls: `tl-bar-b is-${a.kind}${a.off ? " is-off" : ""}`, attr: { role: "button", ...(a.label ? { "aria-label": a.label } : {}) } });
      b.createSpan({ text: a.text });
      if (keys && a.key) b.createEl("kbd", { text: a.key });
      // (what it does now, not when it was drawn; the keyboard only stays where it was wanted: not for a picked box)
      press(b, () => { const x = this.model?.acts[i]; if (x && !x.off) x.run(this.view); }, writing ? this.view : undefined);
    };
    back.forEach(button);
    const words = el.createSpan({ cls: "tl-bar-words", text: m.words });
    rest.forEach(button);
    if (!writing && words.scrollWidth > words.clientWidth) words.empty(); // no room beside the buttons: no half words
  }

  /** The line you are in stays in sight above the bar; a matrix as a whole, with room under it, as far as there is any. */
  private reveal() {
    const { view } = this;
    view.requestMeasure({ key: this, read: () => {
      const doc = view.dom.ownerDocument, head = view.state.selection.main.head, m = matrixAt(view.state), top = keysTop(doc), line = view.coordsAtPos(head);
      if (top === null || !line) return 0;
      const end = m && view.coordsAtPos(m.rows[m.rows.length - 1].to), by = Math.max(line.bottom - top + 8, end ? end.bottom - top + UNDER : 0);
      return Math.min(by, Math.max(line.bottom - top + 8, line.top - view.scrollDOM.getBoundingClientRect().top - OVER));
    }, write: by => { if (by > 0) view.scrollDOM.scrollTop += by; } });
  }

  private close() {
    window.clearTimeout(this.later);
    this.strip?.close();
    this.strip = null;
    this.sig = "";
  }
  destroy() { this.close(); this.stop(); }
}

/** Only for phones and tablets (editor-setup.ts). */
export function touchBar(plugin: GhostCtx, field: StateField<Ghost | null>): Extension {
  return [ownBarField, ViewPlugin.define(view => new TouchBar(view, plugin, field)),
    // Going to a place scrolls it above the bar, not under it
    EditorView.scrollMargins.of(view => {
      const top = keysTop(view.dom.ownerDocument), area = view.scrollDOM.getBoundingClientRect();
      return top !== null && top < area.bottom ? { bottom: area.bottom - top + 8 } : null;
    })];
}
