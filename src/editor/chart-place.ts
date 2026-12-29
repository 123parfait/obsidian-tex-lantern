// Where the little charts of 0.5.5 灯笺 stand in a note: under their formula or table, with nothing but blank lines (or
// other charts) between. Inside a quote or callout the "> " in front of each line is kept.
import type { Text } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { type Chart, readChart } from "../core/chart";

/** A drawing's code in the note. */
export interface CodeBlock {
  /** Its lines, with the ``` ones; and the offsets of its code. */
  first: number; last: number; from: number; to: number; codeFrom: number; codeTo: number;
  /** What stands before each line ("> "). */
  pre: string;
  code: string;
}
export interface ChartBlock extends CodeBlock {
  /** null = its code cannot be read right now (half written). */
  chart: Chart | null;
}

const PRE = /^(?:\s*>\s?)*/, MOST = 60;
export const before = (line: string) => PRE.exec(line)![0];
const bare = (line: string) => line.slice(before(line).length);
const fence = (line: string) => /^\s*```/.test(bare(line));
const opens = (line: string) => /^\s*```+\s*mermaid\b/.test(bare(line));

/** The ```mermaid block that starts on line `n`. */
export function mermaidAt(doc: Text, n: number, most = 400): CodeBlock | null {
  const a = doc.line(n);
  if (!opens(a.text)) return null;
  const pre = before(a.text), lines: string[] = [];
  for (let i = n + 1; i <= Math.min(doc.lines, n + most); i++) {
    const l = doc.line(i);
    if (!fence(l.text)) { lines.push(l.text.startsWith(pre) ? l.text.slice(pre.length) : bare(l.text)); continue; }
    const code = lines.join("\n");
    return !lines.length ? null : { first: n, last: i, from: a.from, to: l.to, codeFrom: doc.line(n + 1).from, codeTo: l.from - 1, pre, code };
  }
  return null;
}

/** The xychart block that starts on line `n`. */
export function chartAt(doc: Text, n: number): ChartBlock | null {
  const b = mermaidAt(doc, n, MOST);
  return b && /^\s*xychart(?:-beta)?\s*$/m.test(b.code) ? { ...b, chart: readChart(b.code) } : null;
}

/** The chart block that line `n` is a line of. */
export function chartAround(doc: Text, n: number): ChartBlock | null {
  for (let i = n; i >= Math.max(1, n - MOST); i--) if (fence(doc.line(i).text)) {
    const c = opens(doc.line(i).text) ? chartAt(doc, i) : null;
    if (c && c.last >= n) return c;
    if (i < n) return null;
  }
  return null;
}

const text = (doc: Text, n: number) => n >= 1 && n <= doc.lines && !!bare(doc.line(n).text).trim() && !fence(doc.line(n).text);
/** The table or paragraph line `n` is in (up to the blank lines around it). */
export function pieceAt(doc: Text, n: number): { first: number; last: number; text: string } | null {
  if (!text(doc, n)) return null;
  let a = n, b = n;
  while (text(doc, a - 1) && n - a < 500) a--;
  while (text(doc, b + 1) && b - n < 500) b++;
  const lines: string[] = [];
  for (let i = a; i <= b; i++) lines.push(bare(doc.line(i).text));
  return { first: a, last: b, text: lines.join("\n") };
}

/** The charts that stand under a piece ending on line `last`. */
export function chartsBelow(doc: Text, last: number): ChartBlock[] {
  const out: ChartBlock[] = [];
  for (let n = last + 1; n <= doc.lines; n++) {
    if (!bare(doc.line(n).text).trim()) continue;
    const c = chartAt(doc, n);
    if (!c) break;
    out.push(c); n = c.last;
  }
  return out;
}

/** The table or paragraph a chart stands under; null = it stands alone. */
export function sourceAbove(doc: Text, first: number): string | null {
  for (let n = first - 1; n >= 1; n--) {
    if (!bare(doc.line(n).text).trim()) continue;
    if (!fence(doc.line(n).text)) return pieceAt(doc, n)?.text ?? null;
    const c = chartAround(doc, n);
    if (!c) return null;
    n = c.first;
  }
  return null;
}

/** New code for a chart, as the smallest change of the note. */
export function codeChange(doc: Text, c: CodeBlock, neu: string): { from: number; to: number; insert: string } | null {
  const old = doc.sliceString(c.codeFrom, c.codeTo), put = neu.split("\n").map(l => c.pre + l).join("\n");
  if (old === put) return null;
  let a = 0, z = 0;
  while (a < old.length && a < put.length && old[a] === put[a]) a++;
  while (z < old.length - a && z < put.length - a && old[old.length - 1 - z] === put[put.length - 1 - z]) z++;
  return { from: c.codeFrom + a, to: c.codeTo - z, insert: put.slice(a, put.length - z) };
}

/** The drawn block an element of the page is in, and the line its code starts on. */
export function drawnBlock(view: EditorView, el: Element): { root: Element; line: number } | null {
  const root = el.closest("svg")?.closest(".cm-embed-block, .cm-preview-code-block, .cm-lang-mermaid");
  if (!root || !view.contentDOM.contains(root)) return null;
  try { return { root, line: view.state.doc.lineAt(view.posAtDOM(root)).number }; } catch { return null; }
}
