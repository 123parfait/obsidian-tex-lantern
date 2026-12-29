// A note as plain text, for comparing sentences (core/quote-check.ts): the marks of Markdown go (bold, highlights,
// links, list and heading marks, the bars of a table, the $ around a formula), what is written stays, and every
// character knows where it stands in the note. "手冲**三次**" and "手冲三次" are the same sentence; "2*3" and "23" are
// not: a star between two numbers is not a mark. The inside of code and formulas is left exactly as it is.
// No Obsidian here.
import { type Folded, findQuote, fold, saysEnough } from "../core/quote-check";
import { QUOTE_MAX } from "../core/source";

/** The text without its marks: `at[i]` = where character i of it stands in the note (one more at the end). */
export interface PlainNote { text: string; at: number[] }

const LINE_MARKS = /^[ \t]*(?:>[ \t]?)*[ \t]*(?:#{1,6}[ \t]+|(?:[-*+]|\d{1,9}[.)])[ \t]+(?:\[.\][ \t]+)?)?/;
const FENCE = /^\s*(?:`{3,}|~{3,})/, RULE = /^\s*\|?(?:\s*:?-{2,}:?\s*\|)+(?:\s*:?-{2,}:?\s*)?$|^\s*([-*_])(?:\s*\1){2,}\s*$/;

/** Where the formula that opens at `i` ("$…$", "$$…$$") closes; -1 = that $ is a dollar. */
function mathEnd(t: string, i: number, end: number): number {
  const two = t[i + 1] === "$", mark = two ? "$$" : "$";
  if (!two && (!t[i + 1] || /\s/.test(t[i + 1]))) return -1;
  for (let j = i + mark.length; j < end; j++) {
    if (t[j] === "\\") { j++; continue; }
    if (t.startsWith(mark, j) && (two || (!/\s/.test(t[j - 1]) && !/\d/.test(t[j + 1] ?? "")))) return j;
    if (!two && t[j] === "\n") return -1;
  }
  return -1;
}

export function plainNote(md: string): PlainNote {
  const out: string[] = [], at: number[] = [];
  const keep = (from: number, to: number) => { for (let i = from; i < to; i++) { out.push(md[i]); at.push(i); } };
  const gap = (i: number) => { out.push(" "); at.push(i); };
  let pos = 0, fence = false;
  while (pos <= md.length) {
    const nl = md.indexOf("\n", pos), end = nl < 0 ? md.length : nl, line = md.slice(pos, end);
    let next = end;
    if (FENCE.test(line)) fence = !fence;
    else if (fence) keep(pos, end);
    else if (!RULE.test(line)) next = lineOut(md, pos + (LINE_MARKS.exec(line)?.[0].length ?? 0), end, line.trimStart().startsWith("|"), keep, gap);
    if (next >= md.length) break;
    keep(next, next + 1); // the line break
    pos = next + 1;
  }
  at.push(md.length);
  return { text: out.join(""), at };
}

/** One line without its marks (a formula on its own lines is taken whole). Returns where it ends. */
function lineOut(t: string, from: number, end: number, row: boolean, keep: (a: number, b: number) => void, gap: (i: number) => void): number {
  let i = from;
  while (i < end) {
    const c = t[i], rest = t.slice(i, Math.min(end, i + 400));
    if (c === "\\" && /[!-/:-@[-`{-~]/.test(t[i + 1] ?? "")) { keep(i + 1, i + 2); i += 2; continue; }
    if (c === "`") { let k = 1; while (t[i + k] === "`") k++; const j = t.indexOf("`".repeat(k), i + k); if (j < 0 || j > end) { i += k; continue; } keep(i + k, j); i = j + k; continue; }
    if (c === "$") {
      const two = t[i + 1] === "$" ? 2 : 1, j = mathEnd(t, i, two === 2 ? t.length : end);
      if (j < 0) { keep(i, i + two); i += two; continue; }
      keep(i + two, j); i = j + two;
      if (i > end) { const nl = t.indexOf("\n", i); end = nl < 0 ? t.length : nl; }
      continue;
    }
    if (row && c === "|") { gap(i); i++; continue; }
    const link = /^!?\[\[([^\]|\n]*)(?:\|([^\]\n]*))?\]\]/.exec(rest) ?? /^!?\[([^\]\n]*)\]\([^)\n]*\)/.exec(rest);
    if (link) {
      const word = link[2] ?? link[1], a = i + link[0].indexOf(word, link[2] === undefined ? 0 : link[1].length + 3);
      if (c !== "!") keep(a, a + word.length); // a picture has no words
      i += link[0].length; continue;
    }
    const off = /^(?:\[\^[^\]\s]+\]|<\/?[a-zA-Z][^>\n]*>)/.exec(rest);
    if (off) { if (/^<br/i.test(off[0])) gap(i); i += off[0].length; continue; }
    if ("*_=~".includes(c)) { const n = marksAt(t, i, from, end); if (n) { i += n; continue; } }
    keep(i, i + 1); i++;
  }
  return end;
}

/** How many characters at `i` are marks of emphasis (0 = they are written: "2*3", "a_b", "x == y"). */
function marksAt(t: string, i: number, from: number, end: number): number {
  const c = t[i];
  let n = 1;
  while (i + n < end && t[i + n] === c) n++;
  const before = i > from ? t[i - 1] : " ", after = i + n < end ? t[i + n] : " ", open = !/\s/.test(after), shut = !/\s/.test(before);
  if (!open && !shut) return 0;
  if (c === "=" || c === "~") return n === 2 ? 2 : 0;
  if (c === "_") return /[\p{L}\p{N}]/u.test(before) && /[\p{L}\p{N}]/u.test(after) ? 0 : n;
  return n === 1 && /[\d)%]/.test(before) && /[\d(]/.test(after) ? 0 : n;
}

/** A quoted sentence as it is shown: without the marks, on one line. */
export const shownQuote = (quote: string) => plainNote(quote).text.replace(/\s+/g, " ").trim();

/** Signs of a formula as you read them. */
const SIGNS: [RegExp, string][] = [
  [/\\(?:text|mathrm|mathbf|mathit|operatorname)\s*\{([^{}]*)\}/g, "$1"], [/\\(?:left|right)\b\s*/g, ""], [/\\[,;:! ]|\\q?quad\b|~/g, " "], [/\^\s*(?:\{\s*\\circ\s*\}|\\circ(?![a-z]))/g, "°"],
  ...([["pm", "±"], ["mp", "∓"], ["times", "×"], ["cdot", "·"], ["leq?", "≤"], ["leqslant", "≤"], ["geq?", "≥"], ["geqslant", "≥"], ["neq?", "≠"], ["approx", "≈"], ["simeq", "≃"], ["sim", "~"], ["mu", "μ"], ["sigma", "σ"], ["alpha", "α"], ["beta", "β"], ["gamma", "γ"], ["Delta", "Δ"], ["Omega", "Ω"], ["to", "→"], ["rightarrow", "→"]] as const)
    .map(([w, s]): [RegExp, string] => [new RegExp(`\\\\${w}(?![A-Za-z])`, "g"), s]),
];
/** …for you to read: a row of a table with its bars ("5 | 10.4", not "5 10.4"), "10.2 ± 0.27" for "10.2 \\pm 0.27". Only shown so, never compared. */
export function quoteToRead(quote: string): string {
  const row = quote.trim(), cells = row.startsWith("|") && !row.includes("\n") ? row.replace(/^\||\|$/g, "").split("|").map(shownQuote).filter(Boolean) : null;
  const up = (t: string) => t.replace(/\^(?:\{([-−+]?\d+)\}|(\d))/g, (_: string, a?: string, b?: string) => [...(a ?? b ?? "")].map(c => "⁰¹²³⁴⁵⁶⁷⁸⁹"["0123456789".indexOf(c)] ?? (c === "+" ? "⁺" : "⁻")).join(""));
  return up(SIGNS.reduce((t, [re, to]) => t.replace(re, to), cells ? cells.join(" | ") : shownQuote(quote))).replace(/ {2,}/g, " ").trim();
}

/** A note made ready to look sentences up in (once, for all of them). */
export interface NoteText { md: string; plain: PlainNote; folded: Folded }
export const readyNote = (md: string): NoteText => { const plain = plainNote(md); return { md, plain, folded: fold(plain.text) }; };

/**
 * Where a quoted sentence stands in a note, word for word: [from, to) in the note as it is written. enough = it says
 * something by itself (or is a whole line of its own); without that it is no evidence, wherever it stands.
 */
export function quoteInNote(n: NoteText, quote: string): { at: { from: number; to: number }[]; enough: boolean } {
  // (compared with its line breaks: "pres-\nently" is one word only there)
  const words = shownQuote(quote), { text, at } = n.plain, found = findQuote({ text }, plainNote(quote).text, n.folded);
  const whole = (f: { from: number; to: number }) => {
    const a = text.lastIndexOf("\n", f.from - 1) + 1, b = text.indexOf("\n", f.to), rest = text.slice(a, f.from) + text.slice(f.to, b < 0 ? text.length : b);
    return !/[\p{L}\p{N}]/u.test(rest);
  };
  return { at: found.map(f => ({ from: at[f.from], to: at[f.to - 1] + 1 })), enough: saysEnough(words, found.length > 0 && found.every(whole)) };
}

const ENDS = "。！？；!?";
/**
 * The whole sentence a quoted piece belongs to (the whole row of a table, the whole item of a list): what is shown is
 * never a piece that leaves out the "not" in front of it. As given when that would be too long.
 */
export function sentenceAt(md: string, from: number, to: number): { from: number; to: number } {
  let a = md.lastIndexOf("\n", from - 1) + 1, b = md.indexOf("\n", to);
  if (b < 0) b = md.length;
  a += LINE_MARKS.exec(md.slice(a, Math.max(from, a)))?.[0].length ?? 0;
  if (!md.slice(a, b).trimStart().startsWith("|")) {
    const stop = (i: number) => ENDS.includes(md[i]) || (md[i] === "." && /\s/.test(md[i + 1] ?? " ") && /[A-Za-z)\]"”%]/.test(md[i - 1] ?? ""));
    for (let i = from - 1; i >= a; i--) if (stop(i)) { a = i + 1; break; }
    if (!stop(to - 1)) for (let i = to; i < b; i++) if (stop(i)) { b = i + 1; break; }
    if (stop(to - 1)) b = to;
  }
  while (a < from && /\s/.test(md[a])) a++;
  while (b > to && /\s/.test(md[b - 1])) b--;
  return b - a <= QUOTE_MAX ? { from: a, to: b } : { from, to };
}
