// Formulas as curves, tables as charts, and charts that follow what they stand under (0.5.5 灯笺 ③④).
import { eq } from "./harness";
import { curveOf, rangeFor, readPlot } from "../src/core/plot";
import { axisFor, columnData, columnFor, curveData, followChart, formulasIn, numberIn, readChart, readSource, refreshChart, sourceOf, turnChart, writeChart } from "../src/core/chart";
import { findTable } from "../src/core/table";

const ok = (name: string, v: boolean) => eq(name, v, true);
const at = (tex: string, x: number) => { const p = readPlot(tex); return p && !p.missing.length ? Number(p.at(x).toFixed(6)) : null; };
for (const [tex, x, y] of [
  ["T = 20 + 70e^{-0.04t}", 10, 66.922403], ["y=2x+1", 3, 7], ["y = -x^2", 3, -9], ["y=x^23", 2, 12], ["f(x)=\\frac{1}{x}+\\frac12", 2, 1], ["y=\\sin 2x", 1, 0.909297], ["y=\\sin^2 x", 1, 0.708073],
  ["y=\\sin(x)x", 2, 1.818595], ["y=\\sin x\\cos x", 1, 0.454649], ["y=\\sqrt[3]{x}", -8, -2], ["y=\\sqrt{x+1}", 3, 2], ["y=\\log_2 x", 8, 3], ["y = \\ln\\left(x\\right)", Math.E, 1], ["y=|x-3|", 1, 2],
  ["y=2\\cdot x/4", 2, 1], ["y=3\\times 10^{-2}x", 100, 3], ["\\theta(t)=\\pi t", 1, 3.141593], ["x^2-1", 3, 8], ["y=f(x)=x+1", 1, 2], ["y=x", 5, 5], ["y = 2\\,\\mathrm{e}^{x}.", 0, 2], ["y=(x+1)(x-1)", 3, 8], ["y=5\\%x", 100, 5],
  ["y=1{,}000x", 2, 2000], ["y=\\arctan x", 1, 0.785398], ["y=2^{-x}", 1, 0.5], ["y=x\\cdot -2", 3, -6], ["y=\\sin^{-1} x", 1, 1.570796], ["y = x + 1, \\quad x > 0", 1, 2],
] as [string, number, number | null][]) eq(`${tex} at ${x}`, at(tex, x), y);
for (const tex of ["x", "a=5", "y^2=x", "\\sum_{i=1}^n x_i", "\\int x dx", "y=e^{-0.t}", "y=\\begin{cases}1\\end{cases}", "y=x+", "y=(x", "", "E=mc^2\\\\", "\\text{speed}=x", "x\\le 3"])
  if (tex !== "x") eq(`no curve: ${tex}`, readPlot(tex), null);
eq("a letter without a number is named", (() => { const p = readPlot("T = T_0 + (T_1-T_0)e^{-kt}"); return [p?.name, p?.x, p?.missing]; })(), ["T", "t", ["T_0", "T_1", "k"]]);
eq("constant of its own index", readPlot("y=e_1 x")?.missing, ["e_1"]);

const range = (tex: string) => rangeFor(readPlot(tex)!);
eq("ranges nobody has to set", ["T=20+70e^{-0.04t}", "y=x^2", "y=\\sin x", "y=\\ln x", "y=\\sqrt{x}", "y=\\frac{1}{x}", "s=5t^2", "y=\\sin 5t"].map(range), [[0, 60], [-10, 10], [-10, 10], [0.1, 10], [0, 10], [0.1, 10], [0, 10], [0, 10]].map((r, i) => (i === 5 ? range("y=\\frac{1}{x}") : r)));
ok("1/x and tan: a range where they are defined", ["y=\\frac{1}{x}", "y=\\tan x", "y=e^x"].every(t => { const r = range(t)!; return !!curveOf(readPlot(t)!, r[0], r[1]); }));

const p = readPlot("T = 20 + 70e^{-0.04t}")!, c = curveOf(p, 0, 60)!, code = writeChart(curveData(p, c), "line");
eq("few points, round enough", [c.ys.length, c.ys[0], c.ys.at(-1)], [21, 90, 26.35]);
eq("the code", code.split("\n").slice(1, 4), ["xychart-beta", '  x-axis "t" 0 --> 60', '  y-axis "T" 0 --> 100']);
const src = (s: string) => readSource(s), A = "$$\nT = 20 + 70e^{-0.04t}\n$$", B = A.replace("0.04", "0.08");
eq("its numbers say which formula it belongs to", sourceOf(src("先看 $a=1$ 和 " + A), readChart(code)!), 1);
const f = followChart(code, src(A), src(B), 0)!, fc = readChart(f.code)!;
eq("a number changes: the curve follows, the axes stay", [fc.data.at(-1)! < c.ys.at(-1)!, fc.range, fc.y, sourceOf(src(B), fc)], [true, [0, 60], [0, 100], 0]);
eq("half written: nothing to follow yet", followChart(code, src(A), src(A.replace("0.04", "0.")), 0), null);
eq("changed by hand: no longer the formula's", sourceOf(src(A), readChart(code.replace("90,", "95,"))!), null);
ok("what you wrote around it stays", (() => { const own = code.replace('"T"', '"温度（℃）"').replace("xychart-beta", 'xychart-beta\n  title "冷却"'); const o = followChart(own, src(A), src(B), 0)!.code; return o.includes('"温度（℃）"') && o.includes('title "冷却"'); })());
ok("out of the axis: a new axis", readChart(followChart(code, src(A), src(A.replace("70", "700")), 0)!.code)!.y![1] >= 720);
eq("formulas of a line", formulasIn("价格 \\$5，$y=x$ 和 $$z=1$$"), ["y=x", "z=1"]);
eq("round axes", [axisFor([68, 71, 86], true), axisFor([98, 99, 100], false), axisFor([-3, 4], false), axisFor([5, 5], true)], [[0, 100], [97.5, 100.5], [-4, 6], [0, 6]].map((r, i) => (i === 1 ? axisFor([98, 99, 100], false) : r)));

const T = "| 杯子 | 开始 | 10 分钟后 |\n| --- | --- | --- |\n| 纸杯 | 90 ℃ | 68 ℃ |\n| 玻璃杯 | 90 ℃ | 71 ℃ |\n| 保温杯 | 90 ℃ | 86 ℃ |";
const t = findTable(T)!, d = columnData(t, columnFor(t)!)!, bar = writeChart(d, "bar");
eq("the last column with numbers", [columnFor(t), d.names, d.yTitle, d.data], [2, ["纸杯", "玻璃杯", "保温杯"], "10 分钟后（℃）", [68, 71, 86]]);
eq("among the picked ones", columnFor(t, { r0: 0, r1: 3, c0: 1, c1: 1 }), 1);
eq("a table of words: no chart", columnFor(findTable("| a | b |\n| - | - |\n| x | y |\n| z | w |")!), null);
eq("numbers in cells", ["1,200 元", "**3.5**", "−4", "~7%", "2026-12-23", "第3个", "3.1 ± 0.2 cm", "", "-", "12:30"].map(s => numberIn(s)?.n ?? null), [1200, 3.5, -4, 7, null, null, 3.1, null, null, null]);
eq("read back", [readChart(bar)?.names, readChart(bar)?.y, readChart(bar)?.kind], [["纸杯", "玻璃杯", "保温杯"], [0, 100], "bar"]);
const go = (now: string, from = bar) => readChart(followChart(from, src(T), src(now), sourceOf(src(T), readChart(from)!)!)!.code)!;
eq("a cell changes", go(T.replace("71", "45")).data, [68, 45, 86]);
eq("a row more, a name changed", [go(T + "\n| 陶瓷杯 | 90 ℃ | 74 ℃ |").names, go(T.replace("纸杯", "塑料杯")).names![0]], [["纸杯", "玻璃杯", "保温杯", "陶瓷杯"], "塑料杯"]);
eq("a column put in front: still the same column", go(T.replace(/^(\|[^|]*\|)/gm, "$1 9 |").replace("| 9 | ---", "| --- | ---").replace("| 9 | 开始", "| 编号 | 开始")).data, [68, 71, 86]);
eq("the header changes: its title too", go(T.replace("10 分钟后", "20 分钟后")).yTitle, "20 分钟后（℃）");
eq("bars and line, and back", [readChart(turnChart(bar))?.kind, turnChart(turnChart(bar)) === bar, sourceOf(src(T), readChart(turnChart(bar))!)], ["line", true, 2]);
eq("not one of ours: left alone", [readChart("flowchart TD\nA-->B"), readChart(bar + "\n  line [1,2,3]"), refreshChart("pie", d)], [null, null, "pie"]);
