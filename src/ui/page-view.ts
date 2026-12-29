// A page of a PDF that stays outside the vault (0.5.5 整理资料, picture 4): where a link to it goes. It is only looked at
// here, never changed, and never copied into the vault. ← → turn the page as everywhere; the tab is there again after a
// restart. A file that is not where it was says so, and can be shown again: only the very same content counts as it.
import { ItemView, type ViewStateResult, type WorkspaceLeaf } from "obsidian";
import { T } from "../i18n";
import type { PdfFile } from "../services/pdf-file";

export const PAGE_VIEW = "tex-lantern-page";
export interface PageHost {
  /** The document with this fingerprint (a string = why not, in words). */
  open(id: string): Promise<PdfFile | string>;
  /** You show where it is now: true = found, a string = what is wrong with that file, null = you chose none. */
  find?: (id: string, name: string) => Promise<true | string | null>;
  /** With the program you use for PDFs. */
  system?(id: string): void;
}
interface Place { id: string; name: string; page: number; /** The sentence to light on it (papers/spot.ts; "" = none). */ spot: string }
const WIDE = 920;

export class PageView extends ItemView {
  private at: Place = { id: "", name: "", page: 1, spot: "" };
  private pdf: PdfFile | null = null;
  private seq = 0;
  private turn: ((n: number) => void) | null = null;
  constructor(leaf: WorkspaceLeaf, private host: PageHost) { super(leaf); this.navigation = true; }
  getViewType() { return PAGE_VIEW; }
  getDisplayText() { return this.at.name.replace(/\.pdf$/i, "") || "PDF"; }
  getIcon() { return "file-text"; }
  getState(): Record<string, unknown> { return { ...super.getState(), ...this.at }; }
  async setState(state: unknown, result: ViewStateResult) {
    const s = (state ?? {}) as Partial<Place>, to = { id: String(s.id ?? ""), name: String(s.name ?? ""), page: Math.max(1, Math.floor(Number(s.page) || 1)), spot: typeof s.spot === "string" ? s.spot : "" }, same = to.id === this.at.id && !!this.pdf;
    this.at = to;
    await super.setState(state, result);
    // (its name is known only now)
    (this.leaf as unknown as { updateHeader?(): void }).updateHeader?.();
    (this as unknown as { titleEl?: HTMLElement }).titleEl?.setText(this.getDisplayText());
    if (same) this.turn?.(to.page); else await this.bring();
  }
  /** ← → turn the page from now on. */
  focusPage() { this.contentEl.querySelector<HTMLElement>(".tl-page-body")?.focus({ preventScroll: true }); }
  async onClose() { this.seq++; this.pdf?.close(); this.pdf = null; }

  private async bring() {
    const my = ++this.seq, el = this.contentEl;
    this.pdf?.close(); this.pdf = null; this.turn = null;
    el.empty(); el.addClass("tl-page");
    if (!this.at.id) return;
    el.createDiv({ cls: "tl-page-say", text: T("正在打开…", "Opening…") });
    const got = await this.host.open(this.at.id);
    if (my !== this.seq) { if (typeof got !== "string") got.close(); return; }
    el.empty();
    if (typeof got === "string") this.gone(el, got); else { this.pdf = got; this.show(el, got); }
  }
  private gone(el: HTMLElement, why: string) {
    const box = el.createDiv({ cls: "tl-page-say" }), say = box.createDiv({ text: why }), find = this.host.find;
    box.createDiv({ cls: "tl-paper-file", text: this.at.name });
    if (!find) return;
    const b = box.createEl("button", { cls: "mod-cta", text: T("重新找到这份 PDF", "Show where it is now") });
    b.addEventListener("click", () => void find(this.at.id, this.at.name).then(r => { if (r === true) void this.bring(); else if (r) say.setText(r); }));
  }
  private show(el: HTMLElement, pdf: PdfFile) {
    const bar = el.createDiv({ cls: "tl-page-bar" }), body = el.createDiv({ cls: "tl-page-body", attr: { tabindex: "0" } }), paper = body.createDiv({ cls: "tl-page-paper" }), canvas = paper.createEl("canvas");
    const button = (text: string, label: string, run: () => void) => { const b = bar.createEl("button", { text, attr: label ? { "aria-label": label } : {} }); b.addEventListener("click", run); return b; };
    const back = button("‹", T("上一页", "Previous page"), () => turn(this.at.page - 1)), where = bar.createSpan({ cls: "tl-page-n" }), on = button("›", T("下一页", "Next page"), () => turn(this.at.page + 1));
    if (this.host.system) button(T("用电脑上的程序打开", "Open with your PDF program"), "", () => this.host.system?.(this.at.id));
    let wide = 0;
    const draw = async () => {
      wide = Math.min(WIDE, body.clientWidth - 32);
      if (wide < 50) return; // (not in sight yet: drawn when it is)
      canvas.setCssProps({ "--tl-page-w": `${wide}px` });
      await pdf.draw(this.at.page, canvas, wide);
    };
    // The sentence a link goes to: lit, and brought into sight once
    const light = async (show: boolean) => {
      const { page, spot } = this.at, boxes = spot ? await pdf.boxes(page, spot) : [];
      if (page !== this.at.page || spot !== this.at.spot) return;
      paper.querySelectorAll(".tl-page-lit").forEach(e => e.remove());
      const part = (n: number) => `${(n * 100).toFixed(3)}%`;
      const lit = boxes.map(b => { const e = paper.createDiv({ cls: "tl-page-lit" }); e.setCssProps({ "--x": part(b.x), "--y": part(b.y), "--w": part(b.w), "--h": part(b.h) }); return e; });
      if (show && lit[0]) lit[0].scrollIntoView({ block: "center" });
    };
    const turn = (n: number, linked = false) => {
      const page = Math.max(1, Math.min(pdf.count, n)), other = page !== this.at.page;
      this.at.page = page;
      where.setText(T(`第 ${page} / ${pdf.count} 页`, `Page ${page} of ${pdf.count}`));
      back.disabled = page === 1; on.disabled = page === pdf.count;
      if (other) { body.scrollTop = 0; this.app.workspace.requestSaveLayout(); }
      if (other && !linked) this.at.spot = "";
      void draw().then(() => light(linked));
    };
    this.turn = n => turn(n, true);
    body.addEventListener("keydown", e => {
      const by = e.key === "ArrowRight" || e.key === "PageDown" ? 1 : e.key === "ArrowLeft" || e.key === "PageUp" ? -1 : 0;
      if (!by || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      e.preventDefault(); turn(this.at.page + by);
    });
    let t = 0;
    const seen = new ResizeObserver(() => { if (Math.abs(Math.min(WIDE, body.clientWidth - 32) - wide) < 2) return; window.clearTimeout(t); t = window.setTimeout(() => void draw(), 120); });
    seen.observe(body);
    this.register(() => { seen.disconnect(); window.clearTimeout(t); });
    turn(this.at.page, true);
    body.focus({ preventScroll: true });
  }
}
