// The two bars of 0.5.5 灯笺 ③④ that are not about selected text:
//   the cursor in a formula   画曲线 ✦   (comes when you go into the formula and rest there; typing sends it away, and it
//                                        does not come back until you go in again; the lantern key opens it any time)
//   a click on a chart        折线 / 柱状 (a second click is Obsidian's own: its code)
import type { EditorState, Extension } from "@codemirror/state";
import { EditorView, ViewPlugin, type ViewUpdate } from "@codemirror/view";
import { turnChart } from "../core/chart";
import { readPlot } from "../core/plot";
import { T } from "../i18n";
import { drawCurve } from "./chart-draw";
import { type ChartBlock, chartAt, codeChange, drawnBlock } from "./chart-place";
import { formulaAt } from "./math-assist";
import { type Part, barOpen, showPart } from "./sel-bar";

const REST = 250;

/** The formula the cursor is in. A click beside its numbers and letters makes Obsidian select all of it: that counts too. */
function visited(st: EditorState) {
  const f = formulaAt(st), m = st.selection.main;
  if (!f || m.empty) return f;
  // with the $$ on lines of their own it leaves their line breaks out of the selection
  const rest = m.from >= f.from && m.to <= f.to ? st.sliceDoc(f.from, m.from) + st.sliceDoc(m.to, f.to) : "part";
  return rest.trim() ? null : f;
}

/** The bar of the formula the cursor is in; null = none (not a function, or not closed yet). */
export function formulaPart(view: EditorView): Part | null {
  const st = view.state, f = visited(st);
  if (!f) return null;
  const n = f.display ? 2 : 1, sign = "$".repeat(n), from = f.from - n, to = f.to + n;
  if (st.sliceDoc(from, f.from) !== sign || st.sliceDoc(f.to, to) !== sign || /^\s*\|/.test(st.doc.lineAt(from).text)) return null;
  const tex = st.sliceDoc(f.from, f.to), p = readPlot(tex);
  // in a line of text only what can be drawn as it is: a bar over every "$x$" would be in the way
  if (!p || (!f.display && (p.missing.length || !tex.includes("=")))) return null;
  return {
    sel: { from, to }, here: true, run: () => drawCurve(view, tex, to),
    btns: [
      { id: "curve", label: T("画曲线", "Draw curve"), tag: T("在公式下面画出曲线，改数字它会跟着变", "The curve under the formula; it follows when you change a number"), how: p.missing.length ? T(`${p.missing.join("、")} 还没有数值`, `${p.missing.join(", ")}: no value yet`) : T("在本机算，不用 AI", "Worked out on this computer, no AI") },
      { id: "ask", label: T("灯笼", "Lantern"), tag: T("让 AI 改这个公式，或帮你理解它", "Let AI change this formula, or explain it"), how: "", ai: true },
    ],
  };
}

export function chartBars(host: { /** By itself (the setting on, not a phone). */ auto(): boolean; on(): boolean }): Extension {
  return ViewPlugin.fromClass(class {
    private timer = 0;
    /** The formula the bar came for: once per visit. */
    private seen: number | null = null;
    private chart: Element | null = null;
    constructor(readonly view: EditorView) { this.view.contentDOM.addEventListener("mousedown", this.down, true); }
    destroy() { this.view.contentDOM.removeEventListener("mousedown", this.down, true); this.win.clearTimeout(this.timer); }
    private get win() { return this.view.dom.ownerDocument.defaultView ?? window; }
    update(u: ViewUpdate) {
      if (u.docChanged) { this.win.clearTimeout(this.timer); if (this.seen !== null) this.seen = u.changes.mapPos(this.seen, -1); if (!u.selectionSet) return; }
      if (!u.selectionSet) return;
      const f = visited(u.state);
      if (!f) { this.seen = null; this.win.clearTimeout(this.timer); return; }
      if (this.seen === f.from) return;
      this.seen = f.from;
      if (u.docChanged || !host.auto()) return; // you are writing it, not visiting it
      this.win.clearTimeout(this.timer);
      this.timer = this.win.setTimeout(() => {
        const v = this.view, part = v.hasFocus && !v.composing && host.auto() && !barOpen(v.state) ? formulaPart(v) : null;
        if (part) showPart(v, part);
      }, REST);
    }
    private down = (e: MouseEvent) => {
      const el = e.target as Element, d = host.on() && e.button === 0 ? drawnBlock(this.view, el) : null, c = d && chartAt(this.view.state.doc, d.line);
      const was = this.chart;
      this.chart?.classList.remove("tl-chart-picked"); this.chart = null;
      if (!d || !c?.chart?.names || (was === d.root && barOpen(this.view.state))) return;
      e.preventDefault(); e.stopPropagation();
      this.chart = d.root; d.root.classList.add("tl-chart-picked");
      const bar = c.chart.kind === "bar";
      showPart(this.view, {
        sel: { from: c.from, to: c.to }, run: () => this.turn(c),
        btns: [{ id: "turn", label: bar ? T("折线", "Line") : T("柱状", "Bars"), tag: bar ? T("换成折线图", "Show it as a line") : T("换成柱状图", "Show it as bars"), how: T("数字在上面的表格里改；再点一下图看代码", "Change the numbers in the table above; click again for the code") }],
      });
    };
    private turn(c: ChartBlock) {
      const v = this.view, now = chartAt(v.state.doc, v.state.doc.lineAt(Math.min(c.from, v.state.doc.length)).number), change = now && codeChange(v.state.doc, now, turnChart(now.code));
      if (change) v.dispatch({ changes: change, userEvent: "input.chart" });
      v.focus();
    }
  });
}
