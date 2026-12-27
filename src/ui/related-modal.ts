// Stage 3 S8: the notes that may belong with a discussion, found on this computer (context/related.ts). You choose
// one; it becomes a card on the next question like any note you add (📎), and goes only when you send.
import { App, SuggestModal } from "obsidian";
import type { Related } from "../context/related";
import { T } from "../i18n";

export class RelatedModal extends SuggestModal<Related> {
  constructor(app: App, private rows: Related[] | Promise<Related[]>, private chosen: (r: Related) => void) {
    super(app);
    this.setPlaceholder(T("相关笔记（只在本机查找）· 输入可筛选", "Related notes (found on this computer) · type to filter"));
    this.setInstructions([
      { command: T("怎么找的", "How"), purpose: T("看链接、标签、标题、小标题、问题里的词和公式，不用 AI，不花钱", "by links, tags, titles, headings, the words and formulas of the question: no AI, no cost") },
      { command: T("选中后", "Chosen"), purpose: T("加到这次追问，发送时才一起发", "added to this question: it goes only when you send") },
    ]);
    this.emptyStateText = T("没找到相关的笔记。可以点回形针，用「库里的笔记…」自己选。", "No related notes found. Choose one yourself with the paperclip, “A note of the vault…”.");
    if (rows instanceof Promise) void rows.then(r => { this.rows = r; this.inputEl.dispatchEvent(new Event("input")); });
  }
  getSuggestions(query: string): Related[] {
    if (this.rows instanceof Promise) return [];
    const q = query.trim().toLowerCase();
    return q ? this.rows.filter(r => r.name.toLowerCase().includes(q) || r.path.toLowerCase().includes(q)) : this.rows;
  }
  renderSuggestion(r: Related, el: HTMLElement) {
    el.addClass("tl-related-row");
    el.createDiv({ cls: "tl-related-name", text: r.name });
    el.createDiv({ cls: "tl-related-why", text: r.why.join(" · ") });
    if (r.path.includes("/")) el.createDiv({ cls: "tl-related-path", text: r.path.replace(/\/[^/]*$/, "") });
  }
  onChooseSuggestion(r: Related) { this.chosen(r); }
}
