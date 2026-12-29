// 「21%〔待查〕」 in the note while you write (user 12-27): the brackets are not shown, only a small orange 「待查」 behind
// the number. A click says why, with 「核对过了，去掉标记」 and 「看当时的讨论」; Backspace right behind it takes it away as well.
// The note itself always has the plain text: a PDF, Word, reading view and a vault without the plugin show 21%〔待查〕.
import { type EditorState, type Range, StateEffect, StateField, type Extension } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, type Tooltip, ViewPlugin, type ViewUpdate, WidgetType, showTooltip } from "@codemirror/view";
import { editorLivePreviewField } from "obsidian";
import { UNCHECKED } from "../core/unchecked";
import { T } from "../i18n";
import { press } from "./press";

export interface UncheckedHost {
  /** Why it stands there, and the discussion the number is from, as far as that is known. */
  about(state: EditorState, at: number, number: string): { why?: string; open?: (view: EditorView) => void };
}

class Tag extends WidgetType {
  constructor(readonly at: number) { super(); }
  eq(o: Tag) { return o.at === this.at; }
  toDOM(view: EditorView) {
    const el = createSpan({ cls: "tl-unchecked", text: T("待查", "unverified"), attr: { role: "button", "aria-label": T("还没核对过，点一下看原因", "Not checked yet: click to see why") } });
    press(el, () => { const at = view.posAtDOM(el), now = view.state.field(shown, false); view.dispatch({ effects: show.of(now?.pos === at ? null : { pos: at }) }); }, view);
    return el;
  }
  ignoreEvent() { return true; }
}

const show = StateEffect.define<{ pos: number } | null>();
const shown = StateField.define<{ pos: number } | null>({
  create: () => null,
  update(v, tr) {
    for (const e of tr.effects) if (e.is(show)) return e.value;
    return tr.docChanged || tr.selection ? null : v;
  },
  provide: f => showTooltip.from(f, v => v && card(v.pos)),
});

/** Is this place inside code or a formula? What stands there is shown as it is. */
function plain(state: EditorState, line: number, from: number): boolean {
  const { text, from: start } = state.doc.lineAt(from), before = text.slice(0, from - start);
  if ((before.match(/`/g) ?? []).length % 2 || (before.match(/(?:^|[^\\])\$/g) ?? []).length % 2) return true;
  let fence = "";
  for (let n = 1; n < line; n++) { const m = /^\s*(`{3,}|~{3,}|\$\$(?!.*\$\$))/.exec(state.doc.line(n).text); if (m && (!fence || m[1].startsWith(fence))) fence = fence ? "" : m[1]; }
  return !!fence;
}

function tags(view: EditorView): DecorationSet {
  const out: Range<Decoration>[] = [], { state } = view;
  if (state.field(editorLivePreviewField, false) === false) return Decoration.none;
  for (const { from, to } of view.visibleRanges) for (const m of state.sliceDoc(from, to).matchAll(UNCHECKED)) {
    const a = from + m.index;
    if (!plain(state, state.doc.lineAt(a).number, a)) out.push(Decoration.replace({ widget: new Tag(a) }).range(a, a + m[0].length));
  }
  return Decoration.set(out, true);
}

/** What goes when you say it is right: the mark, or the whole line under a drawing. */
export function tagRange(state: EditorState, pos: number): { from: number; to: number } | null {
  const line = state.doc.lineAt(pos), m = [...line.text.matchAll(UNCHECKED)].find(x => line.from + x.index === pos);
  if (!m) return null;
  if (!line.text.slice(0, m.index).trim() && /^ (?:图里的|no source found for) /.test(line.text.slice(m.index + m[0].length))) return { from: line.number > 1 ? state.doc.line(line.number - 1).to : line.from, to: line.to };
  return { from: pos, to: pos + m[0].length };
}

let host: UncheckedHost | null = null;
function card(pos: number): Tooltip {
  return {
    pos, above: false, create: view => {
      const dom = createDiv({ cls: "tl-trace-card tl-unchecked-card" }), number = numberBefore(view.state, pos), { why, open } = host?.about(view.state, pos, number) ?? {};
      dom.createDiv({ text: why || T("AI 写的，还没核对过", "Written by AI, not checked yet") });
      const acts = dom.createDiv({ cls: "tl-trace-acts" }), b = (text: string, run: () => void) => press(acts.createEl("button", { cls: "tl-trace-act", text, attr: { type: "button" } }), run, view);
      b(T("核对过了，去掉标记", "Checked: remove the mark"), () => { const r = tagRange(view.state, pos); if (r) view.dispatch({ changes: { ...r, insert: "" }, userEvent: "delete" }); view.focus(); });
      if (open) b(T("看当时的讨论", "Open the discussion"), () => { view.dispatch({ effects: show.of(null) }); open(view); });
      return { dom };
    },
  };
}
/** The number the mark stands behind ("21%"), without the marks around it. */
export function numberBefore(state: EditorState, pos: number): string {
  const line = state.doc.lineAt(pos), m = /[-−]?\d[\d.,，:：/]*\s*[^\s\d，。；、,;:：|（）()〔〕]{0,12}$/.exec(line.text.slice(0, pos - line.from).replace(/[*=~_`\]]+$/, ""));
  return m?.[0].replace(/\*\*|==|~~/g, "").trim() ?? "";
}

export function uncheckedMarks(h: UncheckedHost): Extension {
  host = h;
  const plugin = ViewPlugin.fromClass(class {
    decorations: DecorationSet;
    constructor(view: EditorView) { this.decorations = tags(view); }
    update(u: ViewUpdate) { if (u.docChanged || u.viewportChanged || u.startState.field(editorLivePreviewField, false) !== u.state.field(editorLivePreviewField, false)) this.decorations = tags(u.view); }
  }, { decorations: p => p.decorations });
  return [shown, plugin, EditorView.atomicRanges.of(v => v.plugin(plugin)?.decorations ?? Decoration.none)];
}
