// Tables and figures in the plain text of a document (0.5.5; exam 12-28: a table reached AI without its head, and its
// two columns were read the wrong way round). A table is told by the shape of its lines, never by its words: cells
// stand on short lines or on lines full of numbers, running text on long lines of words. A caption begins its line.
// So a part that is cut out of a document neither begins nor ends among the lines of a table, and a table or figure
// printed among the references is not cut away with them. Pure.

/** "Table 2." / "Fig. 3" / "图 4" at the beginning of a line: a caption (in a sentence it stands after other words). */
export const CAPTION = /^(fig(?:ure)?s?\.?|table|tab\.|scheme|图|表)[ \t]*(S?\d{1,3}|[IVX]{1,4})(?![\d.]?\d)[ \t]*([.:：|│—–-]?)[ \t]*(.*)$/i;

/** A line of running text: long, and mostly words. */
export const running = (t: string) => !CAPTION.test(t) && ((t.length >= 40 && (t.match(/[\p{L}\s]/gu) ?? []).length >= 0.75 * t.length) || /[\u3400-\u9fff]{12}/.test(t));

/** No further than this is a table followed to its edge, in characters: past it, it is cut as before. */
const FAR = 3000;
/** A caption may run over so many lines. */
const CAPTION_LINES = 3;

interface Line { from: number; to: number; text: string }
const lineAt = (all: string, at: number): Line => { const from = all.lastIndexOf("\n", at - 1) + 1, end = all.indexOf("\n", at), to = end < 0 ? all.length : end; return { from, to, text: all.slice(from, to).trim() }; };
const before = (all: string, l: Line): Line | null => (l.from > 0 ? lineAt(all, l.from - 1) : null);
const after = (all: string, l: Line): Line | null => (l.to < all.length ? lineAt(all, l.to + 1) : null);

type Is = (all: string, l: Line) => boolean;
/** A line of a paragraph: running text with running text beside it. (One line of words alone among cells is the head of a table.) */
const inParagraph: Is = (all, l) => running(l.text) && [before(all, l), after(all, l)].some(x => !!x && running(x.text));
/** The lines of cells on this side of a line, as far as they go: the last (first) of them. A caption ends them, and so does text. */
function cells(all: string, of: Line, back: boolean, least: number, most: number, text: Is): Line {
  let edge = of;
  for (let l = (back ? before : after)(all, edge); l && !text(all, l) && !CAPTION.test(l.text) && Math.abs(l.from - of.from) < FAR && l.from >= least && l.to <= most; l = (back ? before : after)(all, l)) edge = l;
  return edge;
}
/** A caption from its first line on: to the end of its sentence, a few lines at most. */
function captionEnd(all: string, first: Line, most: number): Line {
  let last = first;
  for (let n = 1; n < CAPTION_LINES && !/[.。]$/.test(last.text); n++) { const l = after(all, last); if (!l || l.to > most || CAPTION.test(l.text)) break; last = l; }
  return last;
}
/** The caption right above these cells: where it begins and where it ends (null = none; its last lines may have been taken for cells). */
function captionAbove(all: string, first: Line, least: number, most: number): { from: number; to: number } | null {
  for (let c = before(all, first), n = 0; c && n < CAPTION_LINES && c.from >= least; c = before(all, c), n++) {
    if (!CAPTION.test(c.text)) continue;
    const end = captionEnd(all, c, most);
    return end.to + 1 >= first.from ? { from: c.from, to: end.to } : null;
  }
  return null;
}

/**
 * Is this line one of a table, with more of it on the side that is asked for? A heading and the short last line of a
 * paragraph are no running text either, but they stand at a paragraph; a cell stands between cells. The last row of a
 * table looks like a heading that follows one (cells before it, text after it): there the table comes along, since a
 * table too many does no harm and a row without its head does.
 */
function amongCells(all: string, here: Line, back: boolean): boolean {
  const cell = (l: Line | null): l is Line => !!l && !!l.text && !CAPTION.test(l.text) && !inParagraph(all, l), a = before(all, here);
  return cell(a) && (cell(after(all, here)) || (back && cell(before(all, a))));
}

/**
 * Where a part may begin (`back`) or end, at or near `at`: not among the lines of a table. Begun among them, it begins
 * with the first of them, and with the caption above if that is theirs (a table that has its caption below is not
 * given the one of the table before it); ended among them, it ends with the last of them, and with the caption below.
 * In running text, and under a heading, the place stays where it is.
 */
export function clearOfTable(all: string, at: number, back: boolean, least = 0, most = all.length): number {
  const here = lineAt(all, back ? at : Math.max(0, at - 1));
  if (!here.text || CAPTION.test(here.text) || inParagraph(all, here) || !amongCells(all, here, back)) return at;
  const first = cells(all, here, true, least, most, inParagraph), last = cells(all, here, false, least, most, inParagraph), below = after(all, last);
  const under = below && CAPTION.test(below.text) && below.to <= most ? captionEnd(all, below, most) : null;
  if (!back) return Math.max(at, (under ?? last).to);
  const above = captionAbove(all, first, least, most);
  return Math.min(at, !above ? first.from : under ? Math.max(first.from, above.to + 1) : above.from);
}

/**
 * The tables and figures printed in this stretch of a document (its list of references), each with its caption and
 * the lines of cells above and below it. A line or two of a reference may come along at an edge; no cell is left out.
 */
/** Among references a line of words is a title: text, also where numbers stand on the lines around it. */
const alone: Is = (_all, l) => running(l.text);
export function floatsIn(all: string, from: number, to: number): { from: number; to: number }[] {
  const out: { from: number; to: number }[] = [];
  for (let l: Line | null = lineAt(all, from); l && l.from < to; l = after(all, l)) {
    if (!CAPTION.test(l.text) || !CAPTION.exec(l.text)![4]) continue;
    const end = cells(all, captionEnd(all, l, to), false, from, to, alone);
    out.push({ from: cells(all, l, true, from, to, alone).from, to: end.to });
    l = end;
  }
  return out;
}
