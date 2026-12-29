// Where a piece of the note sits (in a formula, a list, a table, a quote): said to AI so its answer keeps that shape.
// Part of the context layer: what goes along with a request. No Obsidian, no editor here.

import { type CellBox, findTable } from "../core/table";

export type Where = "text" | "math" | "list" | "table" | "quote";

/** Where a piece of text sits, from the line it starts on and the formula state there. */
export function whereOf(lineText: string, inMath: boolean): Where {
  if (inMath) return "math";
  if (/^\s*\|.*\|\s*$/.test(lineText)) return "table";
  if (/^\s*([-*+]\s|\d+[.)]\s)/.test(lineText)) return "list";
  if (/^\s*>/.test(lineText)) return "quote";
  return "text";
}

/** What was picked of a table or flowchart, said to AI ("" = all of it). */
export const partWords = (text: string, p: { cells?: CellBox; nodes?: readonly string[] }) =>
  p.cells ? cellWords(text, p.cells) : p.nodes?.length ? `the box${p.nodes.length > 1 ? "es" : ""} with the id${p.nodes.length > 1 ? "s" : ""} ${p.nodes.join(", ")}` : "";

/** The picked cells said to AI: "the cell in row 2, column "10 分钟后"" (row 0 = the header). */
export function cellWords(table: string, b: CellBox): string {
  const head = findTable(table)?.grid[0] ?? [], n = b.r0 === b.r1 && b.c0 === b.c1 ? "the cell" : "the cells";
  const rows = b.r1 === 0 ? "the header" : b.r0 === b.r1 ? `row ${b.r0} below the header` : b.r0 === 0 ? `the header and rows 1 to ${b.r1} below it` : `rows ${b.r0} to ${b.r1} below the header`;
  return `${n} in ${rows}, column${b.c0 === b.c1 ? "" : "s"} ${head.slice(b.c0, b.c1 + 1).map(h => `"${h}"`).join(", ")}`;
}
