// 整理格式 (user, 12-22): what tidying would change in the selected text (or the paragraph at the cursor), shown first:
// a short list and the text as it would be. 整理 writes it (one undo); 取消 changes nothing. Local only: no AI.
import type { EditorView } from "@codemirror/view";
import { App, Modal, Notice } from "obsidian";
import { tidyMarkdown, tidyWords } from "../core";
import { T } from "../i18n";

/** The paragraph around `pos` (between blank lines): what is tidied when nothing is selected. */
export function paragraphAt(view: EditorView, pos: number): { from: number; to: number } {
  const doc = view.state.doc;
  let a = doc.lineAt(pos), b = a;
  while (a.number > 1 && doc.line(a.number - 1).text.trim()) a = doc.line(a.number - 1);
  while (b.number < doc.lines && doc.line(b.number + 1).text.trim()) b = doc.line(b.number + 1);
  return { from: a.from, to: b.to };
}

/** Opens the preview for [from, to) of the note (says so when there is nothing to tidy). */
export function openTidy(app: App, view: EditorView, from: number, to: number) {
  const before = view.state.sliceDoc(from, to), r = tidyMarkdown(before);
  if (!r.fixes.length) { new Notice(T("格式已经是 Markdown 了，没有要整理的", "Already Markdown: nothing to tidy")); return; }
  new TidyModal(app, r, () => {
    if (view.state.sliceDoc(from, to) !== before) { new Notice(T("这段文字刚改过：请重新选中再整理", "The text changed meanwhile: select it again")); return; }
    view.dispatch({ changes: { from, to, insert: r.text }, selection: { anchor: from, head: from + r.text.length }, userEvent: "input.tidy", scrollIntoView: true });
    view.focus();
  }).open();
}

class TidyModal extends Modal {
  constructor(app: App, private r: ReturnType<typeof tidyMarkdown>, private ok: () => void) { super(app); }
  onOpen() {
    const el = this.contentEl;
    el.empty();
    this.titleEl.setText(T("整理格式", "Tidy the format"));
    el.createEl("p", { cls: "tl-tidy-sub", text: T("只改格式，文字一个不动 · 一次撤销 · 不调用 AI", "Only the form changes, not a word · one undo · no AI") });
    const list = el.createEl("ul", { cls: "tl-tidy-list" });
    for (const f of this.r.fixes) list.createEl("li", { text: T(tidyWords(f, true), tidyWords(f, false)) });
    el.createEl("pre", { cls: "tl-tidy-text", text: this.r.text });
    const row = el.createDiv({ cls: "modal-button-container" });
    row.createEl("button", { text: T("取消", "Cancel") }).addEventListener("click", () => this.close());
    const go = row.createEl("button", { cls: "mod-cta", text: T("整理", "Tidy") });
    go.addEventListener("click", () => { this.close(); this.ok(); });
    window.setTimeout(() => go.focus(), 0);
    this.scope.register([], "Enter", e => { e.preventDefault(); this.close(); this.ok(); return false; });
  }
  onClose() { this.contentEl.empty(); }
}
