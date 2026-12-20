// "It is ready" while you write on: when an answer is ready and its request has scrolled out of sight, a small bubble
// sits at the top (or bottom) edge of the editor, pointing the way: "↑ ✓ <request> ready ✕". A click goes there
// (and the bubble then offers the way back); ✕ closes it for that answer; left alone it just stays there quietly.
// While the request is on screen its green mark at the line end says it all, and no bubble shows.
// An answer to a question asked in the box of an answer you took has no request line: it counts the same way, by
// the place of that answer, and a click opens its box there.
import { EditorView, ViewPlugin, ViewUpdate } from "@codemirror/view";
import type { Extension } from "@codemirror/state";
import { T } from "../i18n";
import type { Task } from "../tasks/types";
import { talkAnchors } from "./talk-anchors";
import { openTalk } from "./talk-ui";
import { openTask, taskMarks, taskRev } from "./task-marks";
import { ctlOf } from "./ready-panel";
import { platform } from "../platform";

/** Out of sight: above the visible part, or below it. */
type Side = "up" | "down";
interface Ready { key: string; request: string; to: number; side: Side; asks?: boolean; talk?: number }

/** What the bubble needs of the task service. */
export interface BubbleHost {
  get(id: number): Task | undefined;
  /** The discussion whose box a click opens at that request (undefined = a quick answer: its gray text shows). */
  boxOf(id: number): number | undefined;
  /** A new answer nobody looked at yet, in the box of an answer you took (undefined = none). */
  unread(talk: number): { request: string; asks: boolean } | undefined;
  /** false: ready discussions tell you only at their line (settings: 讨论好了怎么告诉你); the bubble stays away. */
  bubble?(): boolean;
}

const sigOf = (r: readonly Ready[]) => r.map(x => `${x.key}:${x.side}:${x.request}:${x.asks}`).join("|");

/** The bubble's words: one answer by its request, several by how many. */
export function bubbleText(ready: readonly Pick<Ready, "request" | "side" | "asks">[]): string {
  const arrow = ready.some(r => r.side === "up") ? "↑" : "↓";
  if (ready.length === 1) {
    const r = ready[0].request, short = r.length > 24 ? r.slice(0, 24) + "…" : r;
    // AI asked something back instead of answering: said so (it waits for your reply, not for Tab)
    if (ready[0].asks) return `${arrow} 💬 ${short || T("续写", "go on")} ` + T("AI 在问你", "AI asks you");
    return `${arrow} ✓ ${short || T("续写", "go on")} ` + T("好了", "ready");
  }
  return `${arrow} ✓ ` + T(`${ready.length} 个好了`, `${ready.length} ready`);
}

class Bubble {
  private el: HTMLElement | null = null;
  private closed = new Set<string>();
  /** Where you were before a click took you to an answer (the bubble offers the way back until you move on). */
  private back: number | null = null;
  private ready: Ready[] = [];
  /** Where the visible part of the editor is on screen: the bubble floats above everything in the note (tables too). */
  private box: { left: number; top: number; bottom: number; width: number } | null = null;
  /** The editor is out of sight (another tab, a closed pane): the bubble hides with it. */
  private seen = true;
  private watch?: IntersectionObserver;

  /** Scrolling moves requests in and out of sight (it does not always redraw the editor). Nothing to do with no ready answer. */
  private onScroll = () => this.measure();
  constructor(private view: EditorView, private host: BubbleHost) {
    view.scrollDOM.addEventListener("scroll", this.onScroll, { passive: true });
    if (typeof IntersectionObserver !== "undefined") {
      this.watch = new IntersectionObserver(list => { this.seen = list.some(x => x.isIntersecting); this.place(); });
      this.watch.observe(view.dom);
    }
    this.measure();
  }

  /** Where the editor was when the bubble was last drawn (it is placed against it). */
  private drawnBox = "";
  /** The panel was open last time this was drawn (it hides the bubble while it is open). */
  private panelWas = false;
  /** Ready discussions wait in the side-by-side panel: the bubble says how many and opens it. */
  private panel() { const c = ctlOf(this.view); return c ? { c, n: c.items.filter(i => !c.inline.includes(i.talk)).length } : null; }

  update(u: ViewUpdate) {
    const open = !!ctlOf(this.view)?.state.open;
    if (open !== this.panelWas) { this.panelWas = open; this.draw(); }
    if (this.back !== null && (u.docChanged || (u.selectionSet && !u.transactions.some(t => t.isUserEvent("select.bubble"))))) { this.back = null; this.draw(); }
    if (u.viewportChanged || u.geometryChanged || u.docChanged || u.startState.field(taskRev, false) !== u.state.field(taskRev, false) || u.startState.field(taskMarks, false) !== u.state.field(taskMarks, false) || u.startState.field(talkAnchors, false) !== u.state.field(talkAnchors, false)) this.measure();
  }

  /** Which ready answers are out of sight: read from the layout, at the editor's own time for that. */
  private measure() {
    const { host } = this, state = this.view.state, candidates: Omit<Ready, "side">[] = [];
    if (host.bubble?.() === false) { if (this.ready.length) { this.ready = []; this.draw(); } return; }
    for (const m of state.field(taskMarks, false) ?? []) {
      const t = host.get(m.id);
      if (t?.state === "ready" && !this.closed.has("t" + m.id)) candidates.push({ key: "t" + m.id, request: t.request, to: m.to, asks: !!t.asked, talk: host.boxOf(m.id) });
    }
    for (const a of state.field(talkAnchors, false) ?? []) {
      const u = host.unread(a.talk);
      if (u && !this.closed.has("d" + a.talk)) candidates.push({ key: "d" + a.talk, request: u.request, to: a.to, asks: u.asks, talk: a.talk });
    }
    if (!candidates.length && !this.ready.length && this.back === null) return;
    this.view.requestMeasure({
      read: view => {
        const top = view.scrollDOM.scrollTop, bottom = top + view.scrollDOM.clientHeight, out: Ready[] = [];
        const r = view.scrollDOM.getBoundingClientRect();
        this.box = r.width && r.height ? { left: r.left, top: r.top, bottom: r.top + view.scrollDOM.clientHeight, width: view.scrollDOM.clientWidth } : null;
        for (const c of candidates) {
          if (c.to > view.state.doc.length) continue;
          const b = view.lineBlockAt(c.to);
          const side: Side | null = b.bottom < top + 4 ? "up" : b.top > bottom - 4 ? "down" : null;
          if (side) out.push({ ...c, side });
        }
        return out;
      },
      // Drawn again only when what it says changes (not on every keystroke while a request waits out of sight)
      write: out => { const was = sigOf(this.ready), box = JSON.stringify(this.box); this.ready = out; if (sigOf(out) !== was || box !== this.drawnBox || !this.el !== !out.length) { this.drawnBox = box; this.draw(); } },
    });
  }

  private draw() {
    const panel = this.panel();
    if ((!this.ready.length && this.back === null) || panel?.c.state.open) { if (panel) panel.c.offered = false; this.el?.remove(); this.el = null; return; }
    // A discussion among them: they wait in the panel, the bubble opens it ("2 discussions ready · Alt+/")
    const toPanel = this.back === null && !!panel && panel.n > 0 && this.ready.some(r => r.talk !== undefined);
    if (panel) panel.c.offered = toPanel;
    // On its own layer over the page, not inside the note: nothing drawn in the note (a table, its scroll bar) covers it
    if (!this.el) { this.el = this.view.dom.ownerDocument.body.createDiv({ cls: "tl-bubble" }); }
    const el = this.el;
    el.empty();
    el.toggleClass("is-down", this.back === null && this.ready.every(r => r.side === "down"));
    const word = toPanel && panel ? T(`✓ ${panel.n} 个讨论好了`, `✓ ${panel.n} discussion${panel.n === 1 ? "" : "s"} ready`) + (platform.keyLabels.ai ? ` · ${platform.keyLabels.ai}` : "") : "";
    const go = el.createSpan({ cls: "tl-bubble-go", text: this.back !== null ? T("↩ 回到刚才的位置", "↩ Back to where you were") : word || bubbleText(this.ready) });
    go.addEventListener("pointerdown", e => { e.preventDefault(); e.stopPropagation(); if (toPanel && panel) panel.c.open(); else this.jump(); });
    // The words open the panel; a small ↗ goes straight to the place, as the bubble did before (user 12-19)
    if (toPanel) {
      const to = el.createSpan({ cls: "tl-bubble-jump", text: "↗" });
      to.setAttribute("aria-label", T("跳到原处", "Go to its place"));
      to.addEventListener("pointerdown", e => { e.preventDefault(); e.stopPropagation(); this.jump(); });
    }
    const x = el.createSpan({ cls: "tl-bubble-x", text: "✕" });
    x.setAttribute("aria-label", T("不用提醒这个", "No reminder for this"));
    this.place();
    x.addEventListener("pointerdown", e => {
      e.preventDefault(); e.stopPropagation();
      if (this.back !== null) this.back = null; else for (const r of this.ready) this.closed.add(r.key);
      this.ready = this.back === null ? [] : this.ready;
      this.draw();
    });
  }

  /** To the newest ready answer (its request: the answer shows there, a discussion opens its box), or back to where you were. */
  private jump() {
    const view = this.view;
    if (this.back !== null) {
      const to = Math.min(this.back, view.state.doc.length);
      this.back = null;
      view.dispatch({ selection: { anchor: to }, scrollIntoView: true, userEvent: "select.bubble" });
    } else {
      const r = this.ready[this.ready.length - 1];
      if (!r) return;
      this.back = view.state.selection.main.head;
      view.dispatch({ selection: { anchor: r.to }, effects: [openTask.of(null), ...(r.talk === undefined ? [] : [openTalk.of(r.talk)]), EditorView.scrollIntoView(r.to, { y: "center" })], userEvent: "select.bubble" });
    }
    view.focus();
    this.draw();
  }

  /** Over the visible part of its editor, at the top or bottom edge (above the editor's own scroll bar). */
  private place() {
    const el = this.el, b = this.box;
    if (!el) return;
    el.toggleClass("is-hidden", !b || !this.seen || !this.view.dom.isConnected);
    if (!b) return;
    const win = this.view.dom.ownerDocument.defaultView, h = win?.innerHeight ?? 0;
    el.setCssProps({ "--tl-bubble-x": `${Math.round(b.left + b.width / 2)}px`, "--tl-bubble-top": `${Math.round(b.top + 8)}px`, "--tl-bubble-bottom": `${Math.round(h - b.bottom + 8)}px` });
  }

  destroy() { this.view.scrollDOM.removeEventListener("scroll", this.onScroll); this.watch?.disconnect(); this.el?.remove(); }
}

export function makeReadyBubble(host: BubbleHost): Extension {
  return ViewPlugin.define(view => new Bubble(view, host));
}
