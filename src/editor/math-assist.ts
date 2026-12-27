// Formula comfort, all done by TeX Lantern itself: Backspace removes an empty pair, Tab leaves brackets,
// a live preview of the formula you are in, and bracket colors with the matching pair highlighted.
import { EditorState, Prec } from "@codemirror/state";
import { Decoration, DecorationSet, EditorView, ViewPlugin, ViewUpdate, WidgetType, keymap } from "@codemirror/view";
import { editorLivePreviewField } from "obsidian";
import type { SettingsCtx } from "../plugin-context";
import { MathCtx, contextAt } from "../core";
import { bracketMarks, emptyPairAt, formulaEnd, tabOutSkip } from "../features/math/edit";
import { linkTabOutSkip } from "../features/markdown";
import { matrixAt } from "./matrix-cells";
import { renderPreviewInto } from "./widget";
import { Ghost } from "./state";
import { switched } from "./on-off";
import { mayTakeKey, normalEditor } from "./guard";
import type { StateField } from "@codemirror/state";

/** The formula the cursor is in: [from, to) of its content, or null. */
export function formulaAt(state: EditorState, ctx?: MathCtx): { from: number; to: number; display: boolean } | null {
  const pos = state.selection.main.head;
  ctx ??= contextAt(state.doc, pos);
  if (ctx.zone !== "math") return null;
  const display = ctx.mode === "display";
  const end = pos + formulaEnd(state.doc.sliceString(pos, Math.min(state.doc.length, pos + 2000)), display);
  return { from: ctx.start, to: end, display };
}

/** Tab in a formula: jump past a closing bracket (or into the next empty box, or out of the formula). */
export function tabOut(plugin: SettingsCtx, view: EditorView): boolean {
  if (!plugin.settings.enabled || !plugin.settings.mathTabOut || !mayTakeKey(view)) return false;
  const sel = view.state.selection.main;
  const pos = sel.head;
  const line = view.state.doc.lineAt(pos);
  const zone = contextAt(view.state.doc, pos).zone;
  // In text: out of the "]]" of a link or the "]" of a footnote being written
  if (zone === "text") {
    const n = linkTabOutSkip(view.state.doc.sliceString(line.from, pos), view.state.doc.sliceString(pos, line.to));
    if (n === null) return false;
    view.dispatch({ selection: { anchor: pos + n }, scrollIntoView: true, userEvent: "select" });
    return true;
  }
  if (zone !== "math") return false;
  const skip = tabOutSkip(view.state.doc.sliceString(pos, Math.min(view.state.doc.length, pos + 40)));
  if (skip === null || pos + skip > Math.max(line.to, pos + 2)) return false;
  view.dispatch({ selection: { anchor: pos + skip }, scrollIntoView: true, userEvent: "select" });
  return true;
}

/** Backspace between an empty pair removes both halves. */
function pairBackspace(plugin: SettingsCtx, view: EditorView): boolean {
  if (!plugin.settings.enabled || !plugin.settings.pairDelete || !mayTakeKey(view)) return false;
  const sel = view.state.selection.main;
  const pos = sel.head, doc = view.state.doc;
  const n = emptyPairAt(doc.sliceString(Math.max(0, pos - 2), pos), doc.sliceString(pos, Math.min(doc.length, pos + 2)));
  if (!n) return false;
  view.dispatch({ changes: { from: pos - n, to: pos + n }, userEvent: "delete.backward" });
  return true;
}

export const pairDeleteKeymap = (plugin: SettingsCtx) =>
  Prec.high(keymap.of([{ key: "Backspace", run: v => pairBackspace(plugin, v) }]));

class FormulaPreview extends WidgetType {
  constructor(readonly tex: string, readonly display: boolean) { super(); }
  eq(o: FormulaPreview) { return o.tex === this.tex && o.display === this.display; }
  toDOM() {
    const wrap = createSpan({ cls: "tl-ghost-wrap tl-live" });
    const box = wrap.createDiv({ cls: "tl-hint" });
    void renderPreviewInto(box.createDiv({ cls: "tl-preview" }), { tex: this.tex.replace(/\{\s*\}/g, "{\\square}"), display: this.display });
    return wrap;
  }
  ignoreEvent() { return true; }
}

/** Live preview + bracket colors for the formula under the cursor (nothing when the gray text is showing). */
export function makeMathView(plugin: SettingsCtx, ghost: StateField<Ghost | null>) {
  return ViewPlugin.fromClass(class {
    decorations: DecorationSet = Decoration.none;
    constructor(view: EditorView) { this.decorations = this.build(view); }
    update(u: ViewUpdate) {
      if (u.docChanged || u.selectionSet || u.focusChanged || u.startState.field(ghost, false) !== u.state.field(ghost, false) || u.transactions.some(t => t.effects.some(e => e.is(switched))))
        this.decorations = this.build(u.view);
    }
    build(view: EditorView): DecorationSet {
      const s = plugin.settings;
      if (!s.enabled || view.composing || (!s.mathPreview && !s.bracketColors) || !view.state.selection.main.empty || !normalEditor(view.state)) return Decoration.none;
      const f = formulaAt(view.state);
      if (!f) return Decoration.none;
      const tex = view.state.doc.sliceString(f.from, f.to);
      const head = view.state.selection.main.head;
      const ranges: { from: number; to: number; deco: Decoration }[] = [];
      if (s.bracketColors) for (const m of bracketMarks(tex, head - f.from))
        ranges.push({ from: f.from + m.from, to: f.from + m.to, deco: Decoration.mark({ class: `tl-br tl-br-${m.depth % 3}` + (m.match ? " tl-br-match" : "") }) });
      // Obsidian's Live Preview already renders a $$ block under it while you edit, so only inline formulas need ours
      const own = !f.display || !view.state.field(editorLivePreviewField, false);
      if (s.mathPreview && own && !matrixAt(view.state) && !view.state.field(ghost, false) && tex.trim() && view.hasFocus)
        ranges.push({ from: head, to: head, deco: Decoration.widget({ widget: new FormulaPreview(tex, f.display), side: 1 }) });
      return Decoration.set(ranges.map(r => r.deco.range(r.from, r.to)), true); // true = sort for us
    }
  }, { decorations: v => v.decorations });
}
