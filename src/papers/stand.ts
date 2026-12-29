// 「给这句话加上出处」 (0.5.5; user 12-29: 加出处先说支持、只支持一半、相反，不改你的句子): what AI found and judged becomes
// your text with sources in it. Your text is taken from the note, never from AI's reply: the only thing that is added are
// links made here, for sentences that were found word for word in what was sent. Pure.
import type { StandSaid } from "../context/source-ask";
import { quoteInNote, quoteToRead, readyNote, sentenceAt } from "../context/plain-note";
import type { Sent } from "../context/sent";
import { oneLine } from "../core/one-line";
import type { Stand, StandQuote } from "../core/stand";
import { cardLinks } from "./cite";
import { lostNumbers, withNeighbours } from "./stand-numbers";
import { type Found, SOURCE_LINKS, foundLink, isDoc, sourceLink, targetOf } from "./link";

/** One sentence found where it stands. `n` = the text it is in, from 1. */
interface Place { n: number; quote: string; /** …with the sentences beside it. */ around: string; /** The document and its page. */ doc?: Found; /** What goes into the note for it. */ put: string; against: boolean }
export interface Stood { stands: Stand[]; /** Your text with the sources ("" = none goes in). */ text: string; /** The sentences they rest on. */ used: { n: number; quote: string }[] }
export interface StandHow {
  /** The link text of the card of a document ("" = it has none). */ card: (link: string) => string;
  /** The link text of a note. */ note: (path: string) => string;
  /** The place of these words on that page, for a link that lights them up ("" = not sure). */ spot?: (link: string, page: number, words: string) => Promise<string>;
}

/** The link that says whose the words at `at` are: the page above them, or the one before a sentence on a card. */
function above(text: string, at: number, card: boolean): Found | undefined {
  const line = text.slice(text.lastIndexOf("\n", at - 1) + 1, at);
  // (the other lines of a card are AI's words, no sentence of the document)
  if (card && !/(?:\]\]|\)) ?“[^”]*$/.test(line)) return undefined;
  return [...(card ? line : text.slice(0, at)).matchAll(SOURCE_LINKS())].map(foundLink).filter(f => f.page).pop();
}
const WEB = /^(?:https?:\/\/\S+|\[\^[^\]\n]+\]|\[\[[^\]\n]+\]\]|\[[^\]\n]*\]\([^)\s]+\))$/;

/** Where these words stand in what was sent: in a document first, on a card, then in another note. The note being written is none, but for a reference it gives itself. */
function find(sent: readonly Sent[], ready: (i: number) => ReturnType<typeof readyNote>, f: StandSaid["found"][number], how: StandHow): Place | null {
  const said = WEB.test(f.link) ? f.link : "", hits = sent.flatMap((s, i) => {
    const { at, enough } = quoteInNote(ready(i), f.quote);
    if (!at.length || !enough) return [];
    const whole = sentenceAt(s.text, at[0].from, at[0].to), quote = s.text.slice(whole.from, whole.to), doc = isDoc(s.path), card = !doc && /(?:\]\]|\)) ?“/.test(s.text) && s.text.search(SOURCE_LINKS()) >= 0;
    const page = doc || card ? above(s.text, at[0].from, card) : undefined, own = said && s.text.includes(said) ? said : "";
    if ((doc || card) && !page) return [];
    const put = page ? "" : own || (s.here || s.kind === "file" || !s.path ? "" : `[[${how.note(s.path)}]]`);
    return page || put ? [{ rank: doc ? 0 : card ? 1 : 2, place: { n: i + 1, quote: page && !doc ? s.text.slice(at[0].from, at[0].to) : quote, ...(page ? { doc: page } : {}), put, against: f.against, around: page && !doc ? s.text.slice(at[0].from, at[0].to) : withNeighbours(s.text, whole.from, whole.to) } }] : [];
  });
  return hits.sort((a, b) => a.rank - b.rank)[0]?.place ?? null;
}

/** The letters and digits of a text in one row, and where each of them ends in it. */
function lettersOf(s: string): { flat: string; ends: number[] } {
  let flat = "";
  const ends: number[] = [];
  for (const m of s.matchAll(/[\p{L}\p{N}]/gu)) { const low = m[0].toLowerCase(), c = low.length === m[0].length ? low : m[0]; flat += c; for (let i = 0; i < c.length; i++) ends.push(m.index + m[0].length); }
  return { flat, ends };
}
/** Where in your text this statement stands (only one: all of it; not found among several = null, no source is put at a guess). */
function spanOf(text: string, said: string, only: boolean): { from: number; to: number } | null {
  const all = lettersOf(text), want = lettersOf(said).flat, at = want ? all.flat.indexOf(want) : -1;
  return at >= 0 ? { from: at ? all.ends[at - 1] : 0, to: all.ends[at + want.length - 1] } : only ? { from: 0, to: all.ends[all.ends.length - 1] ?? text.length } : null;
}
/** What still belongs to it after its last letter: 「12 ℃」, the end of a link. */
const REST = /^[^\p{L}\p{N}，。；！？,;!?\n]*/u;
/** What closes a statement and stands before its full stop: brackets, quotation marks, the end of a formula. */
const CLOSES = /^(?:\$\$?|[ \u00a0]?[%％°℃‰]C?|[)）\]】》」』”"'*_`~=}]|\s*[（(][^（()）\n]*(?:\]\]|\]\([^)\s]*\))[^（()）\n]*[)）])*/;

/**
 * The sources in brackets right after the statement, before its full stop. Every character of yours stays where it is.
 * half = AI judged that they support only a part of it: that is written there too (coordinator 12-29), or later nobody
 * who reads the note could tell it from a source that holds.
 */
function putIn(text: string, at: number, links: readonly string[], half: boolean): string {
  const end = at + (CLOSES.exec(text.slice(at))?.[0].length ?? 0), head = text.slice(0, end), wide = /[\u3400-\u9fff]/.test(head.slice(-40));
  const row = /^\s*\|/.test(text.slice(text.lastIndexOf("\n", end - 1) + 1)), all = links.join(wide ? "；" : "; ") + (half ? (wide ? "，只支持一半" : ", supports only a part") : "");
  return `${head}${wide ? "（" : " ("}${row ? all.replace(/\\?\|/g, "\\|") : all}${wide ? "）" : ")"}${text.slice(end)}`;
}

/** What AI said of `selected`, held against what was sent. */
export async function standsOf(said: readonly StandSaid[], selected: string, sent: readonly Sent[], how: StandHow): Promise<Stood> {
  const notes = new Map<number, ReturnType<typeof readyNote>>(), ready = (i: number) => { let n = notes.get(i); if (!n) notes.set(i, n = readyNote(sent[i].text)); return n; };
  const stands: Stand[] = [], used: Stood["used"] = [], puts: { at: number; links: string[]; half: boolean }[] = [];
  for (const s of said) {
    const places = s.found.flatMap(f => find(sent, ready, f, how) ?? []).filter((p, i, l) => l.findIndex(x => x.quote === p.quote) === i), quotes: StandQuote[] = [], links: string[] = [];
    for (const p of places) {
      const d = p.doc, spot = d ? d.spot || (await how.spot?.(d.link, d.page, p.quote).catch(() => "") ?? "") : "", real = d && { ...d, spot };
      quotes.push({ at: real ? real.words : sent[p.n - 1].name, text: quoteToRead(d ? oneLine(p.quote, sent[p.n - 1].text) : p.quote), link: real ? targetOf(real) : "", ...(p.against ? { against: true as const } : {}) });
      if (p.against) continue;
      const link = real ? cardLinks(sourceLink(real.link, real.page, real.words, real.spot), selected, how.card) : p.put;
      if (link && !links.includes(link) && !selected.includes(link)) links.push(link);
    }
    // A judgement whose sentences do not stand there is none: nothing is said for or against yours on AI's word alone
    const span = spanOf(selected, s.text, said.length === 1), judged = !quotes.length ? "none" : s.is, holds = judged === "supports" || judged === "partly";
    // (your number, in none of the sentences that speak for it: a source there would say that the document gives it)
    const lost = holds ? lostNumbers(span ? selected.slice(span.from, span.to) + (REST.exec(selected.slice(span.to))?.[0] ?? "") : s.text, places.filter(p => !p.against).flatMap(p => [p.around, p.doc?.words ?? ""])) : [], is = lost.length ? "partly" : judged;
    const goes = holds && !lost.length && links.length > 0 && span !== null;
    stands.push({ is, of: s.text || selected, why: is === "none" ? "" : s.why, quotes, ...(lost.length ? { lost } : {}) });
    used.push(...places.map(p => ({ n: p.n, quote: p.quote })));
    if (goes) puts.push({ at: span.to, links, half: is === "partly" });
  }
  let text = selected;
  for (const p of puts.sort((a, b) => b.at - a.at)) text = putIn(text, p.at, p.links, p.half);
  return { stands, text: puts.length ? text : "", used };
}
