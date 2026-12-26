// 整理旧版请求 (command palette, stage 3 S6): request lines left by versions before 0.5.3 in this note are listed first
// and nothing changes until you say so. Each ticked line is tidied as chosen on its row: one with a discussion becomes
// that discussion at the same place; one with only its question keeps the question as text (only the signs go), or
// goes if you choose so. One that may not be a request is not ticked. Nothing is sent to AI; one Ctrl+Z gives the
// text back. Never on its own, never for the whole vault at once.
import { App, Modal, Notice, Setting } from "obsidian";
import type { EditorView } from "@codemirror/view";
import { T } from "../i18n";
import type { OldDo, OldLine, OldTools } from "../services/old-lines";

const sign = (r: OldLine) => (r.deep ? ";;;" : ";;");
const DO_WORDS: Record<OldDo, () => string> = {
  talk: () => T("转为讨论", "Make it a discussion"),
  strip: () => T("去掉分号，保留问题", "Keep the question, drop the signs"),
  cut: () => T("删除整行", "Remove the line"),
};

export class OldRequestsModal extends Modal {
  private found: OldLine[];
  /** Line → what is done with it (left out = left as it is). */
  private chosen = new Map<number, OldDo>();
  private how = new Map<number, OldDo>();
  private deps: OldTools["deps"];
  /** tools = services/old-lines.ts oldTools(): finding and tidying the lines, with the plugin's discussions. */
  constructor(app: App, private view: EditorView, private trigger: string, private tools: OldTools) {
    super(app);
    this.deps = tools.deps;
    this.found = tools.linesIn(view, trigger, this.deps);
    for (const r of this.found) {
      this.how.set(r.line, tools.defaultDo(r) ?? (r.task !== undefined || r.key ? "talk" : "strip"));
      const d = tools.defaultDo(r);
      if (d) this.chosen.set(r.line, d);
    }
  }

  onOpen() {
    const el = this.contentEl;
    el.empty();
    this.titleEl.setText(T("整理旧版请求", "Tidy up old requests"));
    if (!this.found.length) {
      el.createEl("p", { text: T("这篇笔记里没有旧版本留下的请求。", "No requests left by older versions in this note.") });
      return;
    }
    el.createEl("p", { cls: "tl-old-about", text: T(`在这篇笔记中发现 ${this.found.length} 条可能的旧版请求。`, `Found ${this.found.length} possible ${this.found.length === 1 ? "request" : "requests"} from older versions in this note.`) });
    const list = el.createDiv({ cls: "tl-old-list" });
    for (const r of this.found) {
      const row = list.createDiv({ cls: "tl-old-row" });
      const box = row.createEl("input", { attr: { type: "checkbox", "aria-label": T("整理这一条", "Tidy this one") } });
      box.checked = this.chosen.has(r.line);
      const text = row.createDiv({ cls: "tl-old-text" });
      text.createSpan({ cls: "tl-old-req", text: `${sign(r)} ${r.request}` });
      const about = text.createDiv({ cls: "tl-old-keep" });
      about.setText([T(`第 ${r.line} 行`, `line ${r.line}`),
        r.task !== undefined || r.key ? T(`有 ${r.rounds} 轮讨论`, `${r.rounds} ${r.rounds === 1 ? "round" : "rounds"} of discussion`) : T("只有问题，没有回答", "only the question, no answer"),
        ...(r.before ? [T(`前面的「${cut(r.before)}」保留`, `“${cut(r.before)}” before it stays`)] : [])].join(" · "));
      if (r.unsure) row.createSpan({ cls: "tl-old-unsure", text: T("无法确定", "Not sure") });
      const pick = row.createEl("select", { cls: "dropdown tl-old-do", attr: { "aria-label": T("怎么整理", "How to tidy it") } });
      const options: OldDo[] = r.task !== undefined || r.key ? ["talk", "strip", "cut"] : ["strip", "cut"];
      for (const o of options) pick.createEl("option", { text: DO_WORDS[o](), attr: { value: o } });
      pick.value = this.how.get(r.line)!;
      const sync = () => { pick.disabled = !box.checked; if (box.checked) this.chosen.set(r.line, this.how.get(r.line)!); else this.chosen.delete(r.line); go(); };
      box.addEventListener("change", sync);
      pick.addEventListener("change", () => { this.how.set(r.line, pick.value as OldDo); sync(); });
      pick.disabled = !box.checked;
    }
    el.createEl("p", { cls: "tl-old-foot", text: T("有讨论的会保存到讨论记录里，并从正文移除；只有问题的默认只去掉分号，问题留在正文。不会发送给 AI，可以撤销（Ctrl+Z）。没勾选的保持原样。",
      "Ones with a discussion are kept in your discussions and leave the note; ones with only a question keep it as your text (only the signs go). Nothing is sent to AI, and it can be undone (Ctrl+Z). Unticked ones stay as they are.") });
    let button: { setButtonText(t: string): unknown; setDisabled(d: boolean): unknown } | null = null;
    const go = () => { const n = this.chosen.size; button?.setButtonText(T(`整理 ${n} 条请求`, `Tidy ${n} ${n === 1 ? "request" : "requests"}`)); button?.setDisabled(n === 0); };
    new Setting(el)
      .addButton(b => b.setButtonText(T("复制这些问题", "Copy these questions")).onClick(() => {
        const text = this.found.filter(r => this.chosen.has(r.line)).map(r => r.request).join("\n");
        void navigator.clipboard?.writeText(text).then(() => new Notice(T("已复制，可以贴到任何地方留着", "Copied: paste them anywhere to keep them")));
      }))
      .addButton(b => b.setButtonText(T("取消", "Cancel")).onClick(() => this.close()))
      .addButton(b => { button = b; b.setCta().onClick(() => this.tidy()); });
    go();
  }

  private tidy() {
    // The note may have changed meanwhile: read it again, and touch only lines that are still the same
    const same = (a: OldLine, b: OldLine) => a.line === b.line && a.request === b.request && a.before === b.before;
    const now = this.tools.linesIn(this.view, this.trigger, this.deps);
    const go = this.found.filter(r => this.chosen.has(r.line)).flatMap(p => {
      const line = now.find(r => same(p, r));
      return line ? [{ line, how: this.chosen.get(p.line)! }] : [];
    });
    const r = this.tools.tidy(this.view, go, this.deps);
    new Notice(!r ? T("没整理成：正文和讨论记录都没动", "Not tidied: your note and discussions are untouched")
      : r.talks ? T(`整理了 ${r.done} 条旧请求，${r.talks} 段讨论留在原处（行尾的小灯笼）· Ctrl+Z 恢复文字`, `Tidied ${r.done} old requests; ${r.talks} discussions stay where they were (the small lantern at the line end) · Ctrl+Z brings the text back`)
      : T(`整理了 ${r.done} 条旧请求 · Ctrl+Z 恢复`, `Tidied ${r.done} old requests · Ctrl+Z brings them back`));
    this.close();
  }

  onClose() { this.contentEl.empty(); }
}

const cut = (s: string) => (s.length > 16 ? s.slice(0, 16) + "…" : s);
