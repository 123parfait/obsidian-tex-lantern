// The 「额度」 card (user 12-27, after three pictures the user agreed to): the AI in use at the top with all its limits, the
// other AIs that were set up here one row each (opened: their limits and 「换成它」), and below what TeX Lantern itself
// used today. Opened from the light's menu or the command. By keys: ↑ ↓ walk, Enter does it, Esc closes; the card has
// the focus, so nothing is typed into the note.
import { Notice, setIcon } from "obsidian";
import type { AiCtx, AppCtx, ShellCtx } from "../plugin-context";
import { aboutAi } from "../ai/providers";
import type { Quota, QuotaWindow } from "../ai/quota/quota";
import { T } from "../i18n";
import { platform } from "../platform";
import type { QuotaRow } from "../services/quota-service";
import { backButton } from "./back-button";
import { switchAi } from "../settings/settings";
import { LOW, clock, everyText, leftText, moneyText, resetText, roundMoney, shortText, timesText, tokenText, whyText, windowName } from "./quota-text";

type Host = AiCtx & AppCtx & Pick<ShellCtx, "paintLight">;

let close: (() => void) | null = null;
export function closeQuota() { close?.(); }

const bar = (el: HTMLElement, left: number, cls = "") => {
  const b = el.createDiv({ cls: "tl-quota-bar" + (cls ? " " + cls : "") }).createDiv({ cls: "tl-quota-fill" + (left < LOW ? " is-low" : "") });
  b.setCssStyles({ width: `${left}%` });
};

/** One place Enter or a click does something at. */
interface Act { el: HTMLElement; id: string; run: () => void }

class QuotaCard {
  readonly el: HTMLElement;
  private acts: Act[] = [];
  /** What the keys are on, by its id: it stays through a redraw. */
  private on = "";
  private open = "";
  private said = "";
  private timer = 0;
  constructor(private p: Host, private parent: HTMLElement, private place: (el: HTMLElement) => void, private back?: () => void) {
    this.el = parent.createDiv({ cls: "tl-quota", attr: { role: "dialog", "aria-labelledby": "tl-quota-name", tabindex: "-1" } });
    this.el.addEventListener("keydown", e => this.key(e));
  }

  private act(el: HTMLElement, id: string, run: () => void) {
    el.addClass("tl-quota-act");
    el.setAttr("role", "button");
    el.addEventListener("click", () => { this.on = id; run(); });
    this.acts.push({ el, id, run });
  }

  private key(e: KeyboardEvent) {
    if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
    const at = this.acts.findIndex(a => a.id === this.on), n = this.acts.length;
    if (e.key === "Escape") closeQuota();
    else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (n) this.on = this.acts[at < 0 ? (e.key === "ArrowDown" ? 0 : n - 1) : (at + (e.key === "ArrowDown" ? 1 : n - 1)) % n].id;
      this.mark(true);
    } else if (e.key === "Enter") { if (!e.repeat) this.acts[at]?.run(); }
    else return;
    e.preventDefault(); e.stopPropagation();
  }
  private mark(show = false) {
    for (const a of this.acts) a.el.toggleClass("is-active", a.id === this.on);
    if (show) this.acts.find(a => a.id === this.on)?.el.scrollIntoView({ block: "nearest" });
  }

  draw() {
    const rows = this.p.aiService.quota.rows(), top = rows.find(r => r.inUse), others = rows.filter(r => !r.inUse), el = this.el;
    this.acts = [];
    el.empty();
    if (top) this.top(top, others);
    else el.createDiv({ cls: "tl-quota-say", text: T("现在没有用 AI", "No AI in use now") });
    if (others.length) { const box = el.createDiv({ cls: "tl-quota-part is-tight" }); for (const r of others) this.other(box, r); }
    this.today();
    const from = this.back, back = () => { closeQuota(); from?.(); };
    if (from) this.acts.push({ el: backButton(el, back), id: "back", run: back }); // (by keys the last one: ↑ from the top)
    this.mark();
    this.place(el);
  }

  private top(r: QuotaRow, others: QuotaRow[]) {
    const head = this.el.createDiv({ cls: "tl-quota-head" });
    head.createSpan({ cls: "tl-quota-name", text: r.title, attr: { id: "tl-quota-name" } });
    head.createSpan({ cls: "tl-quota-tag", text: T("正在用", "In use") });
    head.createSpan({ cls: "tl-quota-gap" });
    const asked = r.quota !== null && r.quota?.kind !== "local", old = r.quota?.kind === "windows" && r.quota.old;
    if (asked) {
      const when = this.said || (r.busy ? T("正在查…", "Asking…") : r.failed || !r.at ? "" : old ? T("一小时内的旧数", "up to an hour old") : T(`${clock(r.at)} 查的`, `at ${clock(r.at)}`));
      if (when) head.createSpan({ cls: "tl-quota-gray", text: when });
    }
    // One button for all of them; with nothing to ask at the top it is still there for the others
    if (!asked && !others.some(o => o.quota !== null && o.quota?.kind !== "local")) { this.detail(this.el.createDiv({ cls: "tl-quota-body" }), r, "top"); return; }
    const b = head.createSpan({ cls: "tl-quota-again" + (r.busy ? " is-busy" : ""), attr: { "aria-label": T("重新查一次", "Ask again") } });
    setIcon(b, "refresh-cw");
    this.act(b, "again", () => { if (!this.p.aiService.quota.look(true)) this.say(T("刚查过", "Just asked")); });
    this.detail(this.el.createDiv({ cls: "tl-quota-body" }), r, "top");
  }

  /** A word at the top for a moment. */
  private say(text: string) {
    this.said = text; this.draw();
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => { this.said = ""; if (this.el.isConnected) this.draw(); }, 1500);
  }

  /** Everything known of one AI. */
  private detail(el: HTMLElement, r: QuotaRow, id: string) {
    if (r.quota === undefined) {
      // As tall as what usually comes, so the card does not jump when it does
      if (r.busy || !r.failed) { el.createDiv({ cls: "tl-quota-wait" + (r.pick.aiBackend === "openai" ? " is-short" : ""), text: id === "top" ? "" : T("正在查…", "Asking…") }); return; }
      el.createDiv({ text: T("这次没查到", "Not found out this time") });
      el.createDiv({ cls: "tl-quota-gray is-under", text: whyText(r.failed, r.title) });
      if (r.page) this.link(el, id, T("到官网查看", "See its own page"), r.page);
      return;
    }
    if (r.quota === null) {
      if (r.page) el.createDiv({ text: T("额度请到官网查看", "See its own page for what is left") });
      el.createDiv({ cls: r.page ? "tl-quota-gray is-under" : "", text: T("这家暂时不能在这里查", "This one cannot be asked from here yet") });
      if (r.page) this.link(el, id, T(`打开 ${r.title} 的用量页面`, `Open the usage page of ${r.title}`), r.page);
      return;
    }
    this.numbers(el, r.quota, r, id);
  }

  private numbers(el: HTMLElement, q: Quota, r: QuotaRow, id: string) {
    if (q.kind === "windows") { for (const w of q.windows) this.window(el, w); return; }
    if (q.kind === "local") { el.createDiv({ text: T("本地模型，不花额度", "A model on this computer: no quota is used") }); return; }
    if (q.kind === "unlimited") { el.createDiv({ text: T("不限量", "Unlimited") }); return; }
    if (q.kind === "balance") {
      for (const m of q.money) el.createDiv({ cls: "tl-quota-big", text: moneyText(m) });
      el.createDiv({ cls: "tl-quota-gray", text: T("账户余额", "Account balance") });
      return;
    }
    if (q.left && q.limit) {
      el.createDiv({ cls: "tl-quota-big", text: moneyText(q.left) });
      if (q.part !== null) bar(el, q.part);
      el.createDiv({ cls: "tl-quota-gray", text: T(`这个 Key 上限 ${roundMoney(q.limit)}`, `Limit of this key: ${roundMoney(q.limit)}`) + everyText(q.every) });
    } else el.createDiv({ text: T("这个 Key 没设上限", "This key has no limit set") });
    if (r.page) this.link(el, id, T("账户余额在官网看", "Account balance: see its own page"), r.page);
  }

  private window(el: HTMLElement, w: QuotaWindow) {
    const box = el.createDiv({ cls: "tl-quota-window" }), line = box.createDiv({ cls: "tl-quota-line" }), over = !!w.resets && w.resets.at <= Date.now();
    line.createSpan({ text: windowName(w) });
    if (!over) line.createSpan({ cls: "tl-quota-left" + (w.left < LOW ? " is-low" : ""), text: leftText(w.left) });
    if (!over) bar(box, w.left);
    box.createDiv({ cls: "tl-quota-gray", text: over ? T("已经重置，再查一次就有新的数", "Started over: ask again for the new number") : resetText(w.resets) });
  }

  private link(el: HTMLElement, id: string, text: string, url: string) {
    const a = el.createDiv().createSpan({ cls: "tl-quota-link", text });
    setIcon(a.createSpan({ cls: "tl-quota-out" }), "arrow-up-right");
    this.act(a, id + ":page", () => { window.open(url, "_blank"); });
  }

  private other(box: HTMLElement, r: QuotaRow) {
    const open = this.open === r.key, row = box.createDiv({ cls: "tl-quota-row", attr: { "aria-expanded": String(open) } });
    row.createSpan({ text: r.title });
    row.createSpan({ cls: "tl-quota-gap" });
    if (!open) {
      const s = r.quota ? shortText(r.quota) : null;
      if (s?.part !== null && s?.part !== undefined && r.quota?.kind === "windows") bar(row, s.part, "is-small");
      row.createSpan({ cls: s?.text ? (s.low ? "tl-quota-left is-low is-plain" : "") : "tl-quota-gray", text: s?.text || (r.quota === null ? T("到官网查看", "on its page") : r.failed && !r.busy ? T("没查到", "not found out") : r.quota === undefined ? T("正在查…", "asking…") : "") });
    }
    setIcon(row.createSpan({ cls: "tl-quota-chevron" }), open ? "chevron-down" : "chevron-right");
    this.act(row, r.key, () => { this.open = open ? "" : r.key; this.draw(); });
    if (!open) return;
    const inner = box.createDiv({ cls: "tl-quota-inner" });
    this.detail(inner, r, r.key);
    this.act(inner.createDiv({ cls: "tl-quota-switch", text: T("换成它", "Switch to it") }), r.key + ":use", () => this.use(r));
  }

  /** 「换成它」: new questions go to it, with the models it had. An answer being written goes on with the AI it was asked of. */
  private use(r: QuotaRow) {
    const p = this.p, was = p.aiService.quota.rows().find(x => x.inUse)?.title, writing = p.tasks.board.list().some(t => t.state === "running");
    switchAi(p.settings, r.pick);
    this.open = ""; this.on = "";
    p.paintLight();
    void p.saveNow().then(() => p.checkAiNow());
    new Notice(T(`已换成 ${r.title}`, `Now using ${r.title}`) + (writing && was ? T(`。正在写的回答还由 ${was} 写完`, `. What is being written is finished by ${was}`) : ""));
    this.draw();
  }

  private today() {
    const u = this.p.ai.usage.today(), used = Object.entries(u.by).filter(([, s]) => s.requests > 0).sort((a, b) => b[1].requests - a[1].requests);
    const el = this.el.createDiv({ cls: "tl-quota-part" });
    el.createDiv({ cls: "tl-quota-gray is-title", text: T("TeX Lantern 今天用的", "Used by TeX Lantern today") });
    for (const [key, s] of used) {
      const row = el.createDiv({ cls: "tl-quota-use" });
      row.createSpan({ text: aboutAi(key).title });
      row.createSpan({ cls: "tl-quota-gray", text: timesText(s.requests) });
      row.createSpan({ cls: "tl-quota-num", text: tokenText(s) });
    }
    // Sent before each AI was counted apart: not put on any of them
    const rest = u.requests - used.reduce((n, [, s]) => n + s.requests, 0);
    if (rest > 0) el.createDiv({ cls: "tl-quota-gray", text: T(`另有 ${rest} 次是更新前用的，没记是哪家`, `${rest} more from before the update, not counted by AI`) });
    else if (!used.length) el.createDiv({ cls: "tl-quota-gray", text: T("今天还没用过", "Nothing yet today") });
  }

  stop() { window.clearTimeout(this.timer); this.el.remove(); }
}

/** Open it (or close the open one). light = what it stands above; none or not on screen (a phone) = at the bottom of the screen. done = when it is closed again, from = opens the menu it was chosen in again. */
export function openQuota(p: Host, light?: HTMLElement | null, done?: () => void, from?: () => void) {
  if (close) { closeQuota(); return; }
  const doc = light?.ownerDocument ?? activeDocument, win = doc.defaultView ?? window, back = doc.activeElement as HTMLElement | null;
  const r = light && !platform.touch && light.isShown() ? light.getBoundingClientRect() : null, quota = p.aiService.quota;
  const card = new QuotaCard(p, doc.body, el => {
    el.toggleClass("is-sheet", !r);
    if (r) el.setCssStyles({ right: `${Math.max(8, win.innerWidth - r.right)}px`, bottom: `${win.innerHeight - r.top + 6}px`, maxHeight: `${Math.max(160, r.top - 14)}px` });
  }, from);
  const outside = (e: Event) => { if (!card.el.contains(e.target as Node) && !light?.contains(e.target as Node)) closeQuota(); };
  close = () => {
    close = null; quota.changed = () => {};
    const had = card.el.contains(doc.activeElement);
    doc.removeEventListener("pointerdown", outside, true); win.removeEventListener("resize", closeQuota);
    card.stop();
    done?.();
    if (!had) return;
    // Back to where you were; opened from a menu that is gone by now, that is the note
    if (back && back !== doc.body && back.isConnected) back.focus({ preventScroll: true }); else p.app.workspace.activeEditor?.editor?.focus();
  };
  quota.changed = () => { card.draw(); p.paintLight(); };
  doc.addEventListener("pointerdown", outside, true); win.addEventListener("resize", closeQuota);
  if (!quota.look()) card.draw();
  card.el.focus({ preventScroll: true });
}
