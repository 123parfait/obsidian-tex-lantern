// 「整理资料…」 (0.5.5, the user's own words): choose one PDF or many, anywhere on this computer. Nothing is read before
// you chose, nothing is copied into the vault.
import { type App, Modal } from "obsidian";
import { T } from "../i18n";
import { backButton } from "./back-button";
import { buttonKeys } from "./button-keys";
import type { QuotaLine } from "./quota-line";

export interface CollectActs { /** Why it is open again ("" = you opened it). */ say?: string; pick: () => void; /** What was begun last time and is not done yet. */ last?: { say: string; run: () => void } | null; table?: (() => void) | null; /** The menu it was opened from. */ back?: (() => void) | null; /** What is left at the AI in use. */ quota?: QuotaLine }

export class CollectModal extends Modal {
  private quiet: (() => void) | undefined;
  constructor(app: App, private acts: CollectActs) { super(app); }
  onOpen() {
    this.modalEl.addClass("tl-paper");
    this.titleEl.setText(T("整理资料", "Sort your sources"));
    const back = this.acts.back;
    if (back) backButton(this.titleEl, () => { this.close(); back(); });
    if (this.acts.say) this.contentEl.createDiv({ cls: "tl-paper-say", text: this.acts.say });
    this.contentEl.createDiv({ cls: "tl-paper-say", text: T("选择一份或多份 PDF，整理成带有原文依据的资料卡片。", "Choose one or more PDFs. Each becomes a card that quotes the sentences it rests on.") });
    this.contentEl.createDiv({ cls: "tl-paper-sub", text: T("放在电脑哪里都行，不会复制进笔记库，也不会改动。", "They can be anywhere on this computer. They are not copied into the vault and never changed.") });
    this.quiet = this.acts.quota?.(this.contentEl);
    const row = this.contentEl.createDiv({ cls: "modal-button-container" }), { pick, last, table } = this.acts;
    buttonKeys(row);
    const button = (text: string, cls: string, run: () => void) => { const b = row.createEl("button", { text, cls, attr: { type: "button" } }); b.addEventListener("click", () => { this.close(); run(); }); return b; };
    const first = button(T("选择 PDF…", "Choose PDFs…"), "mod-cta", pick);
    if (last) button(last.say, "", last.run);
    if (table) button(T("打开资料表", "Open the table"), "", table);
    window.setTimeout(() => first.focus(), 0);
  }
  onClose() { this.quiet?.(); this.contentEl.empty(); }
}
