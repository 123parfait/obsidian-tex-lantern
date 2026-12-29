// The window of 整理资料 (0.5.5, picture 6): while one document is read, then its card as it will be made, each line with
// the sentence it rests on. Nothing is written before 保存 (Enter). Closing the window loses nothing: only 停止 and 不要 do. Its buttons work as
// in every window of TeX Lantern (ui/button-keys.ts).
import { type App, Modal } from "obsidian";
import { T } from "../i18n";
import { isMarked } from "../papers/beside";
import { FIELDS, pageList, quotePage } from "../papers/card";
import type { Item, Quote } from "../papers/check";
import type { Result } from "../services/papers";
import { buttonKeys } from "./button-keys";
import { countLines, drawLines } from "./paper-lines";

/** What the window says now. */
export type PaperState =
  | { is: "reading"; say: string; /** Its card is being written: nothing to stop. */ saving?: true }
  | { is: "said"; say: string; /** Buttons under it, the first one is the usual one. */ acts: PaperAct[] }
  | { is: "ready"; r: Result; /** An older card is brought up to date. */ over: boolean; /** The card of what may be the same work ("" = none). */ like: string };
export interface PaperAct { text: string; run(): void }
export interface PaperActs {
  accept(): void;
  /** Read all of its pages instead (asks AI again). */
  all(): void;
  /** Ask once more. */
  again(): void;
  /** The window is gone (a click beside it, Esc, 「先去写」): what is being read goes on, what is ready waits, the light says so. */
  away(): void;
  /** Stopped, or not wanted: only by its button. */
  stop(): void;
  /** Open the document at this sentence (none = its first page). */
  see(at?: Quote): void;
}

export class PaperModal extends Modal {
  private going = false;
  constructor(app: App, private name: string, private state: PaperState, private acts: PaperActs) { super(app); }
  onOpen() { this.modalEl.addClass("tl-paper"); this.draw(); }
  onClose() { this.contentEl.empty(); if (!this.going) this.acts.away(); }
  show(state: PaperState) { this.state = state; if (this.containerEl.isConnected) this.draw(); }
  /** A button that ends the window. */
  private go(run: () => void) { this.going = true; this.close(); run(); }

  private draw() {
    const el = this.contentEl, s = this.state;
    el.empty();
    this.titleEl.setText(s.is === "ready" ? (s.over ? T("重新核对这张卡片", "Bring this card up to date") : T("新建 1 张卡片", "1 new card")) : T("整理资料", "Sort your sources"));
    if (s.is === "ready") { if (s.like) el.createDiv({ cls: "tl-many-like", text: T(`可能和「${s.like}」是同一篇，保存会另建一张卡片`, `May be the same work as “${s.like}”: saving makes another card`) }); this.card(el, s.r); return; }
    el.createDiv({ cls: "tl-paper-file", text: this.name });
    el.createDiv({ cls: "tl-paper-say" + (s.is === "reading" ? " is-busy" : ""), text: s.say });
    if (s.is === "reading") { if (!s.saving) this.buttons([{ text: T("先去写，好了叫我", "Go on writing, tell me when it is ready"), run: () => this.close() }, { text: T("停止", "Stop"), run: () => this.go(() => this.acts.stop()) }]); }
    else this.buttons(s.acts.map(a => ({ text: a.text, run: () => this.go(() => a.run()) })), true);
  }

  private card(el: HTMLElement, r: Result) {
    const lang = T("zh", "en") as "zh" | "en", f = FIELDS[lang], none = r.read.length ? T("读到的范围里没找到", "Not found in what was read") : T("没有能读的文字（多半是扫描版），先空着", "No text to read (probably a scan): left empty");
    const row = (k: string, cls = "") => { const d = el.createDiv({ cls: "tl-paper-row " + cls }); d.createDiv({ cls: "tl-paper-k", text: k }); return d.createDiv({ cls: "tl-paper-v" }); };
    const quote = (to: HTMLElement, q: Quote) => {
      const b = to.createEl("button", { cls: "tl-paper-quote", attr: { type: "button", "aria-label": T("翻到这一页", "Go to this page") } });
      b.createSpan({ cls: "tl-paper-page", text: quotePage(lang, q) });
      b.appendText(q.text);
      b.addEventListener("click", () => this.go(() => this.acts.see(q)));
    };
    const title = row(FIELDS[lang].source, r.lines ? "" : "is-new"), link = title.createEl("button", { cls: "tl-paper-link", text: r.title || this.name, attr: { type: "button" } }), by = [r.author, r.year, r.venue].filter(Boolean).join(" · ");
    link.addEventListener("click", () => this.go(() => this.acts.see()));
    if (by) title.createDiv({ cls: "tl-paper-sub", text: by });
    // (AI may have missed them: that is no word on the paper)
    const noLimits = r.read.length ? T("这次没有整理出来，不等于论文里没有", "None were picked out this time; the document may still name some") : none;
    const items = (k: string, all: readonly Item[]) => { const v = row(k, all.length ? "is-new" : ""); for (const x of all) { v.createDiv({ text: x.say }); for (const q of x.quotes) quote(v, q); } if (!all.length) v.createDiv({ cls: "tl-paper-none", text: k === f.limits ? noLimits : none }); };
    const lines = r.lines;
    if (lines) { el.prepend(countLines(lines)); for (const p of ["finding", "data", "about", "question", "method", "limits"] as const) lines[p].length ? drawLines(row(f[p], lines[p].some(x => x.is === "new" && !x.off) ? "is-new" : ""), lines[p], quote, () => this.draw()) : p !== "about" && items(f[p], []); } else {
      items(f.finding, r.finding.say ? [r.finding] : []);
      items(f.data, r.data);
      if (r.about.say) items(f.about, [r.about]);
      for (const p of ["question", "method", "limits"] as const) items(f[p], r[p].say ? [r[p]] : []);
      // 研究流程 goes into the text of a new card, as a drawing Obsidian makes itself: here its steps, each with its sentence
      if (r.flow.length) items(T("研究流程（AI 整理）", "How the work went (arranged by AI)"), r.flow.map((x, i) => ({ ...x, say: `${i + 1}. ${x.say}` })));
    }
    // What the plugin found in the text of the document itself
    const o = r.outline, figs = o?.figures.filter(x => x.kind === "fig").length ?? 0, tables = (o?.figures.length ?? 0) - figs;
    if (o?.sections.length) row(f.outline, r.lines ? "" : "is-new").createDiv({ text: T(`${o.sections.length} 个部分：${o.sections.filter(x => x.level === 1).map(x => x.name).join("、")}`, `${o.sections.length} parts: ${o.sections.filter(x => x.level === 1).map(x => x.name).join(", ")}`) });
    if (o?.figures.length) row(f.figures, r.lines ? "" : "is-new").createDiv({ text: [figs ? T(`${figs} 张图`, `${figs} figure${figs > 1 ? "s" : ""}`) : "", tables ? T(`${tables} 张表`, `${tables} table${tables > 1 ? "s" : ""}`) : ""].filter(Boolean).join(" · ") + T("，标题和页码照论文里的写", ", captions and pages as printed") });
    if (r.keywords.length) row(f.keywords, r.lines ? "" : "is-new").createDiv({ text: r.keywords.join(T("、", ", ")) });
    row(FIELDS[lang].use).createDiv({ cls: "tl-paper-none", text: T("留给你写", "yours to write") });
    if (r.topic) { const topic = row(T("主题", "Topic"), r.lines ? "" : "is-new"); topic.createSpan({ cls: "tl-paper-tag", text: r.topic }); if (r.newTopic) topic.createSpan({ cls: "tl-paper-sub", text: T("新的主题", "new") }); }

    const foot = el.createDiv({ cls: "tl-paper-foot" });
    if (r.read.length) foot.createSpan({ text: r.blank ? T(`读了全部文字，共 ${r.count} 页，其中 ${r.blank} 页没有文字`, `All of its text was read: ${r.count} pages, ${r.blank} of them without text`) : r.all ? T(`读了全文，共 ${r.count} 页`, `All ${r.count} pages were read`) : T(`读了第 ${pageList(r.read)} 页里的有关段落，共 ${r.count} 页`, `The parts that matter of page ${pageList(r.read)}, of ${r.count}, were read`) });
    if ([r.finding, r.about, r.question, r.method, r.limits, ...r.data, ...r.flow].some(x => isMarked(x.say))) foot.createSpan({ text: T("〔第 3 页〕这样的标记：这个数在那一页，不在下面引的句子里；〔待查〕：读到的原文里没有找到", "A mark like 〔p. 3〕: the number stands on that page, not in the sentences quoted; 〔unverified〕: not found in what was read") });
    const more = (text: string, run: () => void) => { const b = foot.createEl("button", { cls: "tl-paper-more", text, attr: { type: "button" } }); b.addEventListener("click", run); };
    if (r.read.length && !r.all && !r.blank) more(T("读全文", "Read all of it"), () => this.acts.all());
    if (r.read.length && !r.finding.say) more(T("再试一次", "Try again"), () => this.acts.again());
    this.buttons([{ text: T("保存", "Save"), run: () => this.acts.accept() }, { text: T("不要", "Leave it"), run: () => this.go(() => this.acts.stop()) }], true);
  }

  private buttons(list: PaperAct[], first = false) {
    const row = this.contentEl.createDiv({ cls: "modal-button-container" });
    buttonKeys(row);
    const all = list.map((a, i) => {
      const b = row.createEl("button", { cls: first && !i ? "mod-cta" : "", text: a.text, attr: { type: "button" } });
      // A key still held down from before never presses a button here
      b.addEventListener("keydown", e => { if (e.repeat && (e.key === "Enter" || e.key === " ")) e.preventDefault(); });
      b.addEventListener("click", () => a.run());
      return b;
    });
    if (first) window.setTimeout(() => all[0]?.focus(), 0); else window.setTimeout(() => this.modalEl.focus(), 0);
  }
}
