// Where on its page a sentence stands that was held against the document (0.5.5, user 12-27: a click on a source goes to
// that very sentence and lights it). PDF.js gives a page as pieces of text; a place is "first piece, letter in it, last
// piece, letter behind its end", which is how Obsidian writes a link to selected words of a PDF, so its own reader lights
// them, without this plugin too. Compared are only letters and digits: line ends, hyphens, accents set apart from their
// letter and raised numbers make no difference. A few words that stand there more than once = no place: a wrong sentence is never lit. Pure.
import type { TextPiece } from "./pdf-text";

const LETTER = /[\p{L}\p{N}]/u;
/** Fewer letters than this could stand anywhere. */
const LEAST = 12;
/** As many are a sentence of its own: where it stands a second time the words are the same, and the first one is lit
 *  (some papers carry the page of an older version along, cut off and unseen, behind the one you read). */
const WHOLE = 40;
interface Bare { s: string; at: { piece: number; from: number; to: number }[] }

function bare(pieces: readonly { str?: string }[]): Bare {
  const out: string[] = [], at: Bare["at"] = [];
  pieces.forEach((p, piece) => {
    let from = 0;
    for (const c of p.str ?? "") {
      // ("ﬁ" is two letters, "é" is "e" with something over it)
      for (const x of c.normalize("NFKD").toLowerCase()) if (LETTER.test(x)) { out.push(x === "ı" ? "i" : x); at.push({ piece, from, to: from + c.length }); }
      from += c.length;
    }
  });
  return { s: out.join(""), at };
}
/** (one entry of `at` for each UTF-16 unit of `s`, so that places found in `s` can be looked up) */
function units(b: Bare): Bare {
  if (b.s.length === b.at.length) return b;
  const at: Bare["at"] = []; let i = 0;
  for (const x of b.s) { for (let k = 0; k < x.length; k++) at.push(b.at[i]); i++; }
  return { s: b.s, at };
}

/** The place of `quote` on this page ("" = not there, or more than once). `next` = the page after it, for a sentence that goes on there: the part on this page. */
export function spotOf(pieces: readonly TextPiece[], quote: string, next?: readonly TextPiece[]): string {
  const page = units(bare(pieces)), want = bare([{ str: quote }]).s;
  let from = page.s.indexOf(want), to = from + want.length;
  if (want.length < LEAST) return "";
  if (next) {
    const on = bare(next).s;
    from = -1;
    for (let k = want.length - 1; k >= LEAST && from < 0; k--) if (page.s.endsWith(want.slice(0, k)) && on.startsWith(want.slice(k))) { from = page.s.length - k; to = page.s.length; }
    if (from < 0) return "";
  } else if (from < 0 || (want.length < WHOLE && page.s.indexOf(want, from + 1) >= 0)) return "";
  const a = page.at[from], b = page.at[to - 1], rest = pieces[b.piece].str?.slice(b.to) ?? "";
  // (its full stop too)
  return [a.piece, a.from, b.piece, b.to + (/^[.。!?！？)\]”"’%]+/.exec(rest)?.[0].length ?? 0)].join(",");
}

export interface Box { x: number; y: number; w: number; h: number }
/** That place as boxes, in parts of the page's width and height (`view` = PDF.js's viewport at any scale). */
export function boxesAt(pieces: readonly TextPiece[], spot: string, view: { width: number; height: number; transform: readonly number[] }): Box[] {
  const [first, from, last, to] = spot.split(",").map(Number), out: Box[] = [], m = view.transform;
  if (![first, from, last, to].every(Number.isInteger) || last >= pieces.length) return [];
  for (let i = first; i <= last; i++) {
    const p = pieces[i], str = p.str ?? "", t = p.transform ?? [];
    if (!str.trim() || !p.width || t.length < 6) continue;
    const a = i === first ? from / str.length : 0, b = i === last ? Math.min(1, to / str.length) : 1, h = Math.hypot(t[2], t[3]), long = Math.hypot(t[0], t[1]) || 1, ux = t[0] / long, uy = t[1] / long;
    // The two far corners of the words, along the way they are written, a little below their line to their top
    const corner = (along: number, up: number) => { const x = t[4] + ux * p.width! * along - uy * h * up, y = t[5] + uy * p.width! * along + ux * h * up; return [(m[0] * x + m[2] * y + m[4]) / view.width, (m[1] * x + m[3] * y + m[5]) / view.height]; };
    const [x1, y1] = corner(a, -0.22), [x2, y2] = corner(b, 0.88);
    out.push({ x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1) });
  }
  return out;
}
