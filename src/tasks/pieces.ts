// The pieces of an answer: its paragraphs, formulas, tables, lists and code blocks, cut where an empty line stands
// between them; a heading stays with the first piece under it. Put together again the pieces are exactly the
// answer (every empty line belongs to the piece before it). Used to keep only whole pieces of an answer that
// broke off or got too long; picking single sentences is tasks/pick.ts. No Obsidian, no editor.

const HEADING = /^#{1,6}\s/;
const blank = (l: string) => !l.trim();

/**
 * The code block a line leaves open: it opens with 3 or more ` or ~, and only a line of the same sign, at least as
 * many and nothing after them, closes it (so a ```` block may show ``` inside it).
 */
export function fenceAfter(fence: string, line: string): string {
  const m = /^\s*(`{3,}|~{3,})(.*)$/.exec(line);
  if (!m) return fence;
  if (!fence) return m[1];
  return m[1][0] === fence[0] && m[1].length >= fence.length && !m[2].trim() ? "" : fence;
}

/** Only headings (and empty lines): it goes with what comes under it. */
const onlyHeadings = (piece: string) => piece.split("\n").every(l => blank(l) || HEADING.test(l));

/** The answer cut into pieces (one piece = the whole answer when there is nothing to cut). */
export function piecesOf(answer: string): string[] {
  if (!answer) return [];
  const lines = answer.split("\n"), out: string[] = [];
  let fence = "", math = false, start = 0;
  const push = (end: number) => {
    const text = lines.slice(start, end).join("\n") + (end < lines.length ? "\n" : "");
    start = end;
    // A heading waits for the piece under it
    if (out.length && onlyHeadings(out[out.length - 1])) out[out.length - 1] += text; else out.push(text);
  };
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    // A piece starts on a line after an empty one, never inside a code block or a formula on its own lines
    if (i > start && !fence && !math && !blank(l) && blank(lines[i - 1])) push(i);
    const was = fence;
    fence = fenceAfter(fence, l);
    if (!was && !fence && (l.split("$$").length - 1) % 2 === 1) math = !math; // "$$ x $$" on one line opens and closes
  }
  push(lines.length);
  return out;
}

/** Every code block and every formula on its own lines that opens also closes. */
function closed(text: string): boolean {
  let fence = "", math = false;
  for (const l of text.split("\n")) {
    const was = fence;
    fence = fenceAfter(fence, l);
    if (!was && !fence && (l.split("$$").length - 1) % 2 === 1) math = !math;
  }
  return !fence && !math;
}

/** A piece that ends with a code block or a formula that closes: it is whole even when the answer broke off right after. */
function endsWhole(piece: string): boolean {
  const last = piece.trimEnd().split("\n").pop() ?? "";
  return closed(piece) && (/^\s*(`{3,}|~{3,})\s*$/.test(last) || /\$\$\s*$/.test(last));
}

/**
 * What to keep of an answer that is not whole: stopped = it broke off at the length limit (its last piece is not
 * finished), max = the most characters wanted. Only whole pieces are kept, from the start. "" when not even the
 * first piece can be kept (half a formula or half a code block would break the note).
 */
export function wholePieces(answer: string, max = Infinity, stopped = false): string {
  let pieces = piecesOf(answer);
  // Broke off: the last piece is not finished, unless it is a code block or a formula that closes
  if (stopped && pieces.length > 1 && !endsWhole(pieces[pieces.length - 1])) pieces = pieces.slice(0, -1);
  else if (stopped && !closed(answer)) return "";
  let out = "";
  for (const p of pieces) {
    if (out.length + p.trimEnd().length > max) break;
    out += p;
  }
  return out.trimEnd();
}
