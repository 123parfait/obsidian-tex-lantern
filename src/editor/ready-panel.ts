// The side-by-side panel of ready discussions (0.5.2; design mockups/ready-panel-full.png). While you write on, the
// discussions of this note that are ready wait here: each column is the whole discussion box (the same state as in
// place), side by side, in the lower part of the editor; the rest are chips in the row at the top. One discussion is
// in one place at a time (editor/panel-state.ts): with the cursor back at its request it opens there and leaves the
// panel; the cursor leaves → it is back. The panel never moves your cursor or what you see of the note.
import { StateEffect, StateField } from "@codemirror/state";
import type { Extension } from "@codemirror/state";
import { EditorView, Panel, ViewPlugin, ViewUpdate, showPanel } from "@codemirror/view";
import { T } from "../i18n";
import { platform } from "../platform";
import { PanelAct, PANEL_SPLIT_KEY, ReadyItem, clampSplit, colStatus, colsCss, drawBar, splitLine, toldLine, drawColHead, keysLine, placeWords } from "./panel-dom";
import { PanelHeight } from "./panel-height";
import { EMPTY_PANEL, PANEL_KEYS, PanelState, bring, closeOne, closePanel, columns, minimize, labelOf, openPanel, stepColumn, syncReady, talkOfNum, toggleZoom } from "./panel-state";
import { TalkBlockHost, boxFor, talkStatus } from "./talk-block";
import { openTalk, talkBlocks, talkUi } from "./talk-ui";
import { openTask, taskRev } from "./task-marks";
const NARROW = 660;
const changed = (u: ViewUpdate, f: StateField<unknown>) => u.startState.field(f, false) !== u.state.field(f, false); // under this width of the editor only one column is shown

/** What the panel needs of the task service: the boxes' host, and the ready discussions of an editor. */
export interface PanelHost extends TalkBlockHost { ready(state: EditorView["state"]): ReadyItem[] }

const showIt = StateEffect.define<boolean>();
const shown = StateField.define<boolean>({
  create: () => false,
  update: (v, tr) => { for (const e of tr.effects) if (e.is(showIt)) v = e.value; return v; },
  provide: f => showPanel.from(f, on => (on ? view => ctlOf(view)?.mount() ?? { dom: createDiv() } : null)),
});

const ctls = new WeakMap<EditorView, PanelCtl>();
/**
 * The panel of an editor (the bubble and the keys reach it through this). None on a phone-sized touch screen (user
 * 12-18: too small for side by side): there the bubble takes you to the discussion, as before.
 */
export const ctlOf = (view: EditorView) => (phoneSized(view) ? undefined : ctls.get(view));
/** A touch screen narrower than a small tablet. */
export const phoneSized = (view: EditorView) => platform.touch && Math.min(view.dom.clientWidth || 9999, window.innerWidth || 9999) < 600;


export class PanelCtl {
  state: PanelState = EMPTY_PANEL;
  items: ReadyItem[] = [];
  inline: number[] = [];
  private sig = "";
  private root: HTMLElement | null = null;
  private boxes = new Map<number, { dom: HTMLElement; update(pet: boolean): void }>();

  /** The boxes' host, with "put into the note" saying afterwards where it went (the cursor never moves for it). */
  private inserting: TalkBlockHost;
  constructor(readonly view: EditorView, private host: PanelHost) {
    ctls.set(view, this);
    this.inserting = { ...host, insert: (v, talk, index, text) => {
      const it = this.items.find(i => i.talk === talk), place = it ? placeWords(v.state, it.to) : "", label = labelOf(this.state, talk);
      const ok = host.insert(v, talk, index, text);
      if (ok && it) this.told(label, place);
      return ok;
    } };
    this.read();
  }

  /** The ready discussions and which ones are open in place, read from the editor. */
  private read() {
    const st = this.view.state;
    this.items = this.host.ready(st);
    this.inline = talkBlocks(st, this.host).filter(b => b.open).map(b => b.talk);
    this.state = syncReady(this.state, this.items.map(i => i.talk));
  }

  update(u: ViewUpdate) {
    const was = this.state.open, root = this.root, had = !!root && root.contains(root.ownerDocument.activeElement), sig = this.sig;
    this.read();
    // Typing in the note changes nothing in the panel: it is drawn again only when what it shows changes (user 12-19)
    this.sig = this.items.map(i => `${i.talk}:${i.asks}:${i.request}`).join("|") + "#" + this.inline.join();
    if (was !== this.state.open) this.show(this.state.open);
    else if (this.state.open && (sig !== this.sig || changed(u, taskRev) || changed(u, talkUi))) this.draw();
    else if (this.state.open && u.geometryChanged) this.clearBar();
    // The column you were in went (its answer was put in, or it opened in place): the keys stay in the panel, or go back to the note
    if (had && root && !root.contains(root.ownerDocument.activeElement)) { if (this.state.open) this.focusActive(); else if (!u.view.hasFocus) this.view.focus(); }
    else this.keepKeys();
  }

  /** Where the keys last were in the panel: that column, in its ask line or in its answers. */
  private lastIn: { talk: number; ask: boolean } | null = null;
  /**
   * The keys went nowhere (the page itself has them) while you were in the panel, e.g. when an answer to your
   * follow-up came back and its column was drawn again: they go back where they were (user 12-19). Never taken
   * from the note or anything else that has them.
   */
  private keepKeys() {
    const last = this.lastIn, root = this.root;
    if (!last || !root || !this.state.open) return;
    window.setTimeout(() => {
      const doc = root.ownerDocument, act = doc.activeElement;
      if (act && act !== doc.body) return;
      const col = root.querySelector<HTMLElement>(`.tl-panel-col[data-talk="${last.talk}"]`);
      (col?.querySelector<HTMLElement>(last.ask ? ".tl-talk-input" : ".tl-talk-body"))?.focus({ preventScroll: true });
    }, 0);
  }

  /** Change the state; the panel shows or hides with it, and is drawn again. */
  set(next: PanelState) {
    const was = this.state.open;
    this.state = next;
    if (was !== next.open) this.show(next.open); else this.draw();
  }
  private show(on: boolean) { window.setTimeout(() => { try { this.view.dispatch({ effects: showIt.of(on) }); if (on) this.clearBar(); } catch { /* closing */ } }, 0); }

  /** The bubble offers the panel now (then the AI key opens it); all the keys are shown (? shows and hides them, Esc hides them first). */
  offered = false;
  help = false;
  /** Ticks the seconds of a column being answered. */
  private tick: number | null = null;

  /** Open it; the keys go to its active column (into its answers, to pick). */
  open() { this.read(); this.set(openPanel(this.state, this.inline)); this.focusActive(); }
  /** The answers of the active column get the keys (once it is drawn). */
  focusActive() {
    window.setTimeout(() => {
      const t = this.state.active, ask = this.lastIn?.talk === t && this.lastIn.ask;
      this.root?.querySelector<HTMLElement>(`.tl-panel-col[data-talk="${t}"] ${ask ? ".tl-talk-input" : ".tl-talk-body"}`)?.focus({ preventScroll: true });
    }, 0);
  }

  /**
   * The panel's own keys, before the box's (digits, letters and Alt+arrows only while you pick in it: never while you
   * type in a line, and never while an input method is composing). Esc goes back one layer: the line you ask in →
   * the answers → the panel closes.
   */
  private key = (e: KeyboardEvent) => {
    if (e.isComposing || e.key === "Process") return;
    const el = e.target as HTMLElement | null, typing = !!el && (el.tagName === "TEXTAREA" || el.tagName === "INPUT" || el.isContentEditable);
    const stop = () => { e.preventDefault(); e.stopPropagation(); };
    if (typing) {
      if (e.key === "Escape" && el?.hasClass("tl-talk-input")) { stop(); el.closest(".tl-talk")?.querySelector<HTMLElement>(".tl-talk-body")?.focus({ preventScroll: true }); }
      return;
    }
    if (e.ctrlKey || e.metaKey) return;
    const p = this.state, t = p.active, inl = this.inline;
    if (e.altKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) { stop(); this.set(stepColumn(p, e.key === "ArrowLeft" ? -1 : 1, inl)); this.focusActive(); return; }
    if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) { stop(); this.height.resize(e.key === "ArrowUp" ? 1 : -1, this.help); return; }
    if (e.altKey || e.shiftKey && e.key.length > 1) return;
    const n = /^[1-9]$/.test(e.key) ? Number(e.key) : /^Digit[1-9]$/.test(e.code) && !e.shiftKey ? Number(e.code.slice(5)) : 0;
    if (n && n <= PANEL_KEYS) { const talk = talkOfNum(p, n); stop(); if (talk !== undefined) { if (inl.includes(talk)) this.jump(talk); else { this.set(bring(p, talk, inl)); this.focusActive(); } } return; }
    if (e.key === "?" || e.key === "Escape" && this.help) { stop(); this.help = e.key === "?" && !this.help; this.height.forget(); this.draw(); return; }
    if (t === null) return;
    const k = e.key.toLowerCase();
    if (k === "f") { stop(); this.set(toggleZoom(p, t)); this.focusActive(); }
    else if (k === "-" || e.code === "Minus") { stop(); this.set(minimize(p, t, inl)); this.focusActive(); }
    else if (k === "x") { stop(); this.set(closeOne(p, t, inl)); if (this.state.open) this.focusActive(); else this.view.focus(); }
    else if (e.key === "Escape") {
      // Something of the box's own is open (what is kept, all the keys): that closes first
      const col = this.root?.querySelector(`.tl-panel-col[data-talk="${t}"]`);
      if (col?.querySelector(".tl-talk-basket") || col?.querySelector<HTMLElement>(".tl-talk-roundkeys")?.dataset.all === "1") return;
      stop(); this.hide();
    }
  };

  told(label: string, place: string) { toldLine(this.view, label, place); }
  hide() { this.set(closePanel(this.state)); this.view.focus(); }

  /** A click in the panel. */
  act(a: PanelAct) {
    if (a.do === "hide") return this.hide();
    const t = a.talk, inl = this.inline;
    // A click that changes the columns leaves the keys in the column that is active then (never lost)
    if (a.do === "bring") { this.set(bring(this.state, t, inl)); this.focusActive(); }
    else if (a.do === "min") { this.set(minimize(this.state, t, inl)); this.focusActive(); }
    else if (a.do === "close") { this.set(closeOne(this.state, t, inl)); if (this.state.open) this.focusActive(); else this.view.focus(); }
    else if (a.do === "zoom") { this.set(toggleZoom(this.state, t)); this.focusActive(); }
    else if (a.do === "focus") { if (this.state.active !== t) this.set({ ...this.state, active: t }); }
    else if (a.do === "jump") this.jump(t);
  }

  /** "↗ Go there": the only thing that moves the cursor. The discussion opens in place and leaves the panel. */
  jump(talk: number) {
    const it = this.items.find(i => i.talk === talk);
    if (!it) return;
    this.view.dispatch({ selection: { anchor: it.to }, effects: [openTask.of(null), openTalk.of(talk), EditorView.scrollIntoView(it.to, { y: "center" })], userEvent: "select.panel" });
    this.view.focus();
  }

  /** The panel itself (CodeMirror puts it under the note; the note above gets smaller, it is never covered). */
  mount(): Panel {
    const root = createDiv({ cls: "tl-panel" + (platform.touch ? " is-touch" : "") });
    this.root = root;
    root.addEventListener("keydown", this.key, true);
    this.height.edge(root.createDiv({ cls: "tl-panel-edge", attr: { "aria-label": T("拖动调高度，双击回到默认", "Drag to change the height, double-click for the default") } }), () => this.draw());
    // In the panel (reading, picking, the preview): it may take more of the editor; out of it, back to a quarter
    root.addEventListener("focusin", e => {
      this.height.focus(true, this.help);
      const el = e.target as HTMLElement, col = el.closest?.<HTMLElement>(".tl-panel-col");
      if (col) this.lastIn = { talk: Number(col.dataset.talk), ask: el.tagName === "TEXTAREA" };
    });
    root.addEventListener("focusout", e => {
      const to = e.relatedTarget as Node | null;
      if (to && !root.contains(to)) this.lastIn = null; // you went somewhere else on purpose
      if (!root.contains(to)) window.setTimeout(() => this.height.focus(root.contains(root.ownerDocument.activeElement), this.help), 0); });
    root.createDiv({ cls: "tl-panel-bar" });
    const cols = root.createDiv({ cls: "tl-panel-cols" });
    splitLine(cols.createDiv({ cls: "tl-panel-split", attr: { "aria-label": T("拖动调两栏宽窄，双击回到一半一半", "Drag to change the two widths, double-click for half and half") } }), cols, () => this.root);
    root.createDiv({ cls: "tl-panel-keys" });
    this.draw();
    return { dom: root, destroy: () => { this.root = null; this.boxes.clear(); this.help = false; this.height.forget(); if (this.tick !== null) { window.clearInterval(this.tick); this.tick = null; } } };
  }

  /** Obsidian's status bar floats over the lower right of the window: the panel keeps its lowest line above it. */
  private clearBar() {
    this.view.requestMeasure({ key: "tl-panel-bar", read: () => {
      const root = this.root, bar = root?.ownerDocument.querySelector<HTMLElement>(".status-bar");
      if (!root || !bar || !bar.getClientRects().length) return 0;
      const a = root.getBoundingClientRect(), b = bar.getBoundingClientRect();
      if (!(b.left < a.right && b.right > a.left && b.top < a.bottom)) return 0;
      // The keys line is on the left (user 12-19): the status bar may sit beside its words, only not over them or above it
      const keys = root.querySelector<HTMLElement>(".tl-panel-keys:not(.is-all)"), r = keys?.ownerDocument.createRange();
      r?.selectNodeContents(keys!);
      const words = r?.getBoundingClientRect(), beside = !!keys && !!words && words.width > 0 && b.left > words.right + 8;
      return Math.max(0, Math.ceil(a.bottom - b.top) - (beside ? keys.offsetHeight + 3 : 0));
    }, write: (h: number) => { this.root?.setCssProps({ "--tl-panel-under": `${h}px` }); } });
  }

  private showing = "";
  private height = new PanelHeight(this.view, () => this.root);

  /** What a column's title says, and Stop while its follow-up is being answered. */
  private doing(talk: number): { status: string; busy: boolean; running: boolean } {
    const v = this.host.view(talk), l = v.live, busy = !!l && (l.state === "running" || l.state === "queued");
    const doing = l && l.state !== "ready" ? talkStatus(v) : v.asks || l?.asked ? T("AI 在问你", "AI asks you") : "";
    return { status: colStatus(v.rounds.length, doing), busy, running: l?.state === "running" };
  }

  draw() {
    const root = this.root;
    if (!root) return;
    // Too narrow for two (a column under ~320 px): only the active one; the others stay chips, digits and Alt+← → switch
    const p = this.state, all = columns(p, this.inline), narrow = this.view.dom.clientWidth > 0 && this.view.dom.clientWidth < NARROW;
    const cols = narrow && all.length > 1 ? [p.active !== null && all.includes(p.active) ? p.active : all[0]] : all;
    if (cols.join() !== this.showing) { this.showing = cols.join(); this.height.forget(); }
    root.toggleClass("is-zoom", p.zoom !== null && cols.length === 1);
    // One discussion: as wide as the note's text; two: half as wide again, centred on it (user 12-18)
    root.toggleClass("is-single", cols.length === 1 && p.zoom === null);
    root.toggleClass("is-alone", this.items.length === 1);
    root.toggleClass("is-narrow", narrow); // the chips show their numbers only, on one line (user 12-19)
    root.toggleClass("is-help", this.help);
    const split = clampSplit(Number(window.localStorage?.getItem(PANEL_SPLIT_KEY) ?? 0.5) || 0.5);
    if (!root.hasClass("is-splitting")) root.querySelector<HTMLElement>(".tl-panel-cols")?.setCssProps({ "--tl-split": String(split), "--tl-cols": colsCss(cols.length, split) });
    this.clearBar();
    this.height.apply(this.help);
    const bar = root.querySelector<HTMLElement>(".tl-panel-bar"), colsEl = root.querySelector<HTMLElement>(".tl-panel-cols"), keys = root.querySelector<HTMLElement>(".tl-panel-keys");
    if (!bar || !colsEl || !keys) return;
    drawBar(bar, p, this.items, cols, this.inline, a => this.act(a));
    keysLine(keys, p.zoom !== null, this.help);
    // Columns: kept when they stay (what you typed and the light in the answers stay put), made for new ones
    for (const [talk, b] of this.boxes) if (!cols.includes(talk)) { b.dom.closest(".tl-panel-col")?.remove(); this.boxes.delete(talk); }
    const pet = this.host.pet();
    cols.forEach((talk, i) => {
      const it = this.items.find(x => x.talk === talk);
      if (!it) return;
      let col = colsEl.querySelector<HTMLElement>(`.tl-panel-col[data-talk="${talk}"]`);
      if (!col) {
        col = createDiv({ cls: "tl-panel-col", attr: { "data-talk": String(talk) } });
        col.createDiv({ cls: "tl-panel-colhead" });
        const box = boxFor(this.view, talk, this.inserting, pet && p.active === talk);
        col.appendChild(box.dom);
        this.boxes.set(talk, box);
        // Only after the click has put the keys where it meant to (redrawing first took the line you clicked away)
        for (const on of ["focusin", "pointerdown"]) col.addEventListener(on, () => window.setTimeout(() => this.act({ do: "focus", talk }), 0));
      }
      // (after the line between the columns, which is always the first child)
      if (colsEl.children[i + 1] !== col) colsEl.insertBefore(col, colsEl.children[i + 1] ?? null);
      col.toggleClass("is-active", p.active === talk);
      const head = col.querySelector<HTMLElement>(".tl-panel-colhead"), d = this.doing(talk);
      if (head) drawColHead(head, p, it, d.status, a => this.act(a), d.busy ? () => this.host.stop(talk) : undefined);
      this.boxes.get(talk)?.update(pet && p.active === talk);
    });
    // The seconds of an answer being written go on (once a second, only while one is)
    const running = cols.some(t => this.doing(t).running);
    root.toggleClass("is-writing", cols.some(t => this.doing(t).busy));
    if (running && this.tick === null) this.tick = window.setInterval(() => this.heads(), 1000);
    else if (!running && this.tick !== null) { window.clearInterval(this.tick); this.tick = null; }
  }

  /** Only the title lines again (the seconds). */
  private heads() {
    const root = this.root;
    if (!root) return;
    for (const talk of columns(this.state, this.inline)) {
      const it = this.items.find(x => x.talk === talk), head = root.querySelector<HTMLElement>(`.tl-panel-col[data-talk="${talk}"] .tl-panel-colhead`);
      if (!it || !head) continue;
      const d = this.doing(talk);
      drawColHead(head, this.state, it, d.status, a => this.act(a), d.busy ? () => this.host.stop(talk) : undefined);
    }
  }

  destroy() { ctls.delete(this.view); }
}

export function makeReadyPanel(host: PanelHost): Extension {
  return [shown, ViewPlugin.define(view => new PanelCtl(view, host))];
}
