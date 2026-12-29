// The little charts of 0.5.5 灯笺 (公式带曲线, 表格变图表) as Mermaid xychart code: written, read back and refreshed.
// Nothing is hidden in the note to say what a chart belongs to: it belongs to the formula or the table right above it
// as long as its numbers are theirs. Change its numbers by hand and it is yours: it no longer follows.
// What you changed around the numbers (titles, colors, more lines of code) stays when it follows.
import { type Table, type CellBox, cellsOf } from "./table";
import { type Curve, type Plot, curveOf, readPlot } from "./plot";

export interface Chart {
  /** Names along the bottom (from a table), or a number range (a curve). */
  names?: string[]; range?: [number, number];
  xTitle: string; yTitle: string; y?: [number, number];
  kind: "bar" | "line"; data: number[];
  /** The lines of the code they stand on. */
  at: { x: number; y: number; data: number };
}
export interface ChartData { names?: string[]; range?: [number, number]; xTitle: string; yTitle: string; data: number[] }

const NUM = "[-+]?(?:\\d+\\.?\\d*|\\.\\d+)(?:e[-+]?\\d+)?", TITLE = '(?:"([^"]*)"|([^"\\[\\d\\s-][^"\\[\\s]*))?\\s*';
const RANGE = new RegExp(`^${TITLE}(?:(${NUM})\\s*-->\\s*(${NUM}))?\\s*$`, "i");
const LOOK = '%%{init: {"xyChart": {"width": 600, "height": 300}, "themeVariables": {"xyChart": {"plotColorPalette": "#7c3aed"}}}}%%';
const quoted = (s: string) => `"${s.replace(/"/g, "”").replace(/\s+/g, " ").trim()}"`;

/** One chart of one row of numbers; null = something else (or half written). */
export function readChart(code: string): Chart | null {
  const lines = code.split("\n");
  if (!/^\s*xychart(?:-beta)?\s*$/.test(lines.find(l => l.trim() && !/^\s*%%/.test(l)) ?? "")) return null;
  const c: Partial<Chart> = { xTitle: "", yTitle: "" }, at = { x: -1, y: -1, data: -1 };
  for (let i = 0; i < lines.length; i++) {
    const m = /^\s*(x-axis|y-axis|bar|line)\b\s*(.*?)\s*$/.exec(lines[i]);
    if (!m) continue;
    if (m[1] === "x-axis") {
      const list = /^(?:"([^"]*)"|([^"[\s]+))?\s*\[(.*)\]$/.exec(m[2]), r = list ? null : RANGE.exec(m[2]);
      if (list) { c.xTitle = list[1] ?? list[2] ?? ""; c.names = [...list[3].matchAll(/"([^"]*)"|([^",]+)/g)].map(x => x[1] ?? x[2].trim()).filter((x, k, a) => x || a.length === 1); }
      else if (r?.[3] !== undefined) { c.xTitle = r[1] ?? r[2] ?? ""; c.range = [Number(r[3]), Number(r[4])]; }
      at.x = i;
    } else if (m[1] === "y-axis") {
      const r = RANGE.exec(m[2]);
      if (r) { c.yTitle = r[1] ?? r[2] ?? ""; if (r[3] !== undefined) c.y = [Number(r[3]), Number(r[4])]; }
      at.y = i;
    } else {
      const d = /\[([^\]]*)\]/.exec(m[2]);
      if (!d || at.data >= 0) return null; // two rows of numbers: not one of these
      c.kind = m[1] as "bar" | "line"; c.data = d[1].split(",").map(x => (x.trim() ? Number(x) : NaN)); at.data = i;
      if (c.data.some(n => !Number.isFinite(n))) return null;
    }
  }
  return at.data >= 0 && at.x >= 0 && (c.names || c.range) ? { ...(c as Chart), at } : null;
}

/** Round ends for the upright axis: 0 is in it unless all the numbers are far from it. */
export function axisFor(data: number[], bars: boolean): [number, number] {
  let lo = Math.min(...data), hi = Math.max(...data);
  if (lo >= 0 && (bars || lo < hi * 0.7)) lo = 0;
  if (hi <= 0 && (bars || hi > lo * 0.7)) hi = 0;
  if (hi === lo) { hi += Math.abs(hi) * 0.1 || 1; lo -= Math.abs(lo) * 0.1; }
  const raw = (hi - lo) / 5, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].find(k => k * p >= raw)! * p;
  // a little room over the highest point
  const a = lo === 0 ? 0 : Math.floor(lo / step) * step, b = hi === 0 ? 0 : Math.ceil((hi + (hi - lo) * 0.02) / step) * step;
  return [Number(a.toPrecision(10)), Number(b.toPrecision(10))];
}

const xLine = (d: ChartData) => `x-axis ${d.names ? (d.xTitle ? quoted(d.xTitle) + " " : "") + `[${d.names.map(quoted).join(", ")}]` : `${quoted(d.xTitle)} ${d.range![0]} --> ${d.range![1]}`}`;
const yLine = (title: string, y: [number, number]) => `y-axis ${title ? quoted(title) + " " : ""}${y[0]} --> ${y[1]}`;

export function writeChart(d: ChartData, kind: "bar" | "line"): string {
  return [LOOK, "xychart-beta", "  " + xLine(d), "  " + yLine(d.yTitle, axisFor(d.data, kind === "bar")), `  ${kind} [${d.data.join(", ")}]`].join("\n");
}

/** The chart with new numbers. The upright axis stays while they fit it well, so that you see the curve move. */
export function refreshChart(code: string, d: ChartData, was?: ChartData): string {
  const c = readChart(code), lines = code.split("\n");
  if (!c) return code;
  const pad = (i: number) => /^\s*/.exec(lines[i])![0];
  const lo = Math.min(...d.data), hi = Math.max(...d.data);
  const fits = c.y && lo >= c.y[0] && hi <= c.y[1] && Math.max(hi, 0) - Math.min(lo, 0) > (c.y[1] - c.y[0]) * 0.4;
  const y = fits ? c.y! : axisFor(d.data, c.kind === "bar");
  // a title that was made here follows (the header changed); one you wrote stays
  const xTitle = was && was.xTitle === c.xTitle ? d.xTitle : c.xTitle, yTitle = was && was.yTitle === c.yTitle ? d.yTitle : c.yTitle;
  const put = (i: number, s: string) => { lines[i] = pad(i) + s; };
  // the line you may be typing in right now stays as it is when it already says this
  if (xTitle !== c.xTitle || String(c.names ?? c.range) !== String(d.names ?? d.range)) put(c.at.x, xLine({ ...d, xTitle }));
  put(c.at.data, lines[c.at.data].trim().replace(/\[[^\]]*\]/, `[${d.data.join(", ")}]`));
  if (c.at.y >= 0) put(c.at.y, yLine(yTitle, y));
  return lines.join("\n");
}

/** The same numbers as bars, or as a line. */
export function turnChart(code: string): string {
  const c = readChart(code);
  if (!c) return code;
  const lines = code.split("\n");
  lines[c.at.data] = lines[c.at.data].replace(/^(\s*)(?:bar|line)\b/, `$1${c.kind === "bar" ? "line" : "bar"}`);
  return lines.join("\n");
}

const same = (a: number[], b: number[]) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) <= 1e-9 * Math.max(1, Math.abs(v)));

// ---- a formula's curve ----

export const curveData = (p: Plot, c: Curve): ChartData => ({ range: [c.from, c.to], xTitle: p.x, yTitle: p.name, data: c.ys });

/** The formulas of a piece of text, in order. */
export const formulasIn = (text: string) => [...text.matchAll(/\\[\s\S]|\$\$([\s\S]+?)\$\$|\$(?!\s)([^$\n]+?)\$/g)].map(m => m[1] ?? m[2]).filter((t): t is string => t !== undefined);

// ---- a table's chart ----

const plain = (s: string) => s.replace(/\*\*|__|==|`|\$|\[\[|\]\]/g, "").replace(/\\\|/g, "|").trim();
/** "90 ℃" → 90 and its unit; words that only hold a number are not one. */
export function numberIn(cell: string): { n: number; unit: string } | null {
  const m = /^[~≈¥$€£]?\s*([-+−]?(?:\d{1,3}(?:,\d{3})+|\d+)?(?:\.\d+)?)\s*(?:±\s*[\d.]+\s*)?([^\d\s,.:/-][^\d]{0,7})?$/.exec(plain(cell));
  if (!m || !/\d/.test(m[1])) return null;
  return { n: Number(m[1].replace(/,/g, "").replace("−", "-")), unit: (m[2] ?? "").trim() };
}

/** Column `c` of a table over its first column; null = not numbers. */
export function columnData(t: Pick<Table, "grid">, c: number): ChartData | null {
  if (c < 1 || c >= t.grid[0].length) return null;
  const rows = t.grid.slice(1).map(r => ({ name: plain(r[0]), v: numberIn(r[c]) })), full = rows.filter(r => r.v);
  if (full.length < 2 || full.length < rows.filter((_, i) => t.grid[i + 1][c].trim()).length * 0.6) return null;
  const units = new Set(full.map(r => r.v!.unit)), unit = units.size === 1 ? [...units][0] : "", head = plain(t.grid[0][c]);
  return { names: full.map(r => r.name || "–"), xTitle: "", yTitle: unit && !head.includes(unit) ? `${head}（${unit}）` : head, data: full.map(r => r.v!.n) };
}

/** The column to draw: the last one with numbers, among the picked ones if some were picked. */
export function columnFor(t: Pick<Table, "grid">, box?: CellBox): number | null {
  for (let c = Math.min(box?.c1 ?? Infinity, t.grid[0].length - 1); c >= Math.max(1, box?.c0 ?? 1); c--) if (columnData(t, c)) return c;
  return null;
}

// ---- following ----

/** What stands above a chart: a table, or text with formulas. */
export interface Source { table: Pick<Table, "grid"> | null; tex: string[] }
export function readSource(text: string): Source {
  const rows = text.split("\n");
  if (rows.length > 2 && rows.every(r => r.includes("|")) && /^[\s|:-]+$/.test(rows[1])) {
    const head = cellsOf(rows[0]);
    return { table: { grid: [head, ...rows.slice(2).map(r => { const c = cellsOf(r); return head.map((_, i) => c[i] ?? ""); })] }, tex: [] };
  }
  return { table: null, tex: formulasIn(text) };
}

function dataOf(s: Source, k: number, c: Chart): ChartData | null {
  if (c.names) return s.table && columnData(s.table, k);
  const p = s.tex[k] === undefined ? null : readPlot(s.tex[k]), v = p && c.range && curveOf(p, c.range[0], c.range[1], c.data.length);
  return p && v ? curveData(p, v) : null;
}
/** Which formula or column of `s` the numbers of the chart are; null = none (yours by hand). */
export function sourceOf(s: Source, c: Chart): number | null {
  const n = c.names ? s.table?.grid[0].length ?? 0 : s.tex.length;
  const hits = Array.from({ length: n }, (_, k) => k).filter(k => { const d = dataOf(s, k, c); return d && same(d.data, c.data); });
  return hits.find(k => dataOf(s, k, c)!.yTitle === c.yTitle) ?? hits[0] ?? null;
}

/** The same formula or column after a change (`k` in the old one). */
function moved(old: Source, now: Source, k: number): number {
  if (old.table && now.table) {
    const h = old.table.grid[0], w = now.table.grid[0], same = w.indexOf(h[k]);
    return h.length === w.length || same < 0 ? k : same;
  }
  if (old.tex.length === now.tex.length) return k;
  const i = now.tex.indexOf(old.tex[k]);
  return i < 0 ? k : i;
}

/** The chart after what it belongs to changed; null = that cannot be drawn right now (half written). */
export function followChart(code: string, old: Source, now: Source, k: number): { code: string; k: number } | null {
  const c = readChart(code);
  if (!c) return null;
  const to = moved(old, now, k), was = dataOf(old, k, c) ?? undefined;
  let d: ChartData | null;
  if (c.names) d = now.table && columnData(now.table, to);
  else {
    const p = now.tex[to] === undefined ? null : readPlot(now.tex[to]), v = p && c.range && curveOf(p, c.range[0], c.range[1]);
    d = p && v ? curveData(p, v) : null;
  }
  return d && { code: refreshChart(code, d, was), k: to };
}
