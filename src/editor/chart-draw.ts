// 「画曲线」 and 「画图」 (0.5.5 灯笺 ③④): a chart under the formula or the table, written once (one undo), nothing sent
// anywhere. It is plain Mermaid code, so the note shows it without this plugin too.
import { isolateHistory } from "@codemirror/commands";
import { EditorView } from "@codemirror/view";
import { Notice } from "obsidian";
import { type ChartData, columnData, columnFor, curveData, formulasIn, readSource, refreshChart, sourceOf, writeChart } from "../core/chart";
import { curveOf, rangeFor, readPlot } from "../core/plot";
import { T } from "../i18n";
import { type ChartBlock, before, chartsBelow, codeChange, pieceAt } from "./chart-place";
import { type SelRange, tableAt } from "./table-pick";

/** The chart put under the piece on line `n`: shown if it is already there, refreshed (`over`), or new. */
function put(view: EditorView, n: number, k: number, d: ChartData, kind: "bar" | "line", over: (c: ChartBlock) => boolean) {
  const doc = view.state.doc, piece = pieceAt(doc, n);
  if (!piece) return;
  const below = chartsBelow(doc, piece.last), src = readSource(piece.text);
  const mine = below.filter(c => c.chart && !!c.chart.names === !!d.names), is = mine.find(c => sourceOf(src, c.chart!) === k);
  const at = is ?? mine.find(over);
  let changes: { from: number; to?: number; insert: string } | null, see: number;
  if (at) { changes = is ? null : codeChange(doc, at, refreshChart(at.code, d)); see = at.from; }
  else {
    const last = doc.line(below.at(-1)?.last ?? piece.last), pre = before(doc.line(piece.first).text), blank = pre.trimEnd();
    const next = last.number < doc.lines ? doc.line(last.number + 1).text : "";
    const lines = [blank, pre + "```mermaid", ...writeChart(d, kind).split("\n").map(l => pre + l), pre + "```", ...(next.slice(before(next).length).trim() ? [blank] : [])];
    changes = { from: last.to, insert: "\n" + lines.join("\n") }; see = last.to;
  }
  view.dispatch({ ...(changes ? { changes, userEvent: "input.chart", annotations: isolateHistory.of("full") } : {}) });
  view.dispatch({ effects: EditorView.scrollIntoView(Math.min(see + 1, view.state.doc.length), { y: "nearest", yMargin: 260 }) });
  view.focus();
}

/** The curve of the formula `tex` that ends at `to`. */
export function drawCurve(view: EditorView, tex: string, to: number) {
  const p = readPlot(tex), n = view.state.doc.lineAt(to).number;
  if (!p) return;
  if (p.missing.length) {
    new Notice(T(`还画不了：${p.missing.join("、")} 没有数值。把它换成数字，再点「画曲线」。`, `Not yet: ${p.missing.join(", ")} ha${p.missing.length > 1 ? "ve" : "s"} no value. Put a number there, then draw again.`));
    return;
  }
  const r = rangeFor(p), c = r && curveOf(p, r[0], r[1]);
  if (!c) { new Notice(T("这个公式在常用范围里算不出一条线。", "This formula gives no line over the usual range.")); return; }
  const all = formulasIn(pieceAt(view.state.doc, n)?.text ?? ""), k = all.findIndex(t => t.trim() === tex.trim());
  // the only curve of the only formula here, no longer its own (changed by hand, or the plugin was off): brought up to date
  put(view, n, k, curveData(p, c), "line", () => all.filter(t => readPlot(t)).length === 1);
}

/** The chart of a table: the last column with numbers, among the picked cells if some were picked. */
export function drawTable(view: EditorView, sel: SelRange) {
  const t = tableAt(view.state, sel.from), c = t && columnFor(t, sel.cells), d = t && c !== null && columnData(t, c);
  if (d) put(view, view.state.doc.lineAt(t.from).number, c, d, "bar", b => b.chart!.yTitle === d.yTitle);
}
export const canDraw = (view: Pick<EditorView, "state">, sel: SelRange | null) => { const t = sel && tableAt(view.state, sel.from); return !!t && columnFor(t, sel.cells) !== null; };
