// The empty-line lantern (0.5.3, design baseline 1.0 "我要创建什么"): when the cursor rests on an empty line, a faint
// lantern shows in the left margin. A click (or the lantern key) opens a small menu: "ask the lantern" (the
// request box), heading, to-do list, table, formula, quote, note link, this note's discussions. Hovering an item
// teaches the typed way, so the menu slowly stops being needed. Typing anything makes it go; it never takes room in the text (drawn in the margin)
// and never goes into the note. The first time, a short line next to it says what it is, until the first use.
// Not on phones (there the keyboard toolbar is the way in), not in code, formulas or the properties block.
import { type EditorState, type Extension, StateEffect, StateField } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, ViewPlugin, type ViewUpdate, WidgetType } from "@codemirror/view";
import { contextAt } from "../core";
import { T } from "../i18n";
import { askingHere } from "./ask-box";
import { taskMarks } from "./task-marks";
import { openMenu } from "./lantern-menu";
import { clearEffect, ghostShowing, suggestOpen } from "./state";
import { inSmallEditor } from "./guard";
import { switched } from "./on-off";
import { lanternMark } from "./talk-pet";

/** What the lantern needs of the app. */
export interface LanternHost {
  /** Shown by itself on an empty line (TeX Lantern on, the setting on, not a phone). */
  on(): boolean;
  /** The menu opened when you ask for it (the lantern key, the command, a phone's toolbar): TeX Lantern on. */
  can?(): boolean;
  /** It was used once: the first-time line is not shown any more. */
  taught(): boolean;
  teach(): void;
  /** Run an Obsidian command (the note link picker): false = there is none. */
  command(id: string): boolean;
  /** What you type to ask (";;"). */
  trigger?(): string;
}

/** How long the cursor rests on an empty line before the lantern shows (ms): typing on never makes it flicker. */
export const LANTERN_REST = 450;

const showEffect = StateEffect.define<number | null>();

/** The line start where the lantern shows, or null. Any edit or cursor move hides it at once, and so does pausing. */
const shownField = StateField.define<number | null>({
  create: () => null,
  update(v, tr) {
    for (const e of tr.effects) if (e.is(showEffect)) return e.value;
    if (tr.effects.some(e => e.is(switched) && !e.value)) return null;
    return tr.docChanged || tr.selection ? null : v;
  },
});

let theHost: LanternHost | null = null;

/** Is this a place for the lantern: the cursor alone on an empty line of running text? Returns the line start. */
export function lanternPlace(state: EditorState): number | null {
  const sel = state.selection;
  if (sel.ranges.length !== 1 || !sel.main.empty) return null;
  const line = state.doc.lineAt(sel.main.head);
  if (line.text.trim() !== "") return null;
  if (contextAt(state.doc, line.from).zone !== "text") return null;
  if (inProps(state, line.number)) return null;
  if (askingHere(state)) return null;
  return line.from;
}

/** The lantern key with nothing selected on a line with text: the menu opens at the cursor (baseline 1.0). */
export function lanternKeyPlace(state: EditorState): number | null {
  const sel = state.selection;
  if (sel.ranges.length !== 1 || !sel.main.empty) return null;
  const head = sel.main.head, line = state.doc.lineAt(head);
  if (contextAt(state.doc, head).zone !== "text" || inProps(state, line.number) || askingHere(state)) return null;
  return head;
}

function inProps(state: EditorState, n: number): boolean {
  const doc = state.doc;
  if (doc.lines < 2 || doc.line(1).text !== "---") return false;
  for (let i = 2; i <= Math.min(doc.lines, 400); i++) { const t = doc.line(i).text; if (t === "---" || t === "...") return n <= i; }
  return true;
}

/**
 * The first-time line stands beside the lantern now: no other tip on this line. (Real-device test 12-26: a second
 * later the typing tip took the place of the lantern the line had just told you to click.)
 */
export const lanternSays = (state: EditorState): boolean => (state.field(shownField, false) ?? null) !== null && theHost?.taught() === false;

class LanternWidget extends WidgetType {
  constructor(readonly hint: boolean) { super(); }
  eq(o: LanternWidget) { return o.hint === this.hint; }
  toDOM(view: EditorView) {
    const wrap = createSpan({ cls: "tl-lantern", attr: { "aria-hidden": "true" } });
    const icon = wrap.createSpan({ cls: "tl-lantern-icon", attr: { title: T("问灯笼，或插入标题、待办、表格、公式…", "Ask the lantern, or insert a heading, to-do, table, formula…") } });
    lanternMark(icon);
    if (this.hint) wrap.createSpan({ cls: "tl-lantern-hint", text: T("点这里插入表格、公式或待办", "Click here to insert a table, formula or to-do") });
    wrap.addEventListener("mousedown", e => { e.preventDefault(); e.stopPropagation(); openLantern(view); });
    return wrap;
  }
  ignoreEvent() { return true; }
}

/** Open the menu at the cursor's empty line (the lantern key, or a click on the lantern). false = not a place for it. */
export function openLantern(view: EditorView, asked = false): boolean {
  const host = theHost;
  if (!host || !(asked ? host.can?.() ?? host.on() : host.on())) return false;
  const at = lanternPlace(view.state) ?? lanternKeyPlace(view.state);
  if (at === null) return false;
  // The empty line's tip goes, and none comes behind the menu (gray text to take, or an answer, stays)
  if (!view.state.facet(ghostShowing)) view.dispatch({ effects: clearEffect.of(null) });
  openMenu(view, at, {
    done: () => { if (!host.taught()) host.teach(); view.dispatch({ effects: showEffect.of(null) }); },
    command: id => host.command(id),
    trigger: () => host.trigger?.() ?? "",
  });
  return true;
}

export function lantern(host: LanternHost): Extension {
  theHost = host;
  const timer = ViewPlugin.fromClass(class {
    private t = 0;
    constructor(readonly view: EditorView) { this.plan(); }
    update(u: ViewUpdate) { if (u.docChanged || u.selectionSet || u.focusChanged || u.transactions.some(t => t.effects.some(e => e.is(switched)))) this.plan(); }
    plan() {
      window.clearTimeout(this.t);
      // Never in a table cell or a canvas card (real-device test 12-23: a cut-off 「点这里」 in an empty cell)
      if (!host.on() || this.view.composing || inSmallEditor(this.view) || lanternPlace(this.view.state) === null) return;
      this.t = window.setTimeout(() => {
        const v = this.view;
        if (!v.hasFocus || v.composing || suggestOpen() || !host.on()) return;
        const at = lanternPlace(v.state);
        if (at !== null && v.state.field(shownField) !== at) v.dispatch({ effects: showEffect.of(at) });
      }, LANTERN_REST);
    }
    destroy() { window.clearTimeout(this.t); }
  });
  const decos = EditorView.decorations.compute([shownField, ghostShowing, taskMarks], (state): DecorationSet => {
    const at = state.field(shownField);
    if (at === null || at > state.doc.length || state.facet(ghostShowing)) return Decoration.none;
    // A request was asked right here: its 灯痕 and its box stand on this line, no second lantern over them
    if (state.field(taskMarks, false)?.some(m => m.point && m.from === at)) return Decoration.none;
    return Decoration.set([Decoration.widget({ widget: new LanternWidget(!host.taught()), side: -1 }).range(at)]);
  });
  return [shownField, timer, decos];
}
