// Asked right before an answer goes into a note, when a sentence it rests on was changed since (user 12-26): 按新内容重算
// asks AI again, 仍插入旧答案 puts it in as it is, Esc does neither. Nothing was written yet, and nothing is asked of AI
// before you press the button.
import { type App, Modal } from "obsidian";
import { quoteToRead } from "../context/plain-note";
import { T } from "../i18n";
import { buttonKeys } from "./button-keys";
import type { StaleAsk } from "../services/fresh-gate";

/** At most this many sentences are shown. */
const SHOWN = 3;

export class StaleModal extends Modal {
  private done = false;
  constructor(app: App, private a: StaleAsk) { super(app); }
  private go(run: () => void) { this.done = true; this.close(); run(); }

  onOpen() {
    const el = this.contentEl, a = this.a;
    el.empty();
    this.titleEl.setText(T("原文改过了", "The note was changed"));
    el.createEl("p", { cls: "tl-stale-sub", text: T("这个答案用的是改之前的内容，还没有写进笔记。", "This answer rests on the text as it was before. Nothing was put into the note yet.") });
    const list = el.createDiv({ cls: "tl-stale-list" });
    for (const { source: s, is } of a.changed.slice(0, SHOWN)) {
      const row = list.createEl("button", { cls: "tl-stale-row", attr: { type: "button", "aria-label": T("去看原文", "Go to the note") } });
      row.createSpan({ cls: "tl-src-name", text: `《${s.name}》` + (s.heading ? `› ${s.heading}` : "") });
      row.createSpan({ cls: "tl-stale-q", text: is === "gone" ? T("这篇笔记已经不在了，当时写的是：", "This note does not exist any more; it said: ") : T("当时写的是：", "It said: ") });
      row.appendText(quoteToRead(s.quote));
      row.addEventListener("click", () => this.go(() => a.open(s)));
    }
    if (a.changed.length > SHOWN) list.createDiv({ cls: "tl-stale-more", text: T(`还有 ${a.changed.length - SHOWN} 句也改过`, `${a.changed.length - SHOWN} more were changed`) });
    const row = el.createDiv({ cls: "modal-button-container" });
    buttonKeys(row);
    // A key still held down from before (Tab, Enter) never presses a button here
    const button = (text: string, cls: string, run: () => void) => {
      const b = row.createEl("button", { cls, text, attr: { type: "button" } });
      b.addEventListener("keydown", e => { if (e.repeat && (e.key === "Enter" || e.key === " ")) e.preventDefault(); });
      b.addEventListener("click", () => this.go(run));
      return b;
    };
    const old = button(T("仍插入旧答案", "Put the old answer in"), "", () => a.anyway());
    const first = a.redo ? button(T("按新内容重算", "Ask again on the new text"), "mod-cta", () => a.redo?.()) : old;
    if (a.redo) el.createEl("p", { cls: "tl-stale-note", text: T("重算会再用一次 AI。Esc 先不插入。", "Asking again uses AI once more. Esc: neither for now.") });
    window.setTimeout(() => first.focus(), 0);
  }
  onClose() { this.contentEl.empty(); if (!this.done) this.a.back(); }
}
