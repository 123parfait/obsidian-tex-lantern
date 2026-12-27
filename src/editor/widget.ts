// The gray text of the suggestions made without AI, after the cursor, and the small box under it (hint + rendered
// preview). An answer of AI never uses it (editor/answer-view.ts).
import { EditorState } from "@codemirror/state";
import { EditorView, WidgetType } from "@codemirror/view";
import { platform } from "../platform";
import { MathCtx, Preview, Suggestion, contextAt } from "../core";
import { T, withKeys } from "../i18n";
import { keepInside, placeAgain } from "./box-place";

/** Fills in what the line/formula will look like once a suggestion is accepted. */
export function attachPreview(state: EditorState, items: Suggestion[], ctx?: MathCtx) {
  const pos = state.selection.main.head;
  const doc = state.doc;
  ctx ??= contextAt(doc, pos);
  const line = doc.lineAt(pos);
  for (const s of items) {
    if (s.preview || s.id === "learned-word" || s.id === "learned-phrase") continue;
    const text = s.insert.replace(/§/g, "");
    if (ctx.mode !== "none") {
      let end: number;
      if (ctx.mode === "inline") { const i = line.text.indexOf("$", pos - line.from); end = i < 0 ? line.to : line.from + i; }
      else { const i = doc.sliceString(pos, Math.min(doc.length, pos + 2000)).indexOf("$$"); end = i < 0 ? Math.min(doc.length, pos + 300) : pos + i; }
      // A suggestion that closes the formula ($ or $$) ends the preview there: the $ is not part of it
      const close = text.indexOf(ctx.mode === "inline" ? "$" : "$$");
      const body = close < 0 ? text + doc.sliceString(s.to ?? s.pos, end) : text.slice(0, close);
      const tex = (doc.sliceString(ctx.start, s.from) + body).replace(/\{\s*\}/g, "{\\square}");
      if (tex.trim()) s.preview = { tex, display: ctx.mode === "display" };
    } else if (text) {
      const md = sampleNodes(doc.sliceString(line.from, s.from) + text + doc.sliceString(s.to ?? s.pos, line.to));
      s.preview = { md: platform.touch ? boxedCells(md) : md };
    }
  }
}

/**
 * A flowchart template with its boxes still empty (A[] --> B[]) is an error to Mermaid: the preview names each box
 * after itself (A[A]), and any other empty place gets a sample word (a mind map with nothing in its middle: user test
 * 12-25); the note keeps the empty boxes to fill (real-device test 12-23).
 */
export const sampleNodes = (md: string) => (/```mermaid/.test(md) ? md.replace(/\b([A-Za-z]\w*)\[\s*\]/g, "$1[$1]").replace(/\(\(\s*\)\)/g, `((${T("主题", "Topic")}))`)
  .replace(/^(\s*class|.*-->)[ \t]*$/gm, "$1 A").replace(/^(\s*)(\|\|--)/gm, "$1A $2") : md);

/** On a phone the empty cells of a matrix show as boxes: the preview is all there is of it before you take it. */
export const boxedCells = (md: string) => md.replace(/(\\begin\{[bpvBV]?matrix\})([\s\S]*?)(\\end\{[bpvBV]?matrix\})/g, (_m, a: string, body: string, b: string) =>
  a + body.split("\\\\").map(row => row.split("&").map(c => (c.trim() ? c : " \\square ")).join("&")).join("\\\\") + b);

/** Draws a preview; what it gives back is done once everything is drawn (math may come a moment later). */
type Renderer = (el: HTMLElement, p: Preview) => Promise<unknown> | undefined;
let renderPreview: Renderer | null = null;
export function setPreviewRenderer(r: Renderer) { renderPreview = r; }
/** The preview box's size as you dragged it (null = it fits its content), and how to keep a new one. */
let boxSize: { get(): { w: number; h: number } | null; set(s: { w: number; h: number } | null): void } | null = null;
export function setBoxSize(b: typeof boxSize) { boxSize = b; }

/** More than one short formula or line: worth a box of another size. (x² in a box with a corner to drag: 12-26.) */
export const isLarge = (p: Preview) => { const t = p.md ?? p.tex ?? ""; return t.length > 80 || /\n|!\[|\\begin|\\\\/.test(t.trim()); };

/**
 * A box with a large preview can be dragged bigger or smaller at its bottom-right corner (the content wraps to fit);
 * the size is kept for the next ones. A double click gives back the size that fits the content.
 */
function sizable(h: HTMLElement, p: Preview) {
  if (platform.touch || !boxSize || !isLarge(p)) return;
  const b = boxSize;
  h.addClass("tl-sizable");
  const apply = (sz: { w: number; h: number } | null) => {
    h.toggleClass("tl-sized", !!sz);
    h.setCssProps(sz ? { "--tl-box-w": `${sz.w}px`, "--tl-box-h": `${sz.h}px` } : { "--tl-box-w": "", "--tl-box-h": "" });
  };
  apply(b.get());
  h.addEventListener("pointerdown", e => {
    e.stopPropagation(); // dragging the box is not a click in the note
    const w0 = h.offsetWidth, h0 = h.offsetHeight;
    const up = () => {
      window.removeEventListener("pointerup", up);
      if (h.offsetWidth !== w0 || h.offsetHeight !== h0) { b.set({ w: h.offsetWidth, h: h.offsetHeight }); h.addClass("tl-sized"); }
    };
    window.addEventListener("pointerup", up);
  });
  h.addEventListener("dblclick", e => { e.stopPropagation(); b.set(null); apply(null); });
}

/** Render a preview into an element (used by the live formula preview too). */
export const renderPreviewInto = (el: HTMLElement, p: Preview) => renderPreview?.(el, p);
/** Rendered previews can be drawn (not in tests, where there is no Obsidian). */
export const canRenderPreview = () => renderPreview !== null;

/** The gray text as shown. A long one that also has a preview below (a table, a matrix) is cut short,
 *  so it stays on the line; the preview shows the whole thing. */
export function ghostLabel(text: string, replace: boolean, hasPreview: boolean): string {
  const full = (replace ? " → " : "") + text.replace(/§/g, "").replace(/\n/g, " ↵ ");
  const chars = Array.from(full);
  return hasPreview && chars.length > 36 ? chars.slice(0, 28).join("").trimEnd() + " …" : full;
}

/** What each of them on screen shows. */
const drawn = new WeakMap<HTMLElement, GhostWidget>();

export class GhostWidget extends WidgetType {
  constructor(readonly text: string, readonly replace: boolean, readonly hint: string, readonly more: string, readonly preview?: Preview,
    readonly busy = false,
    /** Where it stands. The box is placed again when the cursor moved on (near the right edge it must not run out of the note while you type). */
    readonly at = 0,
    /** What a request would send along, one line under the hint. */
    readonly sends = "") { super(); }
  eq(o: GhostWidget) { return o.at === this.at && this.looksLike(o); }
  /** Moved on, and nothing else: the same box, not drawn anew (a preview would flicker), in its new place. */
  updateDOM(dom: HTMLElement, view: EditorView) {
    const was = drawn.get(dom);
    if (!was || !this.looksLike(was) || (platform.touch && !this.preview)) return false;
    drawn.set(dom, this);
    placeAgain(view, dom);
    return true;
  }
  private looksLike(o: GhostWidget) {
    return o.text === this.text && o.hint === this.hint && o.replace === this.replace && o.more === this.more
      && o.preview?.tex === this.preview?.tex && o.preview?.md === this.preview?.md && o.busy === this.busy && o.sends === this.sends;
  }
  toDOM(view: EditorView) {
    const wrap = createSpan({ cls: "tl-ghost-wrap" });
    drawn.set(wrap, this);
    // (on a phone lines of source are left out when the preview shows what they become)
    if (this.text && !(platform.touch && this.preview && /\n/.test(this.text))) {
      const g = wrap.createSpan({ cls: "tl-ghost" });
      g.textContent = ghostLabel(this.text, this.replace, !!this.preview);
    }
    // Phones and tablets: the buttons are in the bar above the keyboard (touch-bar.ts); here only what the words
    // would become, and what has to be read (AI at work, a reason, a question)
    const words = !platform.touch || !this.text || this.busy;
    if (((this.hint || this.more || this.sends) && words) || this.preview) {
      const h = wrap.createDiv({ cls: "tl-hint" });
      if ((this.hint || this.more) && words) {
        const line = h.createDiv();
        // AI is still working: a small turning circle says so (the ✨ makes room for it)
        if (this.busy) line.createSpan({ cls: "tl-spin" });
        line.appendText((this.busy ? this.hint.replace(/^✨\s*/, "") : this.hint) + (this.text && !this.busy && !platform.touch ? withKeys(T("　按 Tab 用它", "   Tab to use it")) : ""));
        if (this.more) line.appendText("　" + this.more);
      }
      if (this.sends && words) h.createDiv({ cls: "tl-sends", text: this.sends });
      if (this.preview && renderPreview) {
        const pv = h.createDiv({ cls: "tl-preview" });
        void renderPreview(pv, this.preview);
        if (pv.parentElement === h) { h.addClass("tl-has-preview"); sizable(h, this.preview); } // the renderer removes it when there is nothing to show
      }
      keepInside(view, h, this.preview ? `${this.at}|${this.text}` : "");
    }
    return wrap;
  }
  ignoreEvent() { return true; }
}
