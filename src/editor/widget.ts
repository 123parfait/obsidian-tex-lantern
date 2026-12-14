// The gray text after the cursor and the small box under it (hint + rendered preview).
import { EditorState } from "@codemirror/state";
import { EditorView, WidgetType } from "@codemirror/view";
import { platform } from "../platform";
import { MathCtx, Preview, Suggestion, mathContext } from "../core";
import { T, withKeys } from "../i18n";

/** Fills in what the line/formula will look like once a suggestion is accepted. */
export function attachPreview(state: EditorState, items: Suggestion[], ctx?: MathCtx) {
  const pos = state.selection.main.head;
  const doc = state.doc;
  ctx ??= mathContext(doc.sliceString(0, pos));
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
/** Render a preview into an element (used by the live formula preview too). */
export function renderPreviewInto(el: HTMLElement, p: Preview) { renderPreview?.(el, p); }

/** The gray text as shown. A long one that also has a preview below (a table, a matrix) is cut short,
 *  so it stays on the line; the preview shows the whole thing. */
export function ghostLabel(text: string, replace: boolean, hasPreview: boolean): string {
  const full = (replace ? " → " : "") + text.replace(/§/g, "").replace(/\n/g, " ↵ ");
  const chars = Array.from(full);
  return hasPreview && chars.length > 36 ? chars.slice(0, 28).join("").trimEnd() + " …" : full;
}

export class GhostWidget extends WidgetType {
  constructor(readonly text: string, readonly replace: boolean, readonly hint: string, readonly more: string, readonly preview?: Preview,
    readonly onAccept?: (view: EditorView) => void) { super(); }
  eq(o: GhostWidget) {
    return o.text === this.text && o.hint === this.hint && o.replace === this.replace && o.more === this.more
      && o.preview?.tex === this.preview?.tex && o.preview?.md === this.preview?.md;
  }
  toDOM(view: EditorView) {
    const wrap = createSpan({ cls: "tl-ghost-wrap" });
    if (this.text) {
      const g = wrap.createSpan({ cls: "tl-ghost" });
      g.textContent = ghostLabel(this.text, this.replace, !!this.preview);
    }
    // Phones and tablets: a button to tap instead of Tab (keeps the keyboard open)
    const tap = platform.touch && this.text && this.onAccept;
    if (this.hint || this.more || this.preview || tap) {
      const h = wrap.createDiv({ cls: "tl-hint" });
      if (tap) {
        const b = h.createEl("button", { cls: "tl-accept", text: T("✓ 用它", "✓ Use it") });
        b.addEventListener("pointerdown", e => { e.preventDefault(); e.stopPropagation(); this.onAccept!(view); });
      }
      if (this.hint || this.more)
        h.createDiv({ text: this.hint + (this.text ? withKeys(T("　按 Tab 用它", "   Tab to use it")) : "") + (this.more ? "　" + this.more : "") });
      if (this.preview && renderPreview) {
        const pv = h.createDiv({ cls: "tl-preview" });
        renderPreview(pv, this.preview);
      }
    }
    return wrap;
  }
  ignoreEvent() { return true; }
}
