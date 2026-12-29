// The places in whole papers that have to do with a question (0.5.5; user 12-29: 「加出处」 and questions over several
// papers look in the full text, not only on the cards). Found on this computer, by words: the pages are taken in pieces
// of a paragraph, a piece counts for how many of the things asked about it speaks of, and what few pieces speak of
// counts more. This only says where to look, whether it supports anything is for AI to judge. Pure, nothing is sent here.
import { SOURCE_LINKS, foundLink } from "./link";

/** The text of a document as answers get it: each page after the link to it (papers/cite.ts docText). */
export interface Paper { path: string; name: string; text: string }
/** What was found in one of them (places = 0: nothing of it goes along). */
export interface PaperPlaces extends Paper { places: number }

/** A piece is about so long; what goes of all papers together, and of each at least so many pieces. */
const PIECE = 700, EACH = 2;
/** A piece goes along when it speaks of at least this much of what the best one does (of its own paper, of all). */
const NEAR = 0.3, NEAR_ALL = 0.2;
/** Beside each piece so many sentences more go along, at most so many characters on each side: a condition often stands right before or after. */
const BESIDE = 2, BESIDE_MOST = 400;

interface Piece { page: number; from: number; to: number; spaced: string; tight: string }

/** Written one way: small letters, a word broken at the end of a line put together, one space for a hyphen. */
const spacedOf = (s: string) => " " + s.toLowerCase().replace(/([a-z])[-\u00ad]\s*\n\s*(?=[a-z])/g, "$1").replace(/[^\p{L}\p{N}%°/.]+/gu, " ").trim() + " ";
const tightOf = (s: string) => s.replace(/[ .]/g, "");
/** "temperatures" also finds "temperature": the ending of a longer English word does not count. */
const stem = (w: string) => { const s = w.replace(/(?:ies|es|s|ing|ed|y|e)$/, ""); return w.length >= 6 && s.length >= 4 ? s : w; };

const times = (hay: string, w: string) => (w ? hay.split(w).length - 1 : 0);
/** How often does this piece have this word or these words? */
function matcher(term: string): (p: Piece) => number {
  const t = spacedOf(term).trim(), words = t.split(" ");
  if (!t) return () => 0;
  if (/[\u3400-\u9fff]/.test(t)) { const c = tightOf(t); return p => times(p.tight, c); }
  if (words.length === 1) { const w = stem(t), whole = w.length < 4 || /\d/.test(t); return p => times(p.spaced, ` ${w}${whole ? " " : ""}`); }
  // ("air gap", "air-gap" and "airgap" are one)
  const all = [...words.slice(0, -1), stem(words[words.length - 1])], a = ` ${all.join(" ")}`, b = ` ${all.join("")}`;
  return p => times(p.spaced, a) + (b.length > 5 ? times(p.spaced, b) : 0);
}

/** The pages in it: the link before each, and its words. */
function pagesOf(text: string): { link: string; body: string }[] {
  const at = [...text.matchAll(SOURCE_LINKS())].filter(m => (m.index === 0 || text[m.index - 1] === "\n") && text[m.index + m[0].length] === "\n" && foundLink(m).page > 0);
  return at.map((m, i) => ({ link: m[0], body: text.slice(m.index + m[0].length + 1, at[i + 1]?.index ?? text.length).trim() }));
}

/** A page in pieces that end where a line or a sentence does. */
function piecesOf(body: string, page: number): Piece[] {
  const out: Piece[] = [];
  for (let from = 0; from < body.length;) {
    let to = Math.min(body.length, from + PIECE);
    if (to < body.length) {
      const ends = [...body.slice(from + PIECE / 2, to + 200).matchAll(/[.!?](?=\s)|[。！？；]|\n\s*\n/g)].map(m => from + PIECE / 2 + m.index + m[0].length), near = ends.filter(x => x <= to).pop() ?? ends[0];
      to = near ?? Math.max(body.lastIndexOf("\n", to), from + PIECE / 2);
    }
    const spaced = spacedOf(body.slice(from, to));
    out.push({ page, from, to, spaced, tight: tightOf(spaced) });
    from = to;
  }
  return out;
}

const ENDS = /[.!?](?=\s+[\p{Lu}\d(“"])|[。！？]|\n\s*\n/gu;
const endsOf = (body: string) => [...body.matchAll(ENDS)].map(m => m.index + m[0].length);
const closed = (body: string) => /[.!?。！？:：]["”)）\]]*\s*$/.test(body);
/** A stretch of a page that goes along. */
interface Span { page: number; from: number; to: number }
/** A piece with the sentences beside it; where a sentence runs over the edge of the page, with the rest of it there. */
function widened(p: Piece, pages: readonly { body: string }[], ends: readonly number[][]): Span[] {
  const body = pages[p.page].body, back = [0, ...ends[p.page]].filter(x => x < p.from - 2 && p.from - x <= BESIDE_MOST).slice(-BESIDE)[0] ?? p.from, on = [...ends[p.page], body.length].filter(x => x > p.to + 2 && x - p.to <= BESIDE_MOST).slice(0, BESIDE).pop() ?? p.to;
  const out: Span[] = [{ page: p.page, from: back, to: on }], last = pages[p.page - 1]?.body, next = pages[p.page + 1]?.body;
  if (back === 0 && last && !closed(last)) { const at = ends[p.page - 1].filter(x => x < last.length).pop() ?? 0; if (last.length - at <= BESIDE_MOST) out.unshift({ page: p.page - 1, from: at, to: last.length }); }
  if (on >= body.length && next && !closed(body)) { const at = ends[p.page + 1][0] ?? next.length; if (at <= BESIDE_MOST) out.push({ page: p.page + 1, from: 0, to: at }); }
  return out;
}
/** …put together with those there are already, in order, none twice. */
function joined(spans: readonly Span[]): Span[] {
  const out: Span[] = [];
  for (const x of [...spans].sort((a, b) => a.page - b.page || a.from - b.from)) { const l = out[out.length - 1]; if (l?.page === x.page && x.from <= l.to) l.to = Math.max(l.to, x.to); else out.push({ ...x }); }
  return out;
}
const long = (spans: readonly Span[]) => spans.reduce((n, x) => n + x.to - x.from, 0);

/**
 * The places that have to do with `things` (each one with the words it may be written with), as text that keeps the
 * link before each page; "[…]" stands where something was left out. In all at most about `room` characters.
 */
export function findPlaces(papers: readonly Paper[], things: readonly (readonly string[])[], room: number): PaperPlaces[] {
  const read = papers.map(p => { const pages = pagesOf(p.text); return { p, pages, pieces: pages.flatMap((x, i) => piecesOf(x.body, i)), ends: pages.map(x => endsOf(x.body)), spans: [] as Span[] }; });
  const all = read.flatMap((r, of) => r.pieces.map(piece => ({ of, piece, score: 0 }))), asks = things.map(l => l.map(matcher));
  const hits = all.map(x => asks.map(l => l.reduce((n, has) => n + has(x.piece), 0)));
  const weight = asks.map((_, k) => Math.log(1 + all.length / (1 + hits.filter(h => h[k]).length)));
  all.forEach((x, i) => { x.score = hits[i].reduce((sum, n, k) => sum + (n ? weight[k] * (1 + 0.2 * Math.min(4, n - 1)) : 0), 0); });
  const best = Math.max(0, ...all.map(x => x.score)), byScore = all.filter(x => x.score > 0 && x.score >= NEAR_ALL * best).sort((a, b) => b.score - a.score);
  const own = read.map((_, of) => byScore.find(x => x.of === of)?.score ?? 0), took = new Set<(typeof all)[number]>();
  let left = room;
  const take = (l: typeof all) => { for (const x of l) {
    if (took.has(x)) continue;
    const r = read[x.of], spans = joined([...r.spans, ...widened(x.piece, r.pages, r.ends)]), n = long(spans) - long(r.spans);
    if (n > left) continue;
    took.add(x); r.spans = spans; left -= n;
  } };
  // The best of each paper first, so that none is crowded out by a long one; then the best of all
  for (let k = 0; k < EACH; k++) take(read.flatMap((_, of) => byScore.filter(x => x.of === of && x.score >= NEAR * own[of]).slice(k, k + 1)));
  take(byScore.filter(x => x.score >= NEAR * own[x.of]));
  return read.map(r => {
    const mine = r.pages.flatMap((page, i) => {
      const spans = r.spans.filter(x => x.page === i);
      if (!spans.length) return [];
      const text = spans.map(s => page.body.slice(s.from, s.to).trim()).join("\n[…]\n");
      return [{ n: spans.length, text: `${page.link}\n${spans[0].from > 0 ? "[…]\n" : ""}${text}${spans[spans.length - 1].to < page.body.length ? "\n[…]" : ""}` }];
    });
    return { path: r.p.path, name: r.p.name, text: mine.map(m => m.text).join("\n\n"), places: mine.reduce((a, m) => a + m.n, 0) };
  });
}
