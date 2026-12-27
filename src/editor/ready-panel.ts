// The one panel of this note's discussions (0.5.2 side by side; since S4+ with the list, design boards 8–9). Its top
// row has three tabs: 好了 = the side-by-side columns (each one the whole discussion box, the same state as in place;
// the rest are chips), 正在想 and 以前的 = the list (editor/past-panel.ts). 钉住 keeps it up (editor/panel-pin.ts). One discussion is
// in one place at a time (editor/panel-state.ts): with the cursor back at its request it opens there and leaves the
// panel; the cursor leaves → it is back. The panel never moves your cursor or what you see of the note.
import { StateEffect, StateField } from "@codemirror/state";
import type { Extension } from "@codemirror/state";
import { EditorView, Panel, ViewPlugin, ViewUpdate, showPanel } from "@codemirror/view";
import { T } from "../i18n";
import { platform } from "../platform";
import { PanelAct, ReadyItem, splitLine, toldLine, placeWords } from "./panel-dom";
import { listBar, drawPanel } from "./panel-draw";
import { PanelHeight, clearStatusBar } from "./panel-height";
import { EMPTY_PANEL, PanelState, bring, closePanel, labelOf, openPanel, syncReady } from "./panel-state";
import { TalkBlockHost } from "./talk-block";
import { PastList, type PastTab, pastHostOf } from "./past-panel";
import { panelPinned, pinTalk } from "./panel-pin"; import { help, panelAct, panelKey } from "./panel-keys"; import type { Lamp } from "./lamps";
import { openTalk, talkBlocks, talkUi } from "./talk-ui";
import { openTask, taskRev } from "./task-marks";
const changed = (u: ViewUpdate, f: StateField<unknown>) => u.startState.field(f, false) !== u.state.field(f, false);

/** What the panel needs of the task service: the boxes' host, and the ready discussions of an editor. */
export interface PanelHost extends TalkBlockHost { ready(state: EditorView["state"], pinned?: ReadonlySet<number>): ReadyItem[]; /** Discussions that failed (一行模式 shows them too). */ failed?(state: EditorView["state"]): Lamp[] }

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
/** Up or down: this note's discussions (the command 「本篇的讨论」, the right-click menu). True when it is up now. */
export function togglePast(view: EditorView, on?: boolean): boolean {
  const c = ctls.get(view);
  if (c) { if (on ?? !c.visible()) c.openAll(); else c.hide(); }
  return !!c?.visible();
}
export const pastShown = (view: EditorView) => !!ctls.get(view)?.visible();
export const phoneSized = (view: EditorView) => platform.touch && Math.min(view.dom.clientWidth || 9999, window.innerWidth || 9999) < 600;

export class PanelCtl {
  state: PanelState = EMPTY_PANEL;
  items: ReadyItem[] = [];
  inline: number[] = [];
  private sig = ""; root: HTMLElement | null = null; boxes = new Map<number, { dom: HTMLElement; update(pet: boolean): void }>();
  /** The tab shown: 好了 = the columns, the others the list; listOn = the panel is up for the list alone. */
  tab: PastTab = "fresh";
  listOn = false;
  /** Discussions pinned into it from their place (钉到面板), shown as columns while AI is still at them. */
  pins = new Set<number>(); closed = new Set<number>(); // closed with ✕ / X: out of the panel until it is put away
  list: PastList | null = null;
  /** Up at all: columns, or the list. */
  visible() { return this.state.open || this.listOn; }
  inList() { return this.listOn && (this.tab !== "fresh" || !this.state.open); }

  /** The boxes' host, with "put into the note" saying afterwards where it went (the cursor never moves for it). */
  inserting: TalkBlockHost;
  constructor(readonly view: EditorView, readonly host: PanelHost) {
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
    // A column you asked more in stays a column while AI answers (real-device test 12-23: it went to a chip)
    const keep = new Set([...this.pins, ...(this.state.open ? this.state.order.filter(t => !this.state.min.includes(t)) : [])]);
    this.items = this.host.ready(st, keep).filter(i => !this.closed.has(i.talk));
    for (const t of this.pins) if (!this.items.some(i => i.talk === t)) this.pins.delete(t); // taken, gone: not pinned any more
    this.inline = talkBlocks(st, this.host).filter(b => b.open).map(b => b.talk);
    this.state = syncReady(this.state, this.items.map(i => i.talk));
  }

  update(u: ViewUpdate) {
    const was = this.visible(), root = this.root, had = !!root && root.contains(root.ownerDocument.activeElement), sig = this.sig;
    for (const tr of u.transactions) for (const e of tr.effects) if (e.is(pinTalk)) this.pins.add(e.value);
    this.read();
    for (const tr of u.transactions) for (const e of tr.effects) if (e.is(pinTalk)) { this.state = bring({ ...this.state, open: true }, e.value, this.inline); this.tab = "fresh"; }
    // 固定: its last column leaving leaves the list up instead of folding away. It never comes up by itself (spec v0.9 T6)
    if (panelPinned() && was && !this.visible()) this.toList();
    this.list?.update(u, this.inList());
    // Typing in the note changes nothing in the panel: it is drawn again only when what it shows changes (user 12-19)
    this.sig = this.items.map(i => `${i.talk}:${i.asks}:${i.request}`).join("|") + "#" + this.inline.join();
    if (was !== this.visible()) this.show(this.visible());
    else if (this.state.open && !this.inList() && (sig !== this.sig || changed(u, taskRev) || changed(u, talkUi))) this.draw();
    else if (this.state.open && u.geometryChanged) this.clearBar();
    // The column you were in went (its answer was put in, or it opened in place): the keys stay in the panel, or go back to the note
    if (had && root && !root.contains(root.ownerDocument.activeElement)) { if (this.inList()) this.list?.focusSoon(); else if (this.state.open) this.focusActive(); else if (!u.view.hasFocus) this.view.focus(); }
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
    const was = this.visible();
    this.state = next;
    if (!next.open && panelPinned() && was) this.toList();
    if (was !== this.visible()) this.show(this.visible()); else this.draw();
  }
  /** The list on the tab that says the most: what waits for you, what is at work, else the earlier ones. */
  toList(t?: PastTab) { this.listOn = true; this.tab = t ?? this.firstTab(); this.list?.show(this.tab); }
  firstTab(noFresh = false): PastTab { const rows = this.view.state.facet(pastHostOf)?.rows(this.view) ?? [], has = (k: string[]) => rows.some(r => k.includes(r.kind)); return !noFresh && has(["fresh"]) ? "fresh" : has(["think", "fail"]) ? "think" : "past"; }
  /** Something to show in a column: ready, and not open at its place already (then nothing in the panel could have the keys: the list does). */
  private cols() { return this.items.some(i => !this.inline.includes(i.talk)); }
  /** A tab in the top row (or Tab in the list): 好了 brings the columns back when there are any. */
  showTab(t: PastTab) {
    const was = this.visible();
    this.tab = t;
    if (t === "fresh" && this.cols()) { this.state = openPanel(this.state, this.inline); this.listOn = false; }
    else { if (t === "fresh") this.state = closePanel(this.state); this.listOn = true; this.list?.show(t); }
    if (was !== this.visible()) this.show(this.visible()); else this.draw();
    window.setTimeout(() => { if (this.inList()) this.list?.focusSoon(); else this.focusActive(); }, 0);
  }
  /** The command, the right-click menu: up on the columns when something is ready, else on the list. */
  openAll() { this.read(); if (this.cols() && !phoneSized(this.view)) { this.tab = "fresh"; this.open(); } else { const was = this.visible(); this.state = closePanel(this.state); this.toList(); if (!was) this.show(true); else this.draw(); window.setTimeout(() => this.list?.focusSoon(), 0); } }
  private show(on: boolean) { window.setTimeout(() => { try { this.view.dispatch({ effects: showIt.of(on) }); if (on) this.clearBar(); } catch { /* closing */ } }, 0); }

  /** The bubble offers the panel now (then the AI key opens it); all the keys are shown (? shows and hides them, Esc hides them first). */
  offered = false;
  help = false;
  /** Ticks the seconds of a column being answered. */
  tick: number | null = null;

  /** Open it; the keys go to its active column (into its answers, to pick). */
  open() { this.read(); this.tab = "fresh"; this.listOn = false; this.set(openPanel(this.state, this.inline)); this.focusActive(); }
  /** The answers of the active column get the keys (once it is drawn). */
  focusActive() {
    window.setTimeout(() => {
      const t = this.state.active, ask = this.lastIn?.talk === t && this.lastIn.ask;
      this.root?.querySelector<HTMLElement>(`.tl-panel-col[data-talk="${t}"] ${ask ? ".tl-talk-input" : ".tl-talk-body"}`)?.focus({ preventScroll: true });
    }, 0);
  }

  /** The panel's own keys (editor/panel-keys.ts). */
  private key = (e: KeyboardEvent) => panelKey(this, e);
  told(label: string, place: string) { toldLine(this.view, label, place); }
  hide() { if (this.height.peek) { this.height.peek = false; this.height.forget(); this.draw(); this.view.focus(); return; } const was = this.visible(); this.closed.clear(); this.listOn = false; this.list?.reset(); this.state = closePanel(this.state); if (was) this.show(false); this.view.focus(); }

  /** A click in the panel (editor/panel-keys.ts). */
  act(a: PanelAct) { panelAct(this, a); }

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
    root.addEventListener("tl-keys", () => help(this, !this.help));
    this.height.edge(root.createDiv({ cls: "tl-panel-edge", attr: { "aria-label": T("拖动调高度，双击回到默认", "Drag to change the height, double-click for the default") } }), () => this.draw(), () => this.hide());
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
    const host = this.view.state.facet(pastHostOf), list = root.createDiv({ cls: "tl-past-list", attr: { tabindex: "0", role: "listbox", "aria-label": T("这篇笔记的讨论", "Discussions of this note") } });
    this.list = host ? new PastList(this.view, host, list, { close: () => this.hide(), tab: t => this.showTab(t), changed: () => listBar(this) }) : null;
    if (this.listOn) this.list?.show(this.tab);
    root.createDiv({ cls: "tl-panel-keys" });
    root.createDiv({ cls: "tl-past-foot" }); // where they are kept: host.where(), when the list is drawn
    this.draw();
    let holder: HTMLElement | null = null; // CodeMirror's own strip of panels: it gets the note's background while this one is in it
    return { dom: root, mount: () => { holder = root.parentElement; holder?.addClass("tl-panel-holder"); }, destroy: () => { holder?.removeClass("tl-panel-holder"); this.list?.reset(); this.list = null; this.root = null; this.boxes.clear(); this.help = false; this.height.forget(); if (this.tick !== null) { window.clearInterval(this.tick); this.tick = null; } } };
  }

  clearBar() { clearStatusBar(this.view, () => this.root); }

  showing = "";
  height = new PanelHeight(this.view, () => this.root);

  /** Drawing gives the keys back to a box that is built again: that is not you going into its column. */
  drawing = false;
  draw() { this.drawing = true; try { drawPanel(this); } finally { this.drawing = false; } }

  destroy() { ctls.delete(this.view); }
}

export function makeReadyPanel(host: PanelHost): Extension {
  return [shown, ViewPlugin.define(view => new PanelCtl(view, host))];
}
