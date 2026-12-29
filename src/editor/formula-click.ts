// Click a number or a letter in a drawn formula and type over it (0.5.5 灯笺 ⑤), in Live Preview. The drawing stays
// Obsidian's own: a copy with invisible names (core/formula-parts.ts) is laid over it for a moment to see which part is
// under the mouse. Not sure (another size, a sign, a word): the click is Obsidian's, the source opens.
//   type      only that part of the source changes, the formula follows at once
//   Enter     done, also a click elsewhere; one Ctrl+Z takes it all back     Esc  as it was
//   the bar   改公式 (the source, the cursor at that part)   画曲线   ✦
import { isolateHistory } from "@codemirror/commands";
import { type Extension, Transaction } from "@codemirror/state";
import { EditorView, ViewPlugin, type ViewUpdate } from "@codemirror/view";
import { finishRenderMath, renderMath } from "obsidian";
import { type Part, goodPiece, named, partsOf, pieceFor } from "../core/formula-parts";
import { readPlot } from "../core/plot";
import { T } from "../i18n";
import { drawCurve } from "./chart-draw";
import { before } from "./chart-place";
import { imeKey } from "./ime";
import { showPart } from "./sel-bar";

interface Formula { /** The LaTeX in the note. */ from: number; to: number; tex: string; display: boolean; el: HTMLElement }
type Rect = Pick<DOMRect, "left" | "top" | "width" | "height">;

/** The drawn formula an element is in, and its source. */
function formulaOf(view: EditorView, el: Element): Formula | null {
  const box = el.closest<HTMLElement>("mjx-container");
  if (!box || !view.contentDOM.contains(box) || box.closest(".cm-table-widget, .tl-ghost-wrap, .tl-flow-input")) return null;
  let pos: number;
  try { pos = view.posAtDOM(box.closest(".cm-embed-block, .math") ?? box); } catch { return null; }
  const doc = view.state.doc, line = doc.lineAt(pos), at = pos === line.from ? pos + before(line.text).length : pos;
  const m = /^(\s*)(?:\$\$([\s\S]+?)\$\$|\$(?!\$)((?:\\.|[^$\n\\])+)\$)/.exec(doc.sliceString(at, at + 4000));
  if (!m) return null;
  const display = m[2] !== undefined, from = at + m[1].length + (display ? 2 : 1), tex = m[2] ?? m[3];
  return tex.includes("\n>") ? null : { from, to: from + tex.length, tex, display, el: box };
}

/** Where every part of the formula is drawn on the screen; null = the copy does not fit the drawing. */
function partRects(f: Formula, parts: Part[]): Map<Part, Rect> | null {
  const host = f.el.parentElement, own = (f.el.querySelector("mjx-math") ?? f.el).getBoundingClientRect();
  if (!host || !parts.length) return null;
  const probe = host.createDiv({ cls: "tl-formula-probe" });
  try {
    probe.appendChild(renderMath(named(f.tex, parts), f.display));
    const math = probe.querySelector("mjx-math"), r = math?.getBoundingClientRect();
    if (!math || !r || probe.querySelector("mjx-merror") || Math.abs(r.width - own.width) > 1.5 || Math.abs(r.height - own.height) > 1.5) return null;
    const out = new Map<Part, Rect>();
    for (const p of parts) {
      const e = probe.querySelector("#" + p.id)?.getBoundingClientRect();
      if (e?.width) out.set(p, { left: e.left - r.left + own.left, top: e.top - r.top + own.top, width: e.width, height: e.height });
    }
    return out;
  } catch { return null; } finally { probe.remove(); void finishRenderMath(); }
}

/** The part at a point: the smallest one there. */
function partAt(rects: Map<Part, Rect>, x: number, y: number): Part | null {
  const hits = [...rects].filter(([, r]) => x >= r.left - 1 && x <= r.left + r.width + 1 && y >= r.top && y <= r.top + r.height);
  return hits.sort(([, a], [, b]) => a.width * a.height - b.width * b.height)[0]?.[0] ?? null;
}

/** One part being typed over. */
class Typing {
  readonly input: HTMLInputElement;
  private done = false;
  private mine = false;
  /** What stands in the note for it now. */
  private now: { from: number; to: number };
  constructor(readonly view: EditorView, readonly f: Formula, readonly part: Part, rect: Rect, readonly gone: () => void) {
    this.now = { from: f.from + part.from, to: f.from + part.to };
    this.input = view.dom.createEl("input", { cls: "tl-formula-input", type: "text", attr: { "aria-label": T("改公式里的这一处", "Change this part of the formula"), autocapitalize: "off", autocorrect: "off", spellcheck: "false" } });
    this.input.value = this.old;
    this.sit(rect);
    this.input.addEventListener("input", () => this.write());
    this.input.addEventListener("keydown", e => {
      e.stopPropagation();
      if (imeKey(e) || !["Enter", "Escape"].includes(e.key)) return;
      e.preventDefault(); this.end(e.key === "Enter"); view.focus();
    });
    this.input.addEventListener("blur", () => this.end(true));
    this.input.focus({ preventScroll: true }); this.input.select();
  }
  private get old() { return this.f.tex.slice(this.part.from, this.part.to); }
  private sit(r: Rect) {
    const o = this.view.dom.getBoundingClientRect(), pad = 2;
    this.input.setCssProps({ "--tl-x": `${r.left - o.left - pad}px`, "--tl-y": `${r.top - o.top - pad}px`, "--tl-w": `${r.width + 2 * pad}px`, "--tl-h": `${r.height + 2 * pad}px` });
  }
  private put(insert: string, whole: boolean) {
    const { from, to } = this.now;
    this.mine = true;
    this.view.dispatch({ changes: { from, to, insert }, userEvent: "input.formula", annotations: whole ? isolateHistory.of("full") : Transaction.addToHistory.of(false) });
    this.mine = false;
    this.now = { from, to: from + insert.length };
  }
  /** The words so far, straight into the source; half a bracket or nothing waits. */
  private write() {
    const words = this.input.value.trim(), piece = goodPiece(words) ? pieceFor(this.f.tex, this.part, words) : null;
    if (!piece || this.done) return;
    this.put(piece.insert, false);
    // the frame goes with the new drawing (Obsidian draws it right after)
    const tex = this.f.tex.slice(0, this.part.from) + piece.insert + this.f.tex.slice(this.part.to), at = this.part.from + piece.at;
    this.view.dom.ownerDocument.defaultView?.requestAnimationFrame(() => {
      const el = this.done ? null : drawnFrom(this.view, this.f.from), parts = partsOf(tex).filter(p => p.from >= at && p.to <= at + words.length);
      const rects = el && partRects({ ...this.f, tex, el }, partsOf(tex)), mine = rects && [...rects].filter(([p]) => parts.some(q => q.from === p.from)).map(([, r]) => r);
      if (!mine?.length) return;
      const l = Math.min(...mine.map(r => r.left)), t = Math.min(...mine.map(r => r.top));
      this.sit({ left: l, top: t, width: Math.max(...mine.map(r => r.left + r.width)) - l, height: Math.max(...mine.map(r => r.top + r.height)) - t });
    });
  }
  update(u: ViewUpdate) {
    if (!u.docChanged || this.mine || this.done) return;
    if (u.changes.touchesRange(this.now.from, this.now.to)) { this.close(); return; } // changed by something else meanwhile
    this.now = { from: u.changes.mapPos(this.now.from, 1), to: u.changes.mapPos(this.now.to, -1) };
  }
  private close() { if (this.done) return; this.done = true; this.input.remove(); this.gone(); }
  /** Kept as one step of undo: back to what it was, and then the change as a whole (nothing of this is seen). */
  end(keep: boolean) {
    if (this.done) return;
    const text = this.view.state.sliceDoc(this.now.from, this.now.to);
    if (text !== this.old) { this.put(this.old, false); if (keep) this.put(text, true); }
    this.close();
  }
}

/** The drawing of the formula whose LaTeX starts at `from`. */
function drawnFrom(view: EditorView, from: number): HTMLElement | null {
  for (const el of Array.from(view.contentDOM.querySelectorAll<HTMLElement>("mjx-container"))) if (formulaOf(view, el)?.from === from) return el;
  return null;
}

export function formulaClick(on: () => boolean): Extension {
  return ViewPlugin.fromClass(class {
    private typing: Typing | null = null;
    private took = false;
    constructor(readonly view: EditorView) {
      view.contentDOM.addEventListener("mousedown", this.down, true);
      view.contentDOM.addEventListener("click", this.click, true);
    }
    destroy() { this.view.contentDOM.removeEventListener("mousedown", this.down, true); this.view.contentDOM.removeEventListener("click", this.click, true); this.typing?.input.remove(); }
    update(u: ViewUpdate) { this.typing?.update(u); }
    private click = (e: MouseEvent) => { if (this.took) { e.preventDefault(); e.stopPropagation(); } this.took = false; };
    private down = (e: MouseEvent) => {
      this.took = false;
      this.typing?.end(true);
      const f = on() && e.button === 0 && e.detail === 1 && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey ? formulaOf(this.view, e.target as Element) : null;
      const rects = f && partRects(f, partsOf(f.tex)), part = rects && partAt(rects, e.clientX, e.clientY);
      if (!f || !part) return;
      e.preventDefault(); e.stopPropagation();
      this.took = true;
      this.typing = new Typing(this.view, f, part, rects.get(part)!, () => { this.typing = null; showPart(this.view, null); });
      this.bar(f, part);
    };
    private bar(f: Formula, part: Part) {
      const n = f.display ? 2 : 1, p = readPlot(f.tex);
      showPart(this.view, {
        sel: { from: f.from - n, to: f.to + n },
        run: id => {
          this.typing?.end(true);
          if (id === "curve") { drawCurve(this.view, f.tex, f.to + n); return; }
          this.view.dispatch({ selection: { anchor: f.from + part.from }, scrollIntoView: true });
          this.view.focus();
        },
        btns: [
          { id: "source", label: T("改公式", "Edit source"), tag: T("打开 LaTeX 源码，光标在你点的地方", "The LaTeX, the cursor where you clicked"), how: T("也可以直接打字，只改你点的这一处", "Or just type: only the part you clicked changes") },
          ...(p ? [{ id: "curve", label: T("画曲线", "Draw curve"), tag: T("在公式下面画出曲线，改数字它会跟着变", "The curve under the formula; it follows when you change a number"), how: p.missing.length ? T(`${p.missing.join("、")} 还没有数值`, `${p.missing.join(", ")}: no value yet`) : T("在本机算，不用 AI", "Worked out on this computer, no AI") }] : []),
          { id: "ask", label: T("灯笼", "Lantern"), tag: T("让 AI 改这个公式，或帮你理解它", "Let AI change this formula, or explain it"), how: "", ai: true },
        ],
      });
    }
  });
}
