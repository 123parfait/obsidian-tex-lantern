// The window for many documents at once (0.5.5, picture of 12-27): what there is and about what it takes, how far it is,
// and the list of what is ready, ticked, before any card is made. ↑ ↓ go through the list, Space ticks, Enter saves, Esc
// closes: what is ready stays on this device and is there again next time.
import { type App, Menu, Modal } from "obsidian";
import { T } from "../i18n";
import { quotePage } from "../papers/card";
import type { Quote } from "../papers/check";
import type { Count } from "../papers/many";
import type { Row } from "../services/papers-many";
import { backButton } from "./back-button";
import { buttonKeys } from "./button-keys";
import type { QuotaLine } from "./quota-line";

export interface ManyAct { text: string; run(): void; /** Stays open while it runs. */ stay?: boolean; /** More than one way to do it: asked in a small menu. */ menu?: { text: string; run: () => void }[] }
export type ManyState =
  | { is: "busy"; say: string; done: number; of: number; now: string[]; acts: ManyAct[] }
  | { is: "plan"; c: Count; /** So many can be read now. */ can: number; /** What each choice takes. */ takes: { text: string; takes: string }[]; /** Lines under the numbers. */ notes: string[]; failed: { path: string; why: string }[]; acts: ManyAct[] }
  | { is: "list"; rows: Row[]; /** What you ticked (yours to change here). */ ticked: Set<string>; left: number; failed: number; acts: ManyAct[]; accept(): void; see(r: Row, at: Quote): void }
  | { is: "said"; say: string; acts: ManyAct[] };

const nameOf = (path: string) => path.split(/[\\/]/).pop() ?? path;
const count = (n: number) => T(`${n} 份`, String(n));

export class ManyModal extends Modal {
  private quiet: (() => void) | undefined;
  /** back = the window it was chosen in, quota = the line that says what is left at the AI. */
  constructor(app: App, private name: string, private state: ManyState, private closed: () => void, private more: { back?: (() => void) | undefined; quota?: QuotaLine | undefined } = {}) { super(app); }
  onOpen() { this.modalEl.addClass("tl-paper", "tl-many"); this.draw(); }
  onClose() { this.quiet?.(); this.contentEl.empty(); this.closed(); }
  show(state: ManyState) { this.state = state; if (this.containerEl.isConnected) this.draw(); }

  private draw() {
    const el = this.contentEl, s = this.state;
    this.quiet?.(); this.quiet = undefined;
    el.empty();
    this.titleEl.setText(s.is === "list" ? T(`整理好 ${s.rows.length} 份`, `${s.rows.length} ready`) + (s.left ? T(`，还剩 ${s.left} 份`, `, ${s.left} left`) : "") + (s.failed ? T(`，${s.failed} 份没成`, `, ${s.failed} failed`) : "")
      : s.is === "plan" ? (s.can ? T(`找到 ${s.c.total} 份 PDF，${s.can} 份可以整理`, `${s.c.total} PDFs found, ${s.can} can be read`) : T(`${this.name}：${s.c.total} 份 PDF`, `${this.name}: ${s.c.total} PDFs`)) : this.name);
    const back = this.more.back;
    if (back && (s.is === "plan" || s.is === "said")) backButton(this.titleEl, () => { this.close(); back(); });
    if (s.is === "busy") {
      el.createDiv({ cls: "tl-paper-say", text: s.say });
      this.bar(el, s.done, s.of);
      if (s.now.length) el.createDiv({ cls: "tl-paper-file", text: T("正在读：", "Reading: ") + s.now.map(nameOf).join(T("、", ", ")) });
      this.buttons(s.acts, false);
    } else if (s.is === "said") { el.createDiv({ cls: "tl-paper-say", text: s.say }); this.buttons(s.acts); }
    else if (s.is === "plan") this.plan(el, s); else this.list(el, s);
  }
  private bar(el: HTMLElement, done: number, of: number) {
    const p = el.createEl("progress", { cls: "tl-many-bar" });
    p.max = Math.max(1, of); p.value = done;
  }

  private plan(el: HTMLElement, s: ManyState & { is: "plan" }) {
    const c = s.c;
    const row = (k: string, n: number, names: string[] = [], cls = "") => {
      if (!n) return;
      if (!names.length) { const d = el.createDiv({ cls: "tl-many-row " + cls }); d.createSpan({ text: k }); d.createSpan({ text: count(n) }); return; }
      const d = el.createEl("details", { cls: "tl-many-more" }), sum = d.createEl("summary", { cls: "tl-many-row" });
      sum.createSpan({ text: k }); sum.createSpan({ text: count(n) });
      for (const x of names) d.createDiv({ cls: "tl-paper-file", text: x });
    };
    const paths = (l: { path: string }[]) => l.map(x => x.path);
    row(T("已经在表里", "In the table already"), c.had.length);
    row(T("原文变了，点开单独核对", "Changed since: compare it from its own menu"), c.changed.length, paths(c.changed));
    row(T("重复下载，只读一份", "The same again, read once"), c.copies.length, c.copies.map(x => T(`${x.path}，和 ${x.of} 内容相同`, `${x.path} is the same as ${x.of}`)));
    row(T("扫描版，读不出文字", "Scans, no text to read"), c.scans.length, paths(c.scans));
    row(T("有密码或打不开", "Locked or damaged"), c.locked.length, paths(c.locked));
    row(T("所在的文件夹关了 AI，不读", "AI is off in their folder: not read"), c.off.length, paths(c.off));
    row(T("你没有保存的", "Ones you did not save"), c.no.length, paths(c.no));
    row(T("整理好了，等你看", "Ready, waiting for you"), c.waiting.length);
    if (s.failed.length) row(T("这次没成", "Failed this time"), s.failed.length, s.failed.map(f => `${f.path}：${f.why}`));
    if (s.takes.length) { const t = el.createDiv({ cls: "tl-many-takes" }); for (const x of s.takes) { const d = t.createDiv({ cls: "tl-many-row" }); d.createSpan({ text: x.text }); d.createSpan({ text: x.takes }); } }
    if (s.can) this.quiet = this.more.quota?.(el);
    for (const n of s.notes) el.createDiv({ cls: "tl-paper-foot", text: n });
    this.buttons(s.acts);
  }

  private list(el: HTMLElement, s: ManyState & { is: "list" }) {
    const on = s.ticked, lang = T("zh", "en") as "zh" | "en";
    if (s.left) el.createDiv({ cls: "tl-paper-foot tl-many-top", text: T(`继续整理时，这 ${s.rows.length} 份留在这里等你保存，不会自动保存。`, `These ${s.rows.length} stay here until you save them; going on does not save them.`) });
    const list = el.createDiv({ cls: "tl-many-list" }), boxes: HTMLInputElement[] = [], foot = el.createDiv({ cls: "tl-paper-foot", text: T("没勾的不会保存；以后想要，在那份 PDF 上单独整理。", "Unticked ones are not saved; to have one later, do that PDF by itself.") });
    let take: HTMLButtonElement | null = null;
    const word = () => (on.size ? T(`保存已选 ${on.size} 份`, `Save the ${on.size} ticked`) : T("一份都不保存", "Save none of them")), sync = () => { take?.setText(word()); foot.toggle(on.size < s.rows.length); };
    for (const x of s.rows) {
      const r = x.r, title = r.title || nameOf(r.path), row = list.createDiv({ cls: "tl-many-one" }), box = row.createEl("input", { attr: { type: "checkbox", "aria-label": title } }), t = row.createDiv({ cls: "tl-paper-v" });
      box.checked = on.has(r.id);
      box.addEventListener("change", () => { if (box.checked) on.add(r.id); else on.delete(r.id); sync(); });
      boxes.push(box);
      t.createDiv({ cls: "tl-many-title", text: title });
      const head = t.createDiv({ cls: "tl-many-by" }), by = [r.author, r.year].filter(Boolean).join(" · ");
      if (by) head.createSpan({ cls: "tl-paper-sub", text: by });
      if (r.topic) head.createSpan({ cls: "tl-paper-tag", text: r.topic });
      if (r.newTopic) head.createSpan({ cls: "tl-paper-sub", text: T("新的主题", "new") });
      if (x.like) t.createDiv({ cls: "tl-many-like", text: T(`可能和「${x.like}」是同一篇，要保存就勾上`, `May be the same work as “${x.like}”: tick it to save it too`) });
      if (r.finding.say) t.createDiv({ text: r.finding.say });
      else t.createDiv({ cls: "tl-paper-none", text: r.read.length ? T("核心结论没核对上，先空着", "Its main result did not match the document: left empty") : T("没有能读的文字，先空着", "No text to read in it, left empty") });
      for (const q of r.finding.quotes) {
        const b = t.createEl("button", { cls: "tl-paper-quote", attr: { type: "button", "aria-label": T("翻到这一页", "Go to this page") } });
        b.createSpan({ cls: "tl-paper-page", text: quotePage(lang, q) });
        b.appendText(q.text);
        b.addEventListener("click", () => { s.see(x, q); this.close(); });
      }
      if (r.title) t.createDiv({ cls: "tl-many-file", text: nameOf(r.path) });
    }
    list.addEventListener("keydown", e => {
      if (e.ctrlKey || e.metaKey || e.altKey || !boxes.includes(e.target as HTMLInputElement)) return;
      const at = boxes.indexOf(e.target as HTMLInputElement);
      if (e.key === "Enter") { e.preventDefault(); if (!e.repeat) s.accept(); }
      else if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); (e.key === "ArrowUp" ? boxes[Math.max(0, at - 1)] : boxes[at + 1] ?? take)?.focus(); }
    });
    take = this.buttons([{ text: word(), run: () => s.accept(), stay: true }, ...s.acts], true, boxes[0]);
    sync();
  }

  private buttons(list: ManyAct[], first = true, focus?: HTMLElement): HTMLButtonElement | null {
    const row = this.contentEl.createDiv({ cls: "modal-button-container" });
    buttonKeys(row);
    const all = list.map((a, i) => {
      const b = row.createEl("button", { cls: first && !i ? "mod-cta" : "", text: a.text, attr: { type: "button" } });
      // A key still held down from before never presses a button here
      b.addEventListener("keydown", e => { if (e.repeat && (e.key === "Enter" || e.key === " ")) e.preventDefault(); });
      b.addEventListener("click", () => {
        if (a.menu) { const m = new Menu(), at = b.getBoundingClientRect(); for (const x of a.menu) m.addItem(o => o.setTitle(x.text).onClick(x.run)); m.showAtPosition({ x: at.left, y: at.top }, b.ownerDocument); return; }
        if (!a.stay) this.close();
        a.run();
      });
      if (a.menu) { b.appendText(" ▾"); b.setAttr("aria-haspopup", "menu"); }
      return b;
    });
    window.setTimeout(() => (first ? focus ?? all[0] : this.modalEl)?.focus({ preventScroll: true }), 0);
    return all[0] ?? null;
  }
}
