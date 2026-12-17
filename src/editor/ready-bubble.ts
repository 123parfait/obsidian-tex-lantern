// "It is ready" while you write on: when an answer is ready and its request has scrolled out of sight, a small bubble
// sits at the top (or bottom) edge of the editor, pointing the way: "↑ ✓ <request> ready ✕". A click goes there
// (and the bubble then offers the way back); ✕ closes it for that answer; left alone it just stays there quietly.
// While the request is on screen its green mark at the line end says it all, and no bubble shows.
import { EditorView, ViewPlugin, ViewUpdate } from "@codemirror/view";
import type { Extension } from "@codemirror/state";
import { T } from "../i18n";
import type { Task } from "../tasks/types";
import { openTask, taskMarks, taskRev } from "./task-marks";

/** Out of sight: above the visible part, or below it. */
type Side = "up" | "down";
interface Ready { id: number; request: string; to: number; side: Side; asks?: boolean }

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
  private closed = new Set<number>();
  /** Where you were before a click took you to an answer (the bubble offers the way back until you move on). */
  private back: number | null = null;
  private ready: Ready[] = [];

  /** Scrolling moves requests in and out of sight (it does not always redraw the editor). Nothing to do with no ready answer. */
  private onScroll = () => this.measure();
  constructor(private view: EditorView, private get: (id: number) => Task | undefined) {
    view.scrollDOM.addEventListener("scroll", this.onScroll, { passive: true });
    this.measure();
  }

  update(u: ViewUpdate) {
    if (this.back !== null && (u.docChanged || (u.selectionSet && !u.transactions.some(t => t.isUserEvent("select.bubble"))))) { this.back = null; this.draw(); }
    if (u.viewportChanged || u.geometryChanged || u.docChanged || u.startState.field(taskRev, false) !== u.state.field(taskRev, false) || u.startState.field(taskMarks, false) !== u.state.field(taskMarks, false)) this.measure();
  }

  /** Which ready answers are out of sight: read from the layout, at the editor's own time for that. */
  private measure() {
    const marks = this.view.state.field(taskMarks, false) ?? [];
    const candidates = marks.filter(m => this.get(m.id)?.state === "ready" && !this.closed.has(m.id));
    if (!candidates.length && !this.ready.length && this.back === null) return;
    this.view.requestMeasure({
      read: view => {
        const top = view.scrollDOM.scrollTop, bottom = top + view.scrollDOM.clientHeight, out: Ready[] = [];
        for (const m of candidates) {
          if (m.to > view.state.doc.length) continue;
          const b = view.lineBlockAt(m.to);
          const side: Side | null = b.bottom < top + 4 ? "up" : b.top > bottom - 4 ? "down" : null;
          if (side) out.push({ id: m.id, request: this.get(m.id)?.request ?? "", to: m.to, side, asks: !!this.get(m.id)?.asked });
        }
        return out;
      },
      write: out => { this.ready = out; this.draw(); },
    });
  }

  private draw() {
    if (!this.ready.length && this.back === null) { this.el?.remove(); this.el = null; return; }
    if (!this.el) { this.el = createDiv({ cls: "tl-bubble" }); this.view.dom.appendChild(this.el); }
    const el = this.el;
    el.empty();
    el.toggleClass("is-down", this.back === null && this.ready.every(r => r.side === "down"));
    const go = el.createSpan({ cls: "tl-bubble-go", text: this.back !== null ? T("↩ 回到刚才的位置", "↩ Back to where you were") : bubbleText(this.ready) });
    go.addEventListener("pointerdown", e => { e.preventDefault(); e.stopPropagation(); this.jump(); });
    const x = el.createSpan({ cls: "tl-bubble-x", text: "✕" });
    x.setAttribute("aria-label", T("不用提醒这个", "No reminder for this"));
    x.addEventListener("pointerdown", e => {
      e.preventDefault(); e.stopPropagation();
      if (this.back !== null) this.back = null; else for (const r of this.ready) this.closed.add(r.id);
      this.ready = this.back === null ? [] : this.ready;
      this.draw();
    });
  }

  /** To the newest ready answer (its request: the answer opens there), or back to where you were. */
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
      view.dispatch({ selection: { anchor: r.to }, effects: [openTask.of(null), EditorView.scrollIntoView(r.to, { y: "center" })], userEvent: "select.bubble" });
    }
    view.focus();
    this.draw();
  }

  destroy() { this.view.scrollDOM.removeEventListener("scroll", this.onScroll); this.el?.remove(); }
}

export function makeReadyBubble(get: (id: number) => Task | undefined): Extension {
  return ViewPlugin.define(view => new Bubble(view, get));
}
