// Where a discussion is read on a phone or tablet (user 12-23): never in the middle of the note.
//   phone              a sheet from the bottom, half the screen: pull its handle down to close it, up to make it taller;
//                      tapping into the note closes it as well
//   tablet, wide       at the right of the note or under it; the button in its head changes sides, the last choice stays
//   tablet, upright    under the note. While the on-screen keyboard is open, only the line to ask in is left of it;
//                      its handle changes how high it is
// The discussion in it is the very box of the computer (talk-block.ts boxFor), so picking, asking on and putting into
// the note are the same code. Which one is open is the editor's own state (talk-ui.ts).
import type { Extension } from "@codemirror/state";
import { type EditorView, ViewPlugin, type ViewUpdate } from "@codemirror/view";
import { Menu, setIcon } from "obsidian";
import { T } from "../i18n";
import { lampDot } from "./lamps";
import { KEYS_OPEN, keysHeight, onKeys, overKeys } from "./over-keys";
import { press, pressMenu } from "./press";
import { type TalkBlockHost, boxFor } from "./talk-block";
import { roundsWord, talkStatus } from "./talk-status";
import { foldTalk, talkPlaces, talkUi } from "./talk-ui";
import { inTab, keepCaret, openInTab, tabsOn } from "./talk-tab-reg";

export type DockPlace = "sheet" | "right" | "below";
const KEY = "tex-lantern-dock", HEIGHT = "tex-lantern-dock-height";
const kept = (key: string) => { try { return window.localStorage?.getItem(key) ?? ""; } catch { return ""; } };
const keep = (key: string, v: string) => { try { window.localStorage?.setItem(key, v); } catch { /* storage off: for this run only */ } };

/** Where it goes on this screen. `phone` = as Obsidian says it (its body class), or by size where it does not say. */
export function dockPlace(size: { w: number; h: number; phone: boolean }, last: string): DockPlace {
  if (size.phone) return "sheet";
  return size.w > size.h && last !== "below" ? "right" : "below";
}
const isPhone = (page: Document, win: Window) => page.body.hasClass("is-phone") || (!page.body.hasClass("is-tablet") && Math.min(win.innerWidth, win.screen?.height || 9999) < 600);
/** On a wide screen both sides are possible: only then its head has the button for it. */
const canTurn = (win: Window) => win.innerWidth > win.innerHeight;

/** Pulled this far, the handle has decided (px). */
const PULL = 60;
const SHARE = { least: 0.2, most: 0.7, first: 0.38 };

class Dock {
  private talk = -1;
  private place: DockPlace = "sheet";
  private el: HTMLElement | null = null;
  private strip: ReturnType<typeof overKeys> | null = null;
  private box: ReturnType<typeof boxFor> | null = null;
  private tick = 0;
  private share = SHARE.first;
  private openedAt = 0;
  private stop: (() => void)[] = [];

  constructor(readonly view: EditorView, private host: TalkBlockHost) {
    this.stop.push(onKeys(this.win, () => this.settle()));
    // Tapping into the note is going back to it: the sheet over it closes (a phone only)
    // (coming back from a source in another tab is not that: Obsidian itself puts the cursor in the note then)
    const back = () => { if (this.place === "sheet" && this.el && !this.el.hasClass("is-away") && Date.now() - this.openedAt > 400) this.fold(); };
    view.contentDOM.addEventListener("focus", back);
    this.stop.push(() => view.contentDOM.removeEventListener("focus", back));
    // Another tab of Obsidian came to the front: its sheet goes with it
    const seen = new ResizeObserver(() => this.settle());
    seen.observe(view.dom);
    this.stop.push(() => seen.disconnect());
    this.sync();
  }
  private get page() { return this.view.dom.ownerDocument; }
  private get win() { return this.page.defaultView ?? window; }

  update(u: ViewUpdate) { if (u.transactions.some(t => t.effects.length) || u.docChanged) this.sync(); }

  private sync() {
    const open = this.view.state.field(talkUi, false)?.open ?? [], talk = open[open.length - 1] ?? -1;
    if (talk < 0 || inTab(talk)) { this.close(); return; }
    if (talk !== this.talk || !this.el) { this.open(talk); return; }
    // Out of the update: the box may be built again and put its cursor back
    window.setTimeout(() => { if (this.talk === talk && this.el) this.redraw(); }, 0);
  }

  private open(talk: number) {
    this.close();
    this.talk = talk;
    this.openedAt = Date.now();
    this.place = dockPlace({ w: this.win.innerWidth, h: this.win.innerHeight, phone: isPhone(this.page, this.win) }, kept(KEY));
    if (this.place === "sheet") {
      // Read first: the keyboard goes down, it comes back with a tap on the line to ask in
      if (this.view.hasFocus) window.setTimeout(() => this.view.contentDOM.blur(), 0);
      this.strip = overKeys(this.page, "tl-dock is-sheet");
      this.el = this.strip.el;
    } else {
      this.el = this.view.dom.createDiv({ cls: `tl-dock is-${this.place}` });
      this.view.dom.dataset.tlDocked = this.place; // not a class: the editor writes its own class list again with every focus
    }
    const el = this.el;
    if (this.place !== "right") this.handle(el.createDiv({ cls: "tl-dock-grab", attr: { "aria-hidden": "true" } }));
    el.createDiv({ cls: "tl-dock-head" });
    this.box = boxFor(this.view, talk, this.host, this.host.pet());
    el.appendChild(this.box.dom);
    this.head();
    this.settle();
    this.tick = window.setInterval(() => this.head(), 1000);
  }

  private redraw() { this.box?.update(this.host.pet()); this.head(); }

  /** What was asked, how far it is, and what you can do with the panel. Drawn again only when a word of it changed. */
  private head() {
    const head = this.el?.querySelector<HTMLElement>(".tl-dock-head");
    if (!head) return;
    const v = this.host.view(this.talk), busy = v.live?.state === "running" || v.live?.state === "queued";
    const title = v.rounds[0]?.request ?? v.live?.asking ?? "", status = busy || v.live?.state === "failed" || v.asks ? talkStatus(v) : roundsWord(v);
    const now = [title, busy, this.place, canTurn(this.win)].join("|"), word = head.querySelector<HTMLElement>(".tl-dock-status");
    if (head.dataset.now === now && word) { if (word.textContent !== status) word.setText(status); return; }
    head.dataset.now = now;
    head.empty();
    head.createSpan({ cls: "tl-dock-lamp" }).appendChild(lampDot(busy ? "think" : v.live?.state === "failed" ? "fail" : "read"));
    head.createSpan({ cls: "tl-dock-title", text: title || T("讨论", "Discussion") });
    head.createSpan({ cls: "tl-dock-status", text: status });
    const button = (cls: string, icon: string, label: string, run: (b: HTMLElement) => void, how = press) => {
      const b = head.createSpan({ cls: "tl-dock-b " + cls, attr: { role: "button", "aria-label": label } });
      setIcon(b, icon);
      how(b, () => run(b));
    };
    if (busy) button("is-stop", "square", T("停止", "Stop"), () => this.host.stop(this.talk));
    if (this.place !== "sheet" && canTurn(this.win)) {
      const below = this.place === "below";
      button("is-turn", below ? "panel-right" : "panel-bottom", below ? T("放到右边", "Move to the right") : T("放到下面", "Move under the note"), () => { keep(KEY, below ? "right" : "below"); this.again(); });
    }
    button("is-more", "ellipsis", T("更多", "More"), b => this.more(b), pressMenu);
    button("is-close", "x", T("收起", "Close"), () => this.fold());
  }

  private more(at: HTMLElement) {
    const { view, talk, host } = this, m = new Menu(), r = at.getBoundingClientRect();
    const place = talkPlaces(view.state, id => host.talkOf(id)).find(p => p.talk === talk);
    if (place) m.addItem(i => i.setTitle(T("回到笔记里的位置", "Go to its place in the note")).setIcon("text-cursor").onClick(() => {
      if (this.place === "sheet") this.fold();
      view.dispatch({ selection: { anchor: place.to }, scrollIntoView: true });
      view.focus();
    }));
    if (tabsOn()) m.addItem(i => i.setTitle(T("在标签页打开", "Open in a tab")).setIcon("app-window").onClick(() => { if (this.box) keepCaret(this.box.dom, talk); this.fold(); openInTab(talk); }));
    m.showAtPosition({ x: r.left, y: r.bottom + 4 });
  }

  /** The handle: pulled down it closes the sheet, up makes it taller; under a tablet's note it changes the height. */
  private handle(grab: HTMLElement) {
    grab.addEventListener("pointerdown", e => {
      const el = this.el;
      if (!el) return;
      e.preventDefault();
      const from = e.clientY, high = el.getBoundingClientRect().height, room = this.view.dom.getBoundingClientRect().height || this.win.innerHeight;
      let by = 0;
      const move = (m: PointerEvent) => {
        by = m.clientY - from;
        if (this.place === "sheet") el.setCssProps({ "--tl-pull": `${Math.max(0, by)}px` });
        else this.high(Math.min(SHARE.most, Math.max(SHARE.least, (high - by) / room)));
      };
      const up = () => {
        ["pointerup", "pointercancel"].forEach(n => this.win.removeEventListener(n, up));
        this.win.removeEventListener("pointermove", move);
        el.setCssProps({ "--tl-pull": "" });
        if (this.place !== "sheet") { keep(HEIGHT, String(this.share)); return; }
        if (by > PULL && el.hasClass("is-tall")) el.removeClass("is-tall");
        else if (by > PULL) this.fold();
        else if (by < -PULL / 2) el.addClass("is-tall");
      };
      this.win.addEventListener("pointermove", move);
      ["pointerup", "pointercancel"].forEach(n => this.win.addEventListener(n, up));
    });
  }
  /** Its height under the note, as a share of the editor (the note's text ends above it). */
  private high(share: number) {
    this.share = Math.round(share * 1000) / 1000;
    const px = Math.round(this.share * this.view.dom.getBoundingClientRect().height);
    for (const el of [this.el, this.view.dom]) el?.setCssProps({ "--tl-dock-h": `${px}px` });
  }

  /** The keyboard, the screen or the editor changed: where it stands, and how much of it is left. */
  private settle() {
    const { el, view } = this;
    if (!el) return;
    const here = view.dom.getBoundingClientRect(), keys = keysHeight(this.page), typing = keys > KEYS_OPEN;
    if (this.place === "sheet") { if (here.width && el.hasClass("is-away")) this.openedAt = Date.now(); el.toggleClass("is-away", !here.width); return; }
    const want = dockPlace({ w: this.win.innerWidth, h: this.win.innerHeight, phone: false }, kept(KEY));
    // Turned: the other place (not while the keyboard makes the window look wide)
    if (want !== this.place && !typing) { this.again(); return; }
    if (this.place === "below") this.high(Math.min(SHARE.most, Math.max(SHARE.least, parseFloat(kept(HEIGHT)) || SHARE.first)));
    const line = this.place === "below" && typing;
    el.toggleClass("is-line", line);
    view.dom.toggleAttribute("data-tl-dock-line", line); // the note leaves room for the line only (72-touch.css)
    // Obsidian's head over the note, and its toolbar or the keyboard under it, never cover the panel
    const top = view.dom.closest(".workspace-leaf")?.querySelector(".view-header")?.getBoundingClientRect(), bar = this.page.querySelector(".mobile-toolbar")?.getBoundingClientRect();
    const floor = Math.min(this.win.innerHeight - keys, bar?.height && typing ? bar.top : Infinity);
    const under = Math.max(0, Math.round(here.bottom - floor));
    for (const x of [el, view.dom]) x.setCssProps({ "--tl-dock-under": `${under}px`, "--tl-dock-top": `${top && top.bottom > here.top && top.top <= here.top ? Math.round(top.bottom - here.top) : 0}px` });
  }

  private again() { const talk = this.talk; if (talk < 0) return; if (this.box) keepCaret(this.box.dom, talk); this.open(talk); }
  private fold() { if (this.talk >= 0) this.view.dispatch({ effects: foldTalk.of(this.talk) }); }
  private close() {
    window.clearInterval(this.tick);
    if (this.strip) this.strip.close(); else this.el?.remove();
    delete this.view.dom.dataset.tlDocked; delete this.view.dom.dataset.tlDockLine;
    this.strip = null; this.el = null; this.box = null; this.talk = -1;
  }
  destroy() { this.close(); this.stop.forEach(f => f()); }
}

/** Only for phones and tablets (editor-setup.ts). */
export const talkDock = (host: TalkBlockHost): Extension => ViewPlugin.define(view => new Dock(view, host));
