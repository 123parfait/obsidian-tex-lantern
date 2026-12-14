// Broken lines in notes you did not just type: gray text with the fix when the cursor rests on such a line, and
// the "check this note" command that walks through them (Tab fixes, Esc skips to the next one).
// The checks themselves are in features/fix/line-check.ts; nothing is changed without Tab.
import { StateField, Text } from "@codemirror/state";
import { EditorView, ViewPlugin, ViewUpdate } from "@codemirror/view";
import { Notice } from "obsidian";
import type { SettingsCtx } from "../plugin-context";
import type { Suggestion } from "../core";
import { contextAt } from "../core";
import { LineFix, lineProblem, noteProblems } from "../features/fix";
import { T } from "../i18n";
import { Ghost, setEffect, suggestOpen } from "./state";
import { mayTakeKey } from "./guard";

const PAUSE = 800;

const asSuggestion = (f: LineFix, head: number, id: string, moreZh = "", moreEn = ""): Suggestion =>
  ({ id: id + f.kind, from: f.from, to: f.to, pos: head, insert: f.insert, replace: true, math: false, hint: T(f.zh + moreZh, f.en + moreEn) });

/** Cursor resting on a broken line (moved there, not typing): offer the fix once per line. */
export function makeLineCheck(plugin: SettingsCtx, field: StateField<Ghost | null>) {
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
        if (this.offered.has(line.text) || contextAt(now.doc, line.from).zone !== "text") return;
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

/** Problems found in a version of a note, from a position on (Esc to skip moves forward in the same version: reused). */
const found = new WeakMap<Text, { after: number; list: LineFix[] }>();
function problemsAfter(doc: Text, after: number): LineFix[] {
  const c = found.get(doc);
  if (c && c.after <= after) return c.list.filter(p => p.to > after);
  // After a fix (a new version), only the rest of the note is checked again
  const list = noteProblems(doc.toString(), after);
  found.set(doc, { after, list });
  return list;
}

/** "Check this note": go to the next problem after the cursor and offer its fix. Returns false when none is left. */
export function checkNext(view: EditorView, fromStart = false): boolean {
  const st = view.state;
  const head = st.selection.main.head;
  const all = problemsAfter(st.doc, fromStart ? -1 : head);
  const f = all[0];
  if (!f) {
    new Notice(fromStart ? T("这篇笔记没发现格式问题", "No formatting problems found in this note") : T("后面没有要改的了", "Nothing more to fix below"), 4000);
    return false;
  }
  const left = all.length - 1;
  const moreZh = left ? `（Tab 修好，Esc 跳过；后面还有 ${left} 处）` : "（Tab 修好，Esc 跳过）";
  const moreEn = left ? ` (Tab fixes, Esc skips; ${left} more below)` : " (Tab fixes, Esc skips)";
  const end = st.doc.lineAt(f.from).to;
  view.dispatch({ selection: { anchor: end }, scrollIntoView: true });
  view.dispatch({ effects: setEffect.of({ items: [asSuggestion({ ...f, to: Math.max(f.to, end) }, end, "check:", moreZh, moreEn)], index: 0 }) });
  return true;
}
