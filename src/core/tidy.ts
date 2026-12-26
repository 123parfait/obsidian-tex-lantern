// 整理格式 (user, 12-22): text pasted from ChatGPT, Claude or a web page, or an AI answer, put into proper Markdown so
// Obsidian shows it: \( \) and \[ \] formulas → $ and $$, "•" bullets → "- ", lines split by tabs → a table, a table
// indented inside a list item → at the line start, the blank lines a table or a $$ block needs. Only the form changes:
// no word is added, dropped or reworded. Code is never touched: fences (also indented inside a list, also one never
// closed: the rest is code), indented code blocks and `inline` code of any number of backticks. \[ \] becomes a
// formula only when what is inside looks like one (\[1\] is a bracket written out). Plain text comes back as it was.
// An AI answer as it comes (auto) gets only the safest of these: no tab tables (that is for 整理格式, with its preview).

export type TidyKind = "inline" | "display" | "bullet" | "tabs" | "outdent" | "blank";
export interface Tidied { text: string; /** What was changed, how many of each (empty = nothing to do). */ fixes: { kind: TidyKind; n: number }[] }

const BULLET = /^(\s*)[•●◦▪▫‣⁃∙·]\s+/;
const TABLE_ROW = /^\s*\|.*\|\s*$/;
const TABLE_SEP = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;

/** The text with its formatting tidied, and what was done. auto = an AI answer as it comes: only the safest changes. */
export function tidyMarkdown(text: string, opts: { auto?: boolean } = {}): Tidied {
  const n: Record<TidyKind, number> = { inline: 0, display: 0, bullet: 0, tabs: 0, outdent: 0, blank: 0 };
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  // pieces: code stays as it is; the rest is tidied
  const out = codeSplit(text.replace(/\r\n/g, "\n")).map(([code, p]) => (code ? p : tidyPlain(p, n, !!opts.auto))).join("\n");
  const fixes = (Object.keys(n) as TidyKind[]).filter(k => n[k] > 0).map(kind => ({ kind, n: n[kind] }));
  return { text: fixes.length ? out.replace(/\n/g, eol) : text, fixes };
}

const FENCE = /^\s*(`{3,}|~{3,})/;
const LIST_ITEM = /^\s*(?:[-*+]|\d+[.)])\s/;
const INDENTED = /^( {4,}|\t)/;
/**
 * The text in pieces, [is code, text] (joined again with line breaks): a fenced block from its fence to the closing
 * one (same sign, at least as long; never closed = to the end), and an indented block (4 spaces or a tab, after a
 * blank line, not under a list item or other indented text, where it is the item's own text).
 */
export function codeSplit(text: string): [boolean, string][] {
  const lines = text.split("\n"), out: [boolean, string][] = [];
  let plain: string[] = [], lastText = "";
  const flush = () => { if (plain.length) out.push([false, plain.join("\n")]); plain = []; };
  for (let i = 0; i < lines.length;) {
    const l = lines[i], f = FENCE.exec(l);
    if (f) {
      const sign = f[1][0], len = f[1].length;
      let j = i + 1;
      while (j < lines.length) { const c = /^\s*(`{3,}|~{3,})\s*$/.exec(lines[j]); if (c && c[1][0] === sign && c[1].length >= len) break; j++; }
      flush(); out.push([true, lines.slice(i, j + 1).join("\n")]);
      i = j + 1; lastText = "```"; continue;
    }
    const blankBefore = i === 0 || lines[i - 1].trim() === "";
    if (INDENTED.test(l) && l.trim() && blankBefore && !LIST_ITEM.test(lastText) && !/^\s/.test(lastText)) {
      let j = i;
      while (j < lines.length && (INDENTED.test(lines[j]) || (lines[j].trim() === "" && j + 1 < lines.length && INDENTED.test(lines[j + 1])))) j++;
      flush(); out.push([true, lines.slice(i, j).join("\n")]);
      i = j; continue;
    }
    if (l.trim()) lastText = l;
    plain.push(l); i++;
  }
  flush();
  return out;
}

/** Inside \[ \]: a formula (a command, ^ _ = < > +, an operator between numbers, several lines, one letter), not a word or number. */
const looksMath = (body: string) => /\\[a-zA-Z]|[\^_=<>+]|\d\s*[-*/]\s*\d|\n/.test(body) || /^\s*[a-zA-Z]\d*\s*$/.test(body);

function tidyPlain(text: string, n: Record<TidyKind, number>, auto: boolean): string {
  // inline code (any number of backticks) is kept aside while formulas are changed
  const codes: string[] = [];
  let t = text.replace(/(`+)[^\n]*?\1/g, m => `\uE000${codes.push(m) - 1}\uE000`);
  // a LaTeX line break "\\" (as in "\\[2pt]") is never the start of a formula: kept aside too
  t = t.replace(/\\\\/g, "\uE001");
  // \[ … \] (also over several lines) → $$ … $$ on lines of their own
  t = t.replace(/[ \t]*\\\[([\s\S]+?)\\\][ \t]*/g, (m: string, body: string, at: number, all: string) => {
    if (!looksMath(body)) return m;
    n.display++;
    const inner = body.trim(), before = all[at - 1], after = all[at + m.length];
    const lead = before === undefined || before === "\n" ? "" : "\n", tail = after === undefined || after === "\n" ? "" : "\n";
    return `${lead}$$${inner.includes("\n") ? "\n" + inner + "\n" : inner}$$${tail}`;
  });
  // \( … \) → $…$ (no spaces just inside the $, or Obsidian does not see a formula)
  t = t.replace(/\\\(((?:(?!\n\s*\n)[\s\S])+?)\\\)/g, (_m, body: string) => { n.inline++; return `$${body.trim()}$`; });
  t = t.replace(/\uE001/g, "\\\\").replace(/\uE000(\d+)\uE000/g, (_m, i: string) => codes[Number(i)]);
  let lines = t.split("\n");
  lines = lines.map(l => { const m = BULLET.exec(l); if (!m || !l.slice(m[0].length).trim()) return l; n.bullet++; return `${m[1]}- ${l.slice(m[0].length)}`; });
  if (!auto) lines = tabTables(lines, n);
  lines = outdentTables(lines, n);
  lines = blanks(lines, n);
  return lines.join("\n");
}

/** Two or more lines in a row, each split by tabs into the same number (2+) of cells → a Markdown table. */
function tabTables(lines: string[], n: Record<TidyKind, number>): string[] {
  const out: string[] = [];
  for (let i = 0; i < lines.length;) {
    const cells = (l: string) => (l.includes("\t") && !TABLE_ROW.test(l) ? l.trim().split(/\t+/).length : 0);
    const k = cells(lines[i]);
    let j = i;
    while (k >= 2 && j < lines.length && cells(lines[j]) === k) j++;
    if (k >= 2 && j - i >= 2) {
      const row = (l: string) => `| ${l.trim().split(/\t+/).map(c => c.trim().replace(/\|/g, "\\|")).join(" | ")} |`;
      out.push(row(lines[i]), `|${" --- |".repeat(k)}`, ...lines.slice(i + 1, j).map(row));
      n.tabs++;
      i = j;
    } else out.push(lines[i++]);
  }
  return out;
}

/** A table indented under a list item (Obsidian does not draw it there) → at the line start. */
function outdentTables(lines: string[], n: Record<TidyKind, number>): string[] {
  const out = [...lines];
  for (let i = 0; i + 1 < out.length; i++) {
    if (!/^\s+\|/.test(out[i]) || !TABLE_ROW.test(out[i]) || !TABLE_SEP.test(out[i + 1])) continue;
    let j = i;
    while (j < out.length && TABLE_ROW.test(out[j])) { out[j] = out[j].trim(); j++; }
    n.outdent++;
    i = j - 1;
  }
  return out;
}

/** One blank line before and after a table and a $$ block (several blank lines in a row → one). */
function blanks(lines: string[], n: Record<TidyKind, number>): string[] {
  const out: string[] = [];
  const isRow = (l: string | undefined) => l !== undefined && TABLE_ROW.test(l) && !/^\s/.test(l);
  let inMath = false;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i], tr = l.trim(), prev = out[out.length - 1], next = lines[i + 1];
    const oneLine = !inMath && tr.startsWith("$$") && tr.length > 4 && tr.endsWith("$$");
    const opens = !inMath && tr.startsWith("$$") && !oneLine, closes = inMath && tr.endsWith("$$");
    const tableStart = isRow(l) && !isRow(prev) && TABLE_SEP.test(next ?? ""), tableEnd = isRow(l) && !isRow(next) && !inMath;
    if (!inMath && (oneLine || opens || tableStart) && prev !== undefined && prev.trim() !== "") { out.push(""); n.blank++; }
    if (!inMath && tr === "" && prev?.trim() === "") { n.blank++; continue; }
    out.push(l);
    if (opens) inMath = true; else if (closes) inMath = false;
    if ((oneLine || closes || tableEnd) && next !== undefined && next.trim() !== "") { out.push(""); n.blank++; }
  }
  return out;
}

/** Words for what was done (the preview's list). */
export function tidyWords(f: { kind: TidyKind; n: number }, zh: boolean): string {
  const W: Record<TidyKind, [string, string]> = {
    inline: [`${f.n} 个行内公式：\\( \\) 改成 $ $`, `${f.n} inline formula(s): \\( \\) → $ $`],
    display: [`${f.n} 个公式块：\\[ \\] 改成 $$ $$`, `${f.n} formula block(s): \\[ \\] → $$ $$`],
    bullet: [`${f.n} 个「•」改成列表「-」`, `${f.n} “•” bullet(s) → “-” list`],
    tabs: [`${f.n} 个表格（Tab 分隔）改成 Markdown 表格`, `${f.n} tab-separated table(s) → Markdown table`],
    outdent: [`${f.n} 个表格从列表里移出来（不然显示不成表格）`, `${f.n} table(s) moved out of a list item (so they show as tables)`],
    blank: [`表格、公式块前后补齐空行（${f.n} 处）`, `Blank lines around tables and formula blocks (${f.n})`],
  };
  return W[f.kind][zh ? 0 : 1];
}
