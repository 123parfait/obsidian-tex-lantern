// Where a piece of the note sits (in a formula, a list, a table, a quote): said to AI so its answer keeps that shape.
// Part of the context layer: what goes along with a request. No Obsidian, no editor here.

export type Where = "text" | "math" | "list" | "table" | "quote";

/** Where a piece of text sits, from the line it starts on and the formula state there. */
export function whereOf(lineText: string, inMath: boolean): Where {
  if (inMath) return "math";
  if (/^\s*\|.*\|\s*$/.test(lineText)) return "table";
  if (/^\s*([-*+]\s|\d+[.)]\s)/.test(lineText)) return "list";
  if (/^\s*>/.test(lineText)) return "quote";
  return "text";
}
