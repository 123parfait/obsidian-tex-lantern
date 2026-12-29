// The numbers of the drawings in an answer (0.5.5 灯笺, the user's bottom line of 12-24: nothing made up): which of them
// say something, and which only place things on the page.
//   words   in a box, on a line, a title, a label of a sketch: "加热到 92 °C". Compared as in any sentence
//   data    what the drawing is made of: the bars and points of a chart, the parts of a pie, a flow's amounts
// Left alone: ids, styles, where things stand, how far an axis goes, and the days of a progress chart (a plan of what
// will be, moved by hand afterwards; dates written like that are not compared in a sentence either). Pure.
import { isFlow, readFlow } from "./flow";
import { type Num, numbersIn } from "./numbers";

/** data = the drawing is worked out from it: no words can stand there. block = where the whole drawing ends. */
export interface DrawnNum extends Num { data?: true; end: number }

const BLOCK = /(^|\n)([ \t]*```+[ \t]*(svg|mermaid)[^\n]*\n)([\s\S]*?)\n[ \t]*```+[ \t]*(?=\n|$)/gi;
type Span = [from: number, to: number];

/** Every drawing in a text blanked out, all places kept (what is left is what `numbersIn` and the screen show as text). */
export const withoutDrawings = (md: string) => md.replace(BLOCK, m => m.replace(/[^\n]/g, " "));

export function numbersInDrawings(md: string): DrawnNum[] {
  const out: DrawnNum[] = [];
  for (const m of md.matchAll(BLOCK)) {
    const code = m[4], at = m.index + m[1].length + m[2].length, end = m.index + m[0].length;
    const { words, data } = m[3].toLowerCase() === "svg" ? { words: svgWords(code), data: [] } : mermaid(code);
    const put = (n: Num, more: { data?: true } = {}) => out.push({ ...n, from: at + n.from, to: at + n.to, end, ...more });
    for (const n of numbersIn(only(code, words))) put(n);
    for (const [a, b] of data) for (const n of code.slice(a, b).matchAll(/-?\d+(?:\.\d+)?(?:e[-+]?\d+)?/gi)) {
      put({ from: a + n.index, to: a + n.index + n[0].length, text: n[0], value: Number(n[0]), step: 10 ** -(n[0].split(".")[1]?.length ?? 0) }, { data: true });
    }
  }
  return out.sort((a, b) => a.from - b.from);
}

/** The code with only these parts left; what stands between two of them never joins them. */
function only(code: string, spans: readonly Span[]): string {
  const keep = new Array<boolean>(code.length).fill(false);
  for (const [a, b] of spans) keep.fill(true, a, b);
  return Array.from({ length: code.length }, (_, i) => (keep[i] || code[i] === "\n" ? code[i] : "\u0001")).join("");
}

function svgWords(code: string): Span[] {
  const out: Span[] = [];
  for (const m of code.matchAll(/<(text|title|desc)\b[^>]*>([\s\S]*?)<\/\1>/gi)) {
    const at = m.index + m[0].indexOf(">") + 1;
    for (const w of m[2].matchAll(/(^|>)([^<]+)/g)) out.push([at + w.index + w[1].length, at + w.index + w[0].length]);
  }
  return out;
}

function mermaid(code: string): { words: Span[]; data: Span[] } {
  const words: Span[] = [], data: Span[] = [];
  if (isFlow(code)) {
    const f = readFlow(code);
    f?.nodes.forEach(n => { if (n.at) words.push([n.at.from, n.at.to]); });
    f?.statements.forEach(s => s.links.forEach(l => words.push([l.from, l.to])));
    for (const m of code.matchAll(/^\s*subgraph\b.*$/gm)) words.push([m.index, m.index + m[0].length]);
    return { words, data };
  }
  const kind = /^\s*([A-Za-z]+)/m.exec(code.replace(/^\s*%%.*$/gm, ""))?.[1].toLowerCase() ?? "";
  let at = 0, first = true;
  for (const l of code.split("\n")) {
    const from = at, to = at + l.length, part = (re: RegExp, into: Span[]) => { const m = re.exec(l); if (m) into.push([from + m.index + m[1].length, from + m.index + m[1].length + m[2].length]); };
    at = to + 1;
    if (!l.trim() || /^\s*(?:%%|classDef\b|class\b.*:::|style\b|---)/.test(l)) continue;
    if (first) { first = false; if (kind === "pie") part(/(\btitle\s+)(.+)/, words); continue; }
    if (kind.startsWith("xychart")) {
      part(/(^\s*(?:bar|line)\b[^[]*\[)([^\]]*)/, data);
      if (/^\s*title\b/.test(l)) words.push([from, to]);
      for (const q of l.matchAll(/"[^"]*"/g)) if (!/^\s*title\b/.test(l)) words.push([from + q.index, from + q.index + q[0].length]);
    } else if (kind === "pie") { part(/(^\s*)("[^"]*"|title\b.*)/, words); part(/("\s*:\s*)(\S+)/, data); }
    else if (kind.startsWith("sankey")) { part(/(^)(.*)(?=,[^,]*$)/, words); part(/(,)([^,]*)$/, data); }
    else if (kind === "gantt" || kind.startsWith("quadrant")) { if (!/^\s*(?:dateFormat|axisFormat|tickInterval|excludes|includes|todayMarker|weekday)\b/.test(l)) part(/(^)([^:]*)/, words); }
    else words.push([from, to]);
  }
  return { words, data };
}
