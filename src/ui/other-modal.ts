// A number of the answer is not in the sentence AI quoted for it, but somewhere else (user 12-26): said before anything
// is written (services/fresh-gate.ts). 先不写 has the focus; Esc is the same.
import { type App, Modal } from "obsidian";
import { otherWords } from "../editor/source-rows";
import { T } from "../i18n";
import { buttonKeys } from "./button-keys";
import type { OtherAsk } from "../services/fresh-gate";

export class OtherModal extends Modal {
  private done = false;
  constructor(app: App, private a: OtherAsk) { super(app); }

  onOpen() {
    const el = this.contentEl;
    el.empty();
    this.titleEl.setText(T("有个数字和引用的原文对不上", "A number does not match the sentence quoted for it"));
    el.createEl("p", { cls: "tl-stale-sub", text: T("还没有写进笔记，请先看一眼。", "Nothing was put into the note yet. Have a look first.") });
    const list = el.createDiv({ cls: "tl-stale-list" });
    for (const s of otherWords(this.a.r, this.a.text)) list.createDiv({ cls: "tl-numbers-row", text: s });
    const buttons = el.createDiv({ cls: "modal-button-container" });
    buttonKeys(buttons);
    // A key still held down from before (Tab, Enter) never presses a button here
    const button = (text: string, cls: string, run: () => void) => {
      const b = buttons.createEl("button", { cls, text, attr: { type: "button" } });
      b.addEventListener("keydown", e => { if (e.repeat && (e.key === "Enter" || e.key === " ")) e.preventDefault(); });
      b.addEventListener("click", run);
      return b;
    };
    button(T("照样写进去", "Put it in anyway"), "", () => { this.done = true; this.close(); this.a.anyway(); });
    const no = button(T("先不写", "Not now"), "mod-cta", () => this.close());
    window.setTimeout(() => no.focus(), 0);
  }
  onClose() { this.contentEl.empty(); if (!this.done) this.a.back(); }
}
