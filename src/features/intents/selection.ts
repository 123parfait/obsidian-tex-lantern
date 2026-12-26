// Selected text → the same text as a structure: lines → list / numbered / to-dos / table / quote / code,
// a word or phrase → bold / highlight / italic / link / code font / crossed out, plain math → a formula.
// As gray text after a short pause (Tab applies, Alt+] shows the next choice, Esc says no) only what the text itself
// asks for: lines, and plain math. "Bold" on every word you select said nothing the toolbar does not (user 12-26).
import { type Suggestion, wholeMath } from "../../core";
import { rememberEn } from "./en-hints";

export interface Conversion { id: string; out: string; zh: string; en: string }
const MAX_CHARS = 1500, MAX_LINES = 30, MAX_PHRASE = 60;

const MARKER = /^\s*([-*+]\s+(\[.\]\s+)?|\d+[.)、]\s*|>\s*)/;
const isListLine = (l: string) => /^\s*([-*+]\s|\d+[.)]\s)/.test(l);

/** Split every line into the same number of cells (2 or more), or null. */
function cells(lines: string[]): string[][] | null {
  for (const sep of [/\t/, /\s*\|\s*/, /\s*[，,]\s*/, / {2,}/, /\s*[：:]\s*/]) {
    const rows = lines.map(l => l.trim().replace(/^\||\|$/g, "").split(sep).map(c => c.trim()));
    if (rows.every(r => r.length >= 2 && r.length === rows[0].length && r.length <= 10)) return rows;
  }
  return null;
}
const tableOf = (rows: string[][]) => [rows[0], rows[0].map(() => "---"), ...rows.slice(1)].map(r => "| " + r.join(" | ") + " |").join("\n");

/** Lines with a table among them (or its head row and other lines): "- | a | b |" would only break it (real Obsidian, 12-25). */
export function withTable(text: string): boolean {
  const lines = text.split("\n").filter(l => l.trim()), piped = lines.filter(l => /^\s*\|.*\|\s*$/.test(l));
  return piped.length > 0 && (piped.length < lines.length || piped.some(l => /^[\s|:-]*-[\s|:-]*$/.test(l)));
}

function manyLines(text: string): Conversion[] {
  const lines = text.split("\n").filter(l => l.trim());
  if (lines.some(isListLine)) return []; // list lines selected: Tab keeps indenting them, as always
  if (withTable(text)) return [];
  const items = lines.map(l => l.replace(MARKER, "").trim());
  const out: Conversion[] = [];
  const rows = cells(items);
  if (rows && rows.length >= 2) out.push({ id: "table", out: tableOf(rows), zh: "选中的几行变成表格（第一行当表头）", en: "Turn these lines into a table (first line = header)" });
  out.push({ id: "ul", out: items.map(i => "- " + i).join("\n"), zh: "选中的几行变成要点列表", en: "Turn these lines into a bullet list" });
  out.push({ id: "ol", out: items.map((i, k) => `${k + 1}. ${i}`).join("\n"), zh: "选中的几行变成 1、2、3 编号", en: "Turn these lines into a numbered list" });
  out.push({ id: "todo", out: items.map(i => "- [ ] " + i).join("\n"), zh: "选中的几行变成待办清单", en: "Turn these lines into a to-do list" });
  out.push({ id: "quote", out: lines.map(l => "> " + l.trim()).join("\n"), zh: "选中的几行变成引用", en: "Turn these lines into a quote" });
  if (lines.some(l => /[;{}=()]|^\s{2,}/.test(l))) out.push({ id: "code", out: "```\n" + text.replace(/\n+$/, "") + "\n```", zh: "选中的几行放进代码块", en: "Put these lines in a code block" });
  return out;
}

function oneLine(t: string, wholeLine: boolean): Conversion[] {
  if (/^(\*\*|==|~~|`|\$|\[\[|#|>|\||- )/.test(t)) return []; // already marked up
  const out: Conversion[] = [];
  const tex = /[\d=+\-*/^]|平方|根号|sqrt/.test(t) ? wholeMath(t) : null;
  if (tex) out.push({ id: "formula", out: `$${tex}$`, zh: "变成公式", en: "Turn into a formula" });
  if (t.length > MAX_PHRASE) {
    out.push({ id: "quote", out: "> " + t, zh: "变成引用", en: "Turn into a quote" });
    out.push({ id: "highlight", out: `==${t}==`, zh: "用荧光笔标出来", en: "Highlight it" });
    out.push({ id: "bold", out: `**${t}**`, zh: "加粗", en: "Make it bold" });
    return out;
  }
  out.push({ id: "bold", out: `**${t}**`, zh: "加粗", en: "Make it bold" });
  out.push({ id: "highlight", out: `==${t}==`, zh: "用荧光笔标出来", en: "Highlight it" });
  out.push({ id: "italic", out: `*${t}*`, zh: "变成斜体", en: "Make it italic" });
  if (t.length <= 40 && !/[.。!?！？]/.test(t)) out.push({ id: "link", out: `[[${t}]]`, zh: "变成链到这篇笔记的链接", en: "Turn into a link to a note with this name" });
  if (wholeLine && t.length <= 40) out.push({ id: "heading", out: `## ${t}`, zh: "变成标题", en: "Turn into a heading" });
  out.push({ id: "inline-code", out: "`" + t + "`", zh: "变成代码字体", en: "Show in code font" });
  out.push({ id: "strike", out: `~~${t}~~`, zh: "划掉", en: "Cross it out" });
  return out;
}

/**
 * What the selected text could become. atLineStart: the selection starts at the start of a line (lists and tables
 * need that). wholeLine: it is exactly one whole line.
 */
export function convertSelection(text: string, atLineStart: boolean, wholeLine: boolean): Conversion[] {
  const t = text.trim();
  if (!t || text.length > MAX_CHARS || text.split("\n").length > MAX_LINES) return [];
  if (/```|\$\$/.test(text)) return [];
  if (t.includes("\n")) return atLineStart ? manyLines(text) : [];
  return oneLine(t, wholeLine);
}

/** What is offered as gray text for the selection from..to (cursor at head). Spaces around one line stay. */
export function selectionSuggestions(text: string, from: number, to: number, head: number, atLineStart: boolean): Suggestion[] {
  const lead = /^\s*/.exec(text)?.[0] ?? "", trail = /\s*$/.exec(text)?.[0] ?? "";
  return convertSelection(text, atLineStart, false).filter(c => text.trim().includes("\n") || c.id === "formula").map(c =>
    rememberEn({ id: "sel:" + c.id, from, to, pos: head, insert: c.out.includes("\n") ? c.out : lead + c.out + trail, replace: true, hint: c.zh, math: false }, c.en));
}
