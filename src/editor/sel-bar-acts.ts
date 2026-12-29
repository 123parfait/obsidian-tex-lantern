// What the selection toolbar offers for the selected text, and what each local button does to the note (no DOM).
// Baseline 1.0 "选中就地改": the buttons depend on what is selected and keep their places; ✦ marks the ones that
// ask AI (they open the request box with the words filled in, nothing is sent before you press Tab there).
//   text on one line   B  I  S  link  ∑ formula  ✦ lantern
//   English sentence   B  I  link  ✦ translate  ✦ polish  ✦ lantern
//   several lines      list  to-do  table  quote  ✦ lantern
//   inside a table     B  I  chart (when a column holds numbers)  ✦ lantern
import type { EditorState, TransactionSpec } from "@codemirror/state";
import { contextAt, tidyMarkdown } from "../core";
import { convertSelection, withTable } from "../features/intents/selection";
import { T } from "../i18n";
import { canDraw } from "./chart-draw";
import { canMap } from "./mind-map";
import { pickedText } from "./table-pick";
import { platform } from "../platform";

export type BarKind = "text" | "en" | "lines" | "table";
export interface BarButton { id: string; label: string; tag: string; how: string; ai?: true }

/** The most text the toolbar shows for (a bigger selection gets only the lantern key's request box). */
const MAX_BAR = 12000;

/** What kind of selection this is, or null where the toolbar never shows (code, the properties block, formulas). */
export function barKind(state: EditorState, from: number, to: number): BarKind | null {
  if (to <= from || to - from > MAX_BAR) return null;
  const doc = state.doc, a = doc.lineAt(from), b = doc.lineAt(to);
  if (contextAt(doc, from).zone !== "text" || contextAt(doc, to).zone !== "text") return null;
  if (inProps(state, a.number)) return null;
  const text = doc.sliceString(from, to);
  if (!text.trim()) return null;
  if (/^\s*\|/.test(a.text) || /^\s*\|/.test(b.text)) return "table";
  if (a.number !== b.number && text.includes("\n")) return "lines";
  const latin = (text.match(/[A-Za-z]/g) ?? []).length, words = text.trim().split(/\s+/).length;
  return latin > text.length * 0.6 && words >= 4 ? "en" : "text";
}

function inProps(state: EditorState, n: number): boolean {
  const doc = state.doc;
  if (doc.lines < 2 || doc.line(1).text !== "---") return false;
  for (let i = 2; i <= Math.min(doc.lines, 400); i++) { const t = doc.line(i).text; if (t === "---" || t === "...") return n <= i; }
  return true;
}

const key = (k: string) => (platform.touch ? "" : platform.formatKey(k));
const B = (id: string, label: string, tag: string, how: string, ai?: true): BarButton => ({ id, label, tag, how, ...(ai ? { ai } : {}) });

/** The buttons for this kind of selection, in their fixed places. */
export function barButtons(kind: BarKind, state: EditorState, from: number, to: number): BarButton[] {
  // On a phone there is no key to name: only the typed way
  const typed = (k: string, sign: string) => (key(k) ? T(`也可以按 ${key(k)}，或两边打 ${sign}`, `Or press ${key(k)}, or type ${sign} on both sides`) : T(`也可以两边打 ${sign}`, `Or type ${sign} on both sides`));
  const bold = B("bold", "B", T("加粗", "Bold"), typed("Mod-B", "**"));
  const italic = B("italic", "I", T("斜体", "Italic"), typed("Mod-I", "*"));
  // 整理格式 (user 12-22): only when there is something to tidy (a plain sentence keeps the bar as it was)
  const tidy = kind !== "table" && tidyMarkdown(state.doc.sliceString(from, to)).fixes.length
    ? [B("tidy", T("¶ 整理格式", "¶ Tidy"), T("整理格式：公式、列表、表格改成 Markdown", "Tidy: formulas, lists and tables into Markdown"), T("只改格式，先看预览再写入；右键菜单和命令面板里也有", "Only the form; a preview first. Also in the right-click menu and the command palette"))] : [];
  const ask = B("ask", T("灯笼", "Lantern"), T("问灯笼：帮我改或帮我理解这里", "Ask the lantern: change this, or help me understand it"), T("也可以选中后在正文输入 ;; 插入内容，;;; 讨论问题", "Or select and type ;; (insert) or ;;; (ask)"), true);
  if (kind === "table") return [bold, italic, ...(canDraw({ state }, pickedText(state, from, to)) ? [B("chart", T("画图", "Chart"), T("在表格下面画一张图，表格改了它会跟着变", "A chart under the table; it follows when the table changes"), T("在本机完成，不用 AI。点图可以换成折线", "Made on this computer, no AI. Click the chart for a line"))] : []), ask];
  if (kind === "lines") {
    if (withTable(state.doc.sliceString(from, to))) return [...tidy, ask];
    const lines = convertSelection(state.doc.sliceString(from, to), true, false).map(c => c.id);
    return [
      B("ul", T("列表", "List"), T("变成要点列表", "Bullet list"), T("也可以每行前面打 - 加空格", "Or type - and a space before each line")),
      B("todo", T("待办", "To-do"), T("变成待办清单", "To-do list"), T("也可以每行前面打 - [ ] 加空格", "Or type - [ ] and a space before each line")),
      ...(lines.includes("table") ? [B("table", T("表格", "Table"), T("变成表格（第一行当表头）", "Table (first line = header)"), T("每行用逗号或 Tab 分开的几段，就能变成表格", "Lines split by commas or tabs become a table"))] : []),
      ...(canMap(state, from) ? [B("map", T("导图", "Mind map"), T("在列表下面画一张思维导图，列表改了它会跟着变", "A mind map under the list; it follows when the list changes"), T("在本机完成，不用 AI", "Made on this computer, no AI"))] : []),
      B("quote", T("引用", "Quote"), T("变成引用", "Quote"), T("也可以每行前面打 > 加空格", "Or type > and a space before each line")),
      ...tidy, ask,
    ];
  }
  const link = B("link", T("链接", "Link"), T("链到同名的笔记", "Link to the note of this name"), T("也可以直接输入 [[", "Or type [["));
  if (kind === "en") return [bold, italic, link,
    B("translate", T("翻译", "Translate"), T("让 AI 翻译（在框里看一眼再发）", "Let AI translate (look in the box, then send)"), T("也可以选中后打 ;; 写「翻译成中文」", "Or select and type ;; translate"), true),
    B("polish", T("润色", "Polish"), T("让 AI 润色（在框里看一眼再发）", "Let AI polish it (look in the box, then send)"), T("也可以选中后打 ;; 写「润色」", "Or select and type ;; polish"), true), ...tidy, ask];
  return [bold, italic, B("strike", "S", T("删除线", "Strikethrough"), T("也可以两边打 ~~", "Or type ~~ on both sides")), link,
    B("formula", T("∑ 转为公式", "∑ Formula"), T("变成公式", "Turn into a formula"), T("也可以写白话（x平方）按 Tab，或两边打 $", "Or write it in words (x squared) and press Tab, or type $ on both sides")), ...tidy, ask];
}

/** The words an AI button fills into the request box (the box is about the selected text). */
export function askWords(id: string): string {
  if (id === "translate") return T("翻译成中文", "Translate into ");
  if (id === "polish") return T("润色，意思不变", "Polish it, same meaning");
  if (id === "formula") return T("写成 LaTeX 公式", "Write it as a LaTeX formula");
  return "";
}

const WRAPS: Record<string, string> = { bold: "**", italic: "*", strike: "~~" };

/**
 * A local button's change to the note, or null (an AI button, or nothing to do: then the formula button asks AI).
 * One transaction each, so one undo. The text stays selected afterwards (inside the marks), to go on with it.
 */
export function barChange(id: string, state: EditorState, from: number, to: number): TransactionSpec | null {
  const doc = state.doc, text = doc.sliceString(from, to);
  const mark = WRAPS[id];
  if (mark) {
    const n = mark.length;
    // already marked (the marks selected too, or right around the selection): the marks go
    if (text.length > 2 * n && text.startsWith(mark) && text.endsWith(mark) && (mark !== "*" || !text.startsWith("**")))
      return { changes: { from, to, insert: text.slice(n, -n) }, selection: { anchor: from, head: to - 2 * n } };
    if (from >= n && doc.sliceString(from - n, from) === mark && doc.sliceString(to, to + n) === mark && (mark !== "*" || (doc.sliceString(from - 2, from) !== "**")))
      return { changes: [{ from: from - n, to: from }, { from: to, to: to + n }], selection: { anchor: from - n, head: to - n } };
    // spaces at the edges stay outside the marks ("**word** ", never "**word **")
    const lead = text.length - text.trimStart().length, tail = text.length - text.trimEnd().length;
    const a = from + lead, b = to - tail;
    return { changes: [{ from: a, insert: mark }, { from: b, insert: mark }], selection: { anchor: a + n, head: b + n } };
  }
  if (id === "link") {
    const t = text.trim();
    if (!t || t.includes("\n")) return null;
    return { changes: { from, to, insert: `[[${t}]]` }, selection: { anchor: from + 2, head: from + 2 + t.length } };
  }
  const line = doc.lineAt(from);
  const atStart = !doc.sliceString(line.from, from).trim(), whole = atStart && !doc.sliceString(to, doc.lineAt(to).to).trim();
  const c = convertSelection(text, atStart, whole).find(x => x.id === id);
  if (!c) return null;
  const out = c.out.replace(/§/g, "");
  return { changes: { from, to, insert: out }, selection: { anchor: from, head: from + out.length } };
}
