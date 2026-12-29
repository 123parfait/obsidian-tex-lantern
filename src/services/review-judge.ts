// What AI said in a second look, turned into what is kept (core/review.ts): its verdicts, and for each one the passage
// that decides as it really stands in the material. AI's own copy of a passage is only used to find it.
import { Text } from "@codemirror/state";
import { headingsAt } from "../context/identity";
import { quoteInNote, readyNote, sentenceAt } from "../context/plain-note";
import type { Given, Said } from "../context/review-ask";
import { anchorOf } from "../core/anchor";
import { oneLine } from "../core/one-line";
import { findQuote, fold } from "../core/quote-check";
import { piecesOf } from "../core/pieces";
import { type ReviewItem, type ReviewRead, type Span, fixHolds, placeWords, widen } from "../core/review";
import { QUOTE_MAX, type Source } from "../core/source";
import { T } from "../i18n";
import { pageList, pageWord } from "../papers/card";
import type { Stated } from "../tasks/review-items";
import { absentIn } from "./review-numbers";

/** One text that is looked through. */
export interface Material {
  path: string;
  name: string;
  kind: "doc" | "note";
  /** A note as it is written; of a document its pages one after the other, an empty line between them. */
  text: string;
  /** Of a document: where each page begins in `text`. */
  pages?: readonly { at: number; n: number }[];
  /** …how many it has, and whether all of them went (but its list of references). */
  count?: number;
  whole?: boolean;
  /** A note too long to go whole: only its beginning went. */
  cut?: boolean;
  stamp?: string;
}

const lang = () => T("zh", "en") as "zh" | "en";

/** A numbered piece of the material: which text, and where in it. */
export interface Piece extends Span { doc: number }

/** As it is sent: of a document each page under its number. With `pieces` it goes in numbered pieces, and they are put in there (0 = the first). */
export function givenOf(m: Material, pieces?: Piece[], doc = 0): Given {
  const part = (from: number, to: number, page?: number) => (!pieces ? m.text.slice(from, to) : piecesOf(m.text, from, to).map(s => `<${pieces.push({ ...s, doc, ...(page ? { page } : {}) })}> ${m.text.slice(s.from, s.to)}`).join("\n"));
  if (m.kind === "note") return { name: m.name, what: m.cut ? "a note, only its beginning" : "a note", text: part(0, m.text.length) };
  const pages = m.pages ?? [], text = pages.map((p, i) => `[page ${p.n}]\n${part(p.at, pages[i + 1]?.at ?? m.text.length, p.n).trim()}`).join("\n\n");
  return { name: m.name, what: `a PDF, ${m.whole ? `all ${m.count ?? pages.length} pages, without its list of references` : `parts of pages ${pageList(pages.map(p => p.n))} of ${m.count ?? "?"}`}`, text };
}

export const readOf = (m: Material): ReviewRead => ({ path: m.path, name: m.name, ...(m.kind === "doc" ? { pages: pageList((m.pages ?? []).map(p => p.n)), ...(m.count ? { count: m.count } : {}) } : {}), ...(m.stamp ? { stamp: m.stamp } : {}) });

/** Looks words up in one text (made ready once). */
function finder(m: Material): (words: string) => Span[] {
  if (m.kind === "note") { const n = readyNote(m.text); return words => quoteInNote(n, words).at; }
  const folded = fold(m.text), pages = m.pages ?? [];
  const pageAt = (pos: number) => { let n = 0; for (const p of pages) { if (p.at > pos) break; n = p.n; } return n; };
  return words => findQuote({ text: m.text }, words, folded).map(f => { const page = pageAt(f.from), end = pageAt(f.to - 1); return { from: f.from, to: f.to, ...(page ? { page } : {}), ...(end > page ? { pageEnd: end } : {}) }; });
}

/** A sentence of a paper may be long, and is shown whole up to here (user 12-29: "…rather than a result of inherent"). */
const WHOLE = 700;

/** The passage as it is kept: the whole sentence around the words, where it stands, and how to find it again. */
function sourceOf(m: Material, at: Span, id: number): Source {
  const base = { id, kind: "note", path: m.path, name: m.name, check: "same" };
  if (m.kind === "note") {
    const s = sentenceAt(m.text, at.from, at.to), span = s.to - s.from <= QUOTE_MAX ? s : at, doc = Text.of(m.text.split("\n")), heads = headingsAt(doc, span.from), heading = heads[heads.length - 1];
    return { ...base, ...(heading ? { heading } : {}), quote: m.text.slice(span.from, span.to), anchor: anchorOf(m.text, span.from, span.to, heads) };
  }
  // (never over the end of its page: there the document's text has the link to the next one)
  const pages = m.pages ?? [], k = pages.findIndex((p, i) => p.at <= at.from && (pages[i + 1]?.at ?? Infinity) > at.from), end = pages[k + 1]?.at ?? m.text.length, to = Math.min(at.to, end);
  const w = widen(m.text.slice(pages[k]?.at ?? 0, end), at.from - (pages[k]?.at ?? 0), to - (pages[k]?.at ?? 0), WHOLE), by = pages[k]?.at ?? 0, page = at.page ?? 0;
  return { ...base, ...(page ? { heading: pageWord(lang(), page), page } : {}), quote: oneLine(m.text.slice(w.from + by, w.to + by), m.text) };
}

/** An item of a list stays one: the suggestion keeps the sign it began with. */
const asItem = (was: string, fix: string) => { const sign = /^(?:[-*+]|\d{1,9}[.)])\s+(?:\[[ xX]\]\s+)?/.exec(was)?.[0] ?? ""; return sign && !/^(?:[-*+]|\d{1,9}[.)])\s/.test(fix) ? sign + fix : fix; };

export interface JudgeWith { /** The short form: the numbered pieces that went. */ pieces?: readonly Piece[]; /** What you said yourself (the question too). */ own?: readonly string[] }

/**
 * Each statement with what the second look says of it. "supported" counts only with its passage found; one AI gave no
 * words for, or words that are not there, is "open": nothing can be shown for it. A suggestion that brings a number of
 * its own is not offered. An inference is one only while the fact AI says it rests on is found and none of its numbers
 * is missing in the material. Statements AI said nothing of, or that state no fact, are left out.
 */
export function judged(said: ReadonlyMap<number, Said>, stated: readonly Stated[], docs: readonly Material[], w: JudgeWith = {}): ReviewItem[] {
  const find = docs.map(m => { let f: ReturnType<typeof finder> | undefined; return (words: string) => (f ??= finder(m))(words); }), out: ReviewItem[] = [];
  // (words are looked up in the short form too, should AI give some instead of a number)
  const placed = (s: Said, k: number, words: string, page: number, at: number): Source | undefined => {
    if (w.pieces && at) { const p = w.pieces[at - 1]; return p && sourceOf(docs[p.doc], p, k); }
    if (!/[\p{L}\p{N}]/u.test(words)) return undefined;
    const first = s.doc >= 1 && s.doc <= docs.length ? s.doc - 1 : 0;
    for (const i of [first, ...docs.map((_, i) => i).filter(i => i !== first)]) { const span = docs[i] && placeWords(find[i], words, page || undefined); if (span) return sourceOf(docs[i], span, k); }
    return undefined;
  };
  const all = stated.flatMap(st => { const s = said.get(st.k); return s && s.verdict !== "nothing" ? [{ st, s, src: placed(s, st.k, s.words, s.page, s.at) }] : []; });
  const guessed = all.filter(x => x.s.verdict === "inference"), absent = absentIn(guessed.map(x => x.st), [...docs.map(d => d.text), ...(w.own ?? [])], new Map(guessed.map(x => [x.st.k, x.src?.quote ?? ""])));
  for (const { st, s, src } of all) {
    // (two places are shown as that only with both of them found, and not the same sentence twice)
    const second = s.verdict === "two places" && src ? placed(s, st.k, s.words2, s.page2, s.at2) : undefined, other = second && (second.quote !== src!.quote || second.page !== src!.page) ? second : undefined;
    const lost = absent.get(st.k), named = !!s.words || (!!w.pieces && s.at > 0);
    const is = s.verdict === "contradicted" ? "no" : s.verdict === "supported" && src ? "yes" : s.verdict === "elsewhere" && src ? "there" : s.verdict === "inference" && !lost && (src || !named) ? "guess" : other ? "two" : "open";
    const fix = is === "no" && src && !st.text.includes("\n") && fixHolds(s.fix, st.text, src.quote) ? asItem(st.text, s.fix.trim()) : "";
    out.push({ from: st.from, to: st.to, is, ...(other ? { other } : {}), ...(src ? { src } : named ? { unplaced: true as const } : {}), ...(lost ? { absent: lost } : {}), ...(s.why ? { why: s.why } : {}), ...(fix ? { fix } : {}) });
  }
  return out;
}
