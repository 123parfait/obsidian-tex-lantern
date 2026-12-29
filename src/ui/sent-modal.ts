// 发送预览 (spec v0.9 T2): what would go to AI if you sent now, so nothing leaves unseen. First what a person reads:
// the question, which part of the note goes along, what is said about the note, to which AI, how long it is. The
// exact text (the prompt, in English) is folded under that. Read only; closing it changes nothing.
import { App, Modal } from "obsidian";
import { T } from "../i18n";

export type SentView = { prompt: string; ai: string; /** The question as you wrote it. */ question?: string; /** "这一段 · 120 字" */ ref?: string; /** "📄 标题 › 小节 · 🏷 #tag" */ about?: string; /** The selected text it is about: "「…」 · 300 字". */ selected?: string; /** Passages of other notes that go too. */ parts?: string[]; /** Cards of papers that go too. */ cards?: string[]; /** What is searched once it is sent, and goes along then. */ also?: string } | { why: string };

/** "参考：这一段 · 120 字" / "笔记范围：…" / "Sends: …" → "这一段 · 120 字". */
export const refBare = (label: string) => label.replace(/^(参考|会读|笔记范围)：/, "").replace(/^(Sends|Reads|Notes): /, "");
/** "会带上：📄 …" → "📄 …" (the discussion part dropped: the summary says it apart). */
export const aboutBare = (line: string) => line.split(" · ").filter(p => !p.startsWith("↳")).join(" · ").replace(/^会带上：/, "").replace(/^Sends along: /, "");

export class SentModal extends Modal {
  constructor(app: App, private sent: SentView, private back?: () => void) { super(app); }

  onOpen() {
    const el = this.contentEl;
    el.empty();
    this.titleEl.setText(T("发送预览", "What would be sent"));
    if ("why" in this.sent) { el.createEl("p", { cls: "tl-sent-why", text: this.sent.why }); return; }
    const v = this.sent;
    const rows = el.createDiv({ cls: "tl-sent-rows" });
    const row = (k: string, val: string, cls = "") => { rows.createSpan({ cls: "tl-sent-k", text: k }); rows.createSpan({ cls: "tl-sent-v" + cls, text: val }); };
    if (v.question !== undefined) row(T("问题", "Question"), v.question || "…", " is-q");
    if (v.selected) row(T("选中的", "Selected"), v.selected);
    row(T("笔记范围", "Notes"), v.ref || (v.selected ? T("没有别的内容", "Nothing else") : T("只有你的问题", "Only your question")));
    if (v.parts?.length) row(T("其他笔记", "Other notes"), v.parts.join("\n"), " is-parts");
    if (v.cards?.length) row(T("资料卡片", "Source cards"), v.cards.join("\n"), " is-parts");
    if (v.also) row(T("资料范围", "Sources"), v.also);
    if (v.about) row(T("笔记信息", "About the note"), v.about);
    row(T("发给", "Goes to"), T(`${v.ai} · 共 ${v.prompt.length} 字`, `${v.ai} · ${v.prompt.length} characters`));
    el.createEl("p", { cls: "tl-sent-about", text: T("笔记里别的内容不会发出去；本地能懂的问题不发；粘贴的图片另附。", "Nothing else from your notes is sent; questions known locally are not sent; pasted pictures go separately.") });
    const more = el.createEl("details", { cls: "tl-sent-more" });
    more.createEl("summary", { text: T("完整原文（发给 AI 的提示词）", "The exact text (the prompt sent to AI)") });
    more.createEl("pre", { cls: "tl-sent-text", text: v.prompt });
  }

  onClose() { this.contentEl.empty(); this.back?.(); }
}
