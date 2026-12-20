// How tall the side-by-side panel is (user 12-19). As tall as what it shows, at most a quarter of the editor while
// you write in the note; while you are in it (reading, picking, the preview of what you kept, all the keys) up to 40%,
// back to a quarter once you leave it. It never shrinks while you are in it or while an answer is being written, so
// nothing jumps under your eyes. A height you dragged is kept on this device and wins over both.
import type { EditorView } from "@codemirror/view";
import { PANEL_HEIGHT_KEY, clampHeight, heightRange } from "./panel-dom";

/** While you are in the panel it may take this share of the editor. */
export const READING_SHARE = 0.4;

const lineOf = (view: EditorView) => view.defaultLineHeight || 24; // pixels per line of the note

export class PanelHeight {
  private tallest = 0;
  /** Focus is in the panel (or all the keys are shown): the larger share applies. */
  private inside = false;
  constructor(private view: EditorView, private root: () => HTMLElement | null) {}

  /** The most and least height and the usual share, for this editor now. */
  range() { return heightRange(this.view.scrollDOM.clientHeight + (this.root()?.offsetHeight ?? 0), lineOf(this.view)); }
  saved(): number | null { const v = Number(window.localStorage?.getItem(PANEL_HEIGHT_KEY)); return Number.isFinite(v) && v > 0 ? v : null; }

  /** Sets the height limits on the panel (called on every draw). */
  apply(help: boolean) {
    const root = this.root();
    if (!root) return;
    const r = this.range(), saved = this.saved(), editor = this.view.scrollDOM.clientHeight + root.offsetHeight;
    const usual = clampHeight(saved ?? r.start, r), reading = saved ?? clampHeight(Math.max(r.start, editor * READING_SHARE), r);
    const big = this.inside || help;
    root.setCssProps({ "--tl-panel-h": `${big ? Math.max(usual, reading) : usual}px` });
    root.toggleClass("is-reading", big);
    this.steady();
  }

  /** Focus came into the panel or left it: the share changes, and leaving lets it shrink back. */
  focus(inside: boolean, help: boolean) {
    if (inside === this.inside) return;
    this.inside = inside;
    if (!inside) this.forget();
    this.apply(help);
  }

  /** It may shrink again (other discussions shown, you left it, closed). */
  forget() { this.tallest = 0; this.root()?.setCssProps({ "--tl-panel-least": "0px" }); }

  /** Grows to fit, never shrinks back by itself. */
  private steady() {
    this.view.requestMeasure({ key: "tl-panel-steady", read: () => this.root()?.offsetHeight ?? 0, write: (h: number) => {
      const root = this.root();
      if (!root) return;
      this.tallest = Math.max(this.tallest, h);
      root.setCssProps({ "--tl-panel-least": `${this.tallest}px` });
    } });
  }

  /** Alt+↑ ↓ : two lines taller or lower (kept like a drag). */
  resize(dir: 1 | -1, help: boolean) {
    const root = this.root();
    if (!root) return;
    window.localStorage?.setItem(PANEL_HEIGHT_KEY, String(clampHeight(root.offsetHeight + dir * lineOf(this.view) * 2, this.range())));
    this.apply(help);
  }

  /** The top edge: drag for the height (kept on this device), double-click to forget it. */
  edge(edge: HTMLElement, redraw: () => void) {
    edge.addEventListener("pointerdown", e => {
      e.preventDefault();
      const startY = e.clientY, startH = this.root()?.offsetHeight ?? 0, r = this.range();
      const move = (m: PointerEvent) => { this.root()?.setCssProps({ "--tl-panel-h": `${clampHeight(startH + startY - m.clientY, r)}px` }); };
      const up = () => {
        edge.ownerDocument.removeEventListener("pointermove", move); edge.ownerDocument.removeEventListener("pointerup", up);
        const root = this.root();
        if (root) window.localStorage?.setItem(PANEL_HEIGHT_KEY, String(root.offsetHeight));
        this.forget();
        this.view.requestMeasure();
      };
      edge.ownerDocument.addEventListener("pointermove", move); edge.ownerDocument.addEventListener("pointerup", up);
    });
    edge.addEventListener("dblclick", () => { window.localStorage?.removeItem(PANEL_HEIGHT_KEY); this.forget(); redraw(); this.view.requestMeasure(); });
  }
}
