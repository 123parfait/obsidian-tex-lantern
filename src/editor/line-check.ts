// Broken lines in notes you did not just type: gray text with the fix when the cursor rests on such a line, and
// the "check this note" command that walks through them (Tab fixes, Esc skips to the next one).
// The checks themselves are in features/fix/line-check.ts; nothing is changed without Tab.
import { StateField } from "@codemirror/state";
import { EditorView, ViewPlugin, ViewUpdate } from "@codemirror/view";
import { Notice } from "obsidian";
import type { PluginContext } from "../plugin-context";
import type { Suggestion } from "../core";
import { mathContext } from "../core";
import { LineFix, lineProblem, noteProblems } from "../features/fix";
import { T } from "../i18n";
import { Ghost, setEffect, suggestOpen } from "./state";
import { mayTakeKey } from "./guard";

const PAUSE = 800;

const asSuggestion = (f: LineFix, head: number, id: string, moreZh = "", moreEn = ""): Suggestion =>
  ({ id: id + f.kind, from: f.from, to: f.to, pos: head, insert: f.insert, replace: true, math: false, hint: T(f.zh + moreZh, f.en + moreEn) });

/** Cursor resting on a broken line (moved there, not typing): offer the fix once per line. */
export function makeLineCheck(plugin: PluginContext, field: StateField<Ghost | null>) {
  return ViewPlugin.fromClass(class {
    timer: number | null = null;
    offered = new Set<string>();
    constructor(readonly view: EditorView) {}
    update(u: ViewUpdate) {
      if (this.timer !== null) { window.clearTimeout(this.timer); this.timer = null; }
      if (u.docChanged || !u.selectionSet || !plugin.settings.enabled || !plugin.settings.showHints) return;
      const st = u.state, head = st.selection.main.head;
      if (!st.selection.main.empty || st.doc.lineAt(head).number === u.startState.doc.lineAt(u.startState.selection.main.head).number) return;
      this.timer = window.setTimeout(() => {
        this.timer = null;
        const now = this.view.state;
        if (now.selection.main.head !== head || now.field(field, false) || suggestOpen() || !mayTakeKey(this.view)) return;
        const line = now.doc.lineAt(head);
        if (this.offered.has(line.text) || mathContext(now.doc.sliceString(0, line.from)).zone !== "text") return;
        const next = line.number < now.doc.lines ? now.doc.line(line.number + 1).text : null;
        const prev = line.number > 1 ? now.doc.line(line.number - 1).text : null;
        const f = lineProblem(line.text, line.from, next, prev);
        if (!f || f.from > head || (f.to < head && f.kind !== "table")) return;
        this.offered.add(line.text);
        const to = f.kind === "table" ? Math.max(f.to, head) : f.to;
        this.view.dispatch({ effects: setEffect.of({ items: [asSuggestion({ ...f, to }, head, "fix-line:")], index: 0 }) });
      }, PAUSE);
    }
    destroy() { if (this.timer !== null) window.clearTimeout(this.timer); }
  });
}

/** "Check this note": go to the next problem after the cursor and offer its fix. Returns false when none is left. */
export function checkNext(view: EditorView, fromStart = false): boolean {
  const st = view.state;
  const all = noteProblems(st.doc.toString());
  const head = st.selection.main.head;
  const f = all.find(p => fromStart || p.to > head);
  if (!f) {
    new Notice(all.length ? T("后面没有要改的了", "Nothing more to fix below") : T("这篇笔记没发现格式问题", "No formatting problems found in this note"), 4000);
    return false;
  }
  const left = all.length - all.indexOf(f) - 1;
  const moreZh = left ? `（Tab 修好，Esc 跳过；后面还有 ${left} 处）` : "（Tab 修好，Esc 跳过）";
  const moreEn = left ? ` (Tab fixes, Esc skips; ${left} more below)` : " (Tab fixes, Esc skips)";
  const end = st.doc.lineAt(f.from).to;
  view.dispatch({ selection: { anchor: end }, scrollIntoView: true });
  view.dispatch({ effects: setEffect.of({ items: [asSuggestion({ ...f, to: Math.max(f.to, end) }, end, "check:", moreZh, moreEn)], index: 0 }) });
  return true;
}
