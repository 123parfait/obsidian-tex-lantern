// Asked before a discussion is deleted, from anywhere (editor/talk-remove.ts): only the record of the discussion goes,
// what stands in the note stays as it is. 取消 has the keys, so an Enter pressed out of habit deletes nothing.
import { type App, Modal } from "obsidian";
import { T } from "../i18n";
import { buttonKeys } from "./button-keys";

export interface RemoveWhat {
  /** What was asked first. */
  request: string;
  rounds: number;
  /** AI is answering in it: that stops. */
  busy: boolean;
  /** Records of what it wrote into notes (AI 痕迹): they stay unless you tick the box. */
  traces: number;
}

export class RemoveModal extends Modal {
  private gone = false;
  constructor(app: App, private w: RemoveWhat, private remove: (withTraces: boolean) => void, private done: (gone: boolean) => void) { super(app); }

  onOpen() {
    const el = this.contentEl, w = this.w;
    el.empty();
    this.titleEl.setText(T("删除这个讨论？", "Delete this discussion?"));
    const asked = w.request.replace(/\s+/g, " ").trim(), short = asked.length > 60 ? asked.slice(0, 60) + "…" : asked;
    el.createEl("p", { cls: "tl-remove-what", text: (short ? T(`「${short}」`, `“${short}”`) : T("（没写问题）", "(no question)")) + (w.rounds > 1 ? T(` · ${w.rounds} 轮`, ` · ${w.rounds} rounds`) : "") });
    el.createEl("p", { cls: "tl-remove-say", text: T("只删讨论记录，删了找不回来。笔记里的文字一个字都不动，包括已经插入的回答。", "Only the record of the discussion goes, and it cannot be brought back. Your note is not changed, not even the answers already put into it.")
      + (w.busy ? T("AI 正在回答，会一起停下。", " AI is still answering: that stops too.") : "") });
    let traces = false;
    if (w.traces) {
      const l = el.createEl("label", { cls: "tl-remove-traces" }), box = l.createEl("input", { attr: { type: "checkbox" } });
      box.addEventListener("change", () => { traces = box.checked; });
      l.appendText(T(`同时删除它留下的 AI 痕迹（${w.traces} 处）`, `Also delete the AI traces it left (${w.traces})`));
    }
    const row = el.createDiv({ cls: "modal-button-container" });
    buttonKeys(row);
    const go = row.createEl("button", { cls: "mod-warning", text: T("删除", "Delete"), attr: { type: "button" } });
    go.addEventListener("click", () => { this.gone = true; this.remove(traces); this.close(); });
    const no = row.createEl("button", { text: T("取消", "Cancel"), attr: { type: "button" } });
    no.addEventListener("click", () => this.close());
    window.setTimeout(() => no.focus(), 0);
  }
  onClose() { this.contentEl.empty(); this.done(this.gone); }
}
