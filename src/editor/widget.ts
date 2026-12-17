// The gray text after the cursor and the small box under it (hint + rendered preview).
import { EditorState } from "@codemirror/state";
import { EditorView, WidgetType } from "@codemirror/view";
import { platform } from "../platform";
import { MathCtx, Preview, Suggestion, contextAt } from "../core";
import { T, withKeys } from "../i18n";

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
      const body = close < 0 ? text + doc.sliceString(s.pos, end) : text.slice(0, close);
      const tex = (doc.sliceString(ctx.start, s.from) + body).replace(/\{\s*\}/g, "{\\square}");
      if (tex.trim()) s.preview = { tex, display: ctx.mode === "display" };
    } else if (text) {
      s.preview = { md: doc.sliceString(line.from, s.from) + text + doc.sliceString(s.pos, line.to) };
    }
  }
}

let renderPreview: ((el: HTMLElement, p: Preview) => void) | null = null;
export function setPreviewRenderer(r: (el: HTMLElement, p: Preview) => void) { renderPreview = r; }
/** The preview box's size as you dragged it (null = it fits its content), and how to keep a new one. */
let boxSize: { get(): { w: number; h: number } | null; set(s: { w: number; h: number } | null): void } | null = null;
export function setBoxSize(b: typeof boxSize) { boxSize = b; }

/**
 * A box with a preview can be dragged bigger or smaller at its bottom-right corner (the content wraps to fit);
 * the size is kept for the next ones. A double click gives back the size that fits the content.
 */
function sizable(h: HTMLElement) {
  if (platform.touch || !boxSize) return;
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

/** Room kept free under the box (Obsidian's status bar sits over the bottom of the note), and its smallest height. */
const BOTTOM_ROOM = 40, MIN_BOX_H = 120;

/** The box starts at the cursor; near the right edge of a narrow note (a phone) it moves left to stay inside,
 *  and it is never taller or wider than the part of the note you can see below and right of it. */
function keepInside(view: EditorView, h: HTMLElement) {
  view.requestMeasure({
    // On phones the on-screen keyboard covers the bottom of the window: what you can see ends above it
    read: () => {
      const vv = h.win?.visualViewport;
      return { box: h.getBoundingClientRect(), area: view.scrollDOM.getBoundingClientRect(), winH: vv ? vv.offsetTop + vv.height : h.win?.innerHeight ?? Infinity };
    },
    write: ({ box, area, winH }) => {
      if (!h.isConnected || !box.width) return;
      const over = box.right - (area.right - 8);
      const shift = over > 0 ? -Math.min(over, Math.max(0, box.left - area.left - 4)) : 0;
      // A long answer: the box ends above the bottom of what you see (and the status bar), so its drag corner
      // stays reachable; what does not fit scrolls inside the box
      const bottom = Math.min(area.bottom, winH) - BOTTOM_ROOM;
      const maxH = Math.max(MIN_BOX_H, Math.round(bottom - box.top));
      h.setCssProps({ "--tl-shift": shift ? `${Math.round(shift)}px` : "", "--tl-max-h": `${maxH}px`, "--tl-max-w": `${Math.max(160, Math.round(area.right - 8 - box.left - shift))}px` });
    },
  });
}

/** Render a preview into an element (used by the live formula preview too). */
export function renderPreviewInto(el: HTMLElement, p: Preview) { renderPreview?.(el, p); }
/** Rendered previews can be drawn (not in tests, where there is no Obsidian). */
export const canRenderPreview = () => renderPreview !== null;

/** The gray text as shown. A long one that also has a preview below (a table, a matrix) is cut short,
 *  so it stays on the line; the preview shows the whole thing. */
export function ghostLabel(text: string, replace: boolean, hasPreview: boolean): string {
  const full = (replace ? " → " : "") + text.replace(/§/g, "").replace(/\n/g, " ↵ ");
  const chars = Array.from(full);
  return hasPreview && chars.length > 36 ? chars.slice(0, 28).join("").trimEnd() + " …" : full;
}

/**
 * For the gray text of an AI task: which state it shows, and what the keys do there, as buttons on phones (Esc;
 * one piece and the piece back for an answer in pieces; the version before and after when there are several).
 */
export interface TaskBox {
  dismiss: (view: EditorView) => void;
  run?: (view: EditorView, what: "piece" | "back" | "prev" | "next") => void;
  state: string;
  /** [the one shown, how many]. */
  versions?: [number, number];
  pieces?: number;
  took?: number;
  /** A request about to be sent has other choices (what to do with pictures nearby): a button steps through them. */
  choices?: boolean;
}
const boxKey = (t?: TaskBox) => (t ? `${t.state}|${t.versions?.join("/") ?? ""}|${t.pieces ?? 1}|${t.took ?? 0}|${t.choices ? 1 : 0}` : "");

export class GhostWidget extends WidgetType {
  constructor(readonly text: string, readonly replace: boolean, readonly hint: string, readonly more: string, readonly preview?: Preview,
    readonly onAccept?: (view: EditorView) => void, readonly busy = false, readonly task?: TaskBox,
    /** Where it stands. A box with words only is placed again when the cursor moved on (a long hint near the right edge must not run out of the note while you type). */
    readonly at = 0,
    /** What a request would send along, one line under the hint. */
    readonly sends = "") { super(); }
  eq(o: GhostWidget) {
    return (o.at === this.at || !!this.preview) && o.text === this.text && o.hint === this.hint && o.replace === this.replace && o.more === this.more
      && o.preview?.tex === this.preview?.tex && o.preview?.md === this.preview?.md && o.preview?.rest === this.preview?.rest && o.busy === this.busy && boxKey(o.task) === boxKey(this.task) && o.sends === this.sends;
  }
  toDOM(view: EditorView) {
    const wrap = createSpan({ cls: "tl-ghost-wrap" });
    if (this.text) {
      const g = wrap.createSpan({ cls: "tl-ghost" });
      g.textContent = ghostLabel(this.text, this.replace, !!this.preview);
    }
    // Phones and tablets: buttons to tap instead of Tab and Esc (they keep the keyboard open)
    const retry = this.task?.state === "task-error";
    const tap = platform.touch && !!this.onAccept && ((!!this.text && !this.busy) || retry);
    const task = this.task, tapOff = platform.touch && !!task;
    if (this.hint || this.more || this.preview || this.sends || tap || tapOff) {
      const h = wrap.createDiv({ cls: "tl-hint" });
      if (tap || tapOff) {
        const row = h.createDiv({ cls: "tl-taps" });
        const button = (cls: string, text: string, run: (v: EditorView) => void) => {
          const b = row.createEl("button", { cls, text });
          b.addEventListener("pointerdown", e => { e.preventDefault(); e.stopPropagation(); run(view); });
        };
        const send = !!task && ["ask", "ask-deep", "ask-go", "task-change-go"].includes(task.state);
        if (tap) button("tl-accept", retry ? T("↻ 再试一次", "↻ Try again") : (task?.pieces ?? 1) > 1 ? T("✓ 全收", "✓ Use all") : T("✓ 用它", "✓ Use it"), v => { this.onAccept!(v); });
        else if (send && this.onAccept) button("tl-accept", T("✓ 发给 AI", "✓ Ask AI"), v => { this.onAccept!(v); });
        const run = task?.run;
        if (send && run && task?.choices) button("tl-tap", T("换一种 ›", "Other choice ›"), v => run(v, "next"));
        if (task && run && task.state === "task") {
          // An answer in pieces: take just the lit one, or put the last one back; several versions: step through them
          if ((task.pieces ?? 1) > 1) button("tl-tap", T("↓ 收一段", "↓ One piece"), v => run(v, "piece"));
          if (task.took) button("tl-tap", T("↶ 撤一段", "↶ Piece back"), v => run(v, "back"));
          if (task.versions) {
            button("tl-tap" + (task.versions[0] > 1 ? "" : " is-off"), T("‹ 上一版", "‹ Older"), v => run(v, "prev"));
            button("tl-tap" + (task.versions[0] < task.versions[1] ? "" : " is-off"), T("下一版 ›", "Newer ›"), v => run(v, "next"));
          }
        }
        if (task && tapOff) button("tl-dismiss", task.state === "task" ? T("✕ 先收起", "✕ Close") : task.state.startsWith("task-change") ? T("✕ 不改了", "✕ Leave it") : T("✕ 取消", "✕ Cancel"), task.dismiss);
      }
      if (this.hint || this.more) {
        const line = h.createDiv();
        // AI is still working: a small turning circle says so (the ✨ makes room for it)
        if (this.busy) line.createSpan({ cls: "tl-spin" });
        line.appendText((this.busy ? this.hint.replace(/^✨\s*/, "") : this.hint) + (this.text && !this.busy ? withKeys(T("　按 Tab 用它", "   Tab to use it")) : "") + (this.more ? "　" + this.more : ""));
      }
      if (this.sends) h.createDiv({ cls: "tl-sends", text: this.sends });
      if (this.preview && renderPreview) {
        const pv = h.createDiv({ cls: "tl-preview" });
        renderPreview(pv, this.preview);
        if (pv.parentElement === h) { h.addClass("tl-has-preview"); sizable(h); } // the renderer removes it when there is nothing to show
      }
      keepInside(view, h);
    }
    return wrap;
  }
  ignoreEvent() { return true; }
}
