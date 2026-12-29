// Text that is a block of its own (a table, a list, a formula on its own lines, a code block or diagram, a heading, a
// quote) put in where there is text on the line: Markdown reads it as that block only from the start of a line, a
// table only after an empty one. What is missing around it is worked out here; the text itself is never changed.

const TABLE = /^\s*\|/;
const STARTS = /^\s{0,3}(?:\||`{3,}|~{3,}|\$\$|>|#{1,6}\s|(?:[-*+]|\d{1,9}[.)])\s+\S)/;
/** The last line of such a block (a closing ``` or $$ stands alone). */
const ENDS = /^\s*(?:\||`{3,}\s*$|~{3,}\s*$|.*\$\$\s*$|>|#{1,6}\s|(?:[-*+]|\d{1,9}[.)])\s+\S)/;
/** Words after a drawing or code (0.5.5: the line that names its numbers from nowhere): not the start of your sentence. */
const UNDER = /^\s{0,3}(?:`{3,}|~{3,})[^\n]*\n(?:[^]*\n)?\s{0,3}(?:`{3,}|~{3,})\s*\n/m;
/** Only the sign of a list item, a to-do or a quote so far, or a row of a table: what goes in belongs to it. */
const HELD = /^\s*(?:(?:>\s*)*(?:(?:[-*+]|\d{1,9}[.)])\s+(?:\[.\]\s*)?)?$|\|)/;

/** The lines around the place: before / after = on its own line, prev / next = the lines above and below (null = none). */
export interface Around { before: string; after: string; prev: string | null; next: string | null }

/** The line breaks `text` needs before and after it there ("" = none). */
export function blockGap(text: string, at: Around): { lead: string; tail: string } {
  const lines = text.trim().split("\n"), first = lines[0], last = lines[lines.length - 1];
  const inText = !!at.before.trim();
  if (!first || (inText && HELD.test(at.before))) return { lead: "", tail: "" };
  const lead = inText ? (STARTS.test(first) ? "\n\n" : "") : TABLE.test(first) && at.prev?.trim() ? "\n" : "";
  const tail = at.after.trim() ? (ENDS.test(last) || UNDER.test(text) ? "\n\n" : "") : TABLE.test(last) && at.next?.trim() ? "\n" : "";
  return { lead, tail };
}
