// Which cells of a table you picked (0.5.5 灯笺): "选哪里，AI 就只改哪里". AI is always sent the whole table (a new
// column needs the rows it belongs to); what you picked is kept next to it and decides what may change (core/table.ts).
// Two ways to pick: text selected in the table's source, and cells marked in Obsidian's own drawn table.
import type { EditorState } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { type CellBox, type Table, findTable } from "../core/table";

/** Selected text a request is about; `cells` = only these cells of the table it is. */
export interface SelRange { from: number; to: number; cells?: CellBox; /** …or these boxes of the flowchart it is. */ nodes?: string[] }

const isRow = (s: string) => /^\s*\|/.test(s);

/** The table around a place of the note, with offsets into the note. */
export function tableAt(state: EditorState, pos: number): Table | null {
  const doc = state.doc;
  let a = doc.lineAt(pos).number, b = a;
  if (!isRow(doc.line(a).text)) return null;
  while (a > 1 && isRow(doc.line(a - 1).text)) a--;
  while (b < doc.lines && isRow(doc.line(b + 1).text)) b++;
  const from = doc.line(a).from, t = findTable(doc.sliceString(from, doc.line(b).to));
  return t && { ...t, from: from + t.from, to: from + t.to };
}

/** The column of `at` in a table line (how many cell borders stand before it). */
function columnAt(line: string, at: number, n: number): number {
  let c = /^\s*\|/.test(line) ? -1 : 0;
  for (let i = 0; i < Math.min(at, line.length); i++) { if (line[i] === "\\") i++; else if (line[i] === "|") c++; }
  return Math.min(Math.max(0, c), n - 1);
}

/** The whole table, or only the cells `box` of it (all of them = the whole table). */
function pick(t: Table, box: CellBox): SelRange {
  const all = box.r0 <= 0 && box.c0 <= 0 && box.r1 >= t.grid.length - 1 && box.c1 >= t.grid[0].length - 1;
  return { from: t.from, to: t.to, ...(all ? {} : { cells: box }) };
}

/** Text selected inside one table → that table and the cells the selection touches; null = not inside one table. */
export function pickedText(state: EditorState, from: number, to: number): SelRange | null {
  const t = tableAt(state, from);
  if (!t || to > t.to || from < t.from) return null;
  const doc = state.doc, first = doc.lineAt(t.from).number, a = doc.lineAt(from), b = doc.lineAt(to), n = t.grid[0].length;
  const row = (line: number) => (line - first <= 1 ? 0 : line - first - 1); // the "---" line goes with the header
  const oneLine = a.number === b.number;
  // several lines: whole rows, as a text selection runs over them
  return pick(t, { r0: row(a.number), r1: row(b.number), c0: oneLine ? columnAt(a.text, from - a.from, n) : 0, c1: oneLine ? columnAt(b.text, Math.max(from - a.from, to - b.from - 1), n) : n - 1 });
}

/** Cells marked in Obsidian's drawn table (dragged over, or a row / column by its handle); null = none are. */
export function pickedCells(view: EditorView): SelRange | null {
  for (const table of Array.from(view.dom.querySelectorAll<HTMLTableElement>(".cm-table-widget table"))) {
    const rows = Array.from(table.rows), at: [number, number][] = [];
    rows.forEach((tr, r) => Array.from(tr.cells).forEach((td, c) => { if (td.classList.contains("is-selected")) at.push([r, c]); }));
    if (!at.length) continue;
    const t = tableAt(view.state, view.posAtDOM(table.closest(".cm-table-widget") as HTMLElement));
    if (!t || t.grid.length !== rows.length) return null;
    const r = at.map(x => x[0]), c = at.map(x => x[1]);
    return pick(t, { r0: Math.min(...r), r1: Math.max(...r), c0: Math.min(...c), c1: Math.max(...c) });
  }
  return null;
}
