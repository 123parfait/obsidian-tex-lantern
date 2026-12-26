// How tall the side-by-side panel is (user 12-19). As tall as what it shows, at most a quarter of the editor while
// you write in the note; while you are in it (reading, picking, the preview of what you kept, all the keys) up to 40%,
// back to a quarter once you leave it. It never shrinks while you are in it or while an answer is being written, so
// nothing jumps under your eyes. A height you dragged is kept on this device and wins over both.
import type { EditorView } from "@codemirror/view";
import { platform } from "../platform";
import { PANEL_HEIGHT_KEY, clampHeight, heightRange } from "./panel-dom";

/** 一行模式 (spec v0.9 T6): the panel dragged down past its least height stays one line; kept on this device. */
export const ONE_LINE_KEY = "tex-lantern-panel-oneline";
/** Dragged below this share of the least height → one line. */
const ONE_LINE_AT = 0.6;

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
  /** One line (never on a phone: there the panel is the list). */
  oneLine(): boolean { return !platform.touch && !this.peek && window.localStorage?.getItem(ONE_LINE_KEY) === "1"; }
  /** One discussion of the line opened for a look: Esc goes back to the line (spec v0.9 T6). */
  peek = false;
  expand() { window.localStorage?.removeItem(ONE_LINE_KEY); this.peek = false; this.forget(); }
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
  edge(edge: HTMLElement, redraw: () => void, close: () => void) {
    edge.addEventListener("pointerdown", e => {
      e.preventDefault();
      const startY = e.clientY, startH = this.root()?.offsetHeight ?? 0, r = this.range();
      let low = false, lastY = startY;
      const move = (m: PointerEvent) => { lastY = m.clientY; const h = startH + startY - m.clientY; low = !platform.touch && h < r.min * ONE_LINE_AT; this.root()?.toggleClass("is-going-low", low); this.root()?.setCssProps({ "--tl-panel-h": `${clampHeight(h, r)}px` }); };
      const up = () => {
        edge.ownerDocument.removeEventListener("pointermove", move); edge.ownerDocument.removeEventListener("pointerup", up);
        const root = this.root();
        root?.removeClass("is-going-low");
        // 一行 → 再往下收就关掉 (spec v0.9 T6)
        if (root?.hasClass("is-oneline")) { if (lastY - startY > 16) close(); return; }
        if (low) window.localStorage?.setItem(ONE_LINE_KEY, "1");
        else { window.localStorage?.removeItem(ONE_LINE_KEY); if (root && !root.hasClass("is-oneline")) window.localStorage?.setItem(PANEL_HEIGHT_KEY, String(root.offsetHeight)); }
        this.forget();
        redraw();
        this.view.requestMeasure();
      };
      edge.ownerDocument.addEventListener("pointermove", move); edge.ownerDocument.addEventListener("pointerup", up);
    });
    edge.addEventListener("dblclick", () => { window.localStorage?.removeItem(PANEL_HEIGHT_KEY); this.forget(); redraw(); this.view.requestMeasure(); });
  }
}

/** Obsidian's status bar floats over the lower right of the window: the panel keeps its lowest line above it. */
export function clearStatusBar(view: EditorView, rootOf: () => HTMLElement | null) {
  view.requestMeasure({ key: "tl-panel-bar", read: () => {
    const root = rootOf(), bar = root?.ownerDocument.querySelector<HTMLElement>(".status-bar");
    if (!root || !bar || !bar.getClientRects().length) return 0;
    const a = root.getBoundingClientRect(), b = bar.getBoundingClientRect();
    if (!(b.left < a.right && b.right > a.left && b.top < a.bottom)) return 0;
    // The keys line is on the left (user 12-19): the status bar may sit beside its words, only not over them or above it
    const keys = root.querySelector<HTMLElement>(".tl-panel-keys:not(.is-all)"), r = keys?.ownerDocument.createRange();
    r?.selectNodeContents(keys!);
    const words = r?.getBoundingClientRect(), beside = !!keys && !!words && words.width > 0 && b.left > words.right + 8;
    return Math.max(0, Math.ceil(a.bottom - b.top) - (beside ? keys.offsetHeight + 3 : 0));
  }, write: (h: number) => { rootOf()?.setCssProps({ "--tl-panel-under": `${h}px` }); } });
}
