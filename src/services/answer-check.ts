// What an answer rests on, checked by the plugin (user 12-24: nothing made up; sentences and numbers must be true):
//   a quoted sentence   has to stand word for word in the very text AI names (core/quote-check.ts)
//   a sum               is worked out again, from numbers those texts have (core/sum-check.ts)
//   a number with unit  has to be in a text that was sent, in your own words, or be such a sum (a table cell without
//                       a unit: its value has to stand there, with or without a unit)
// AI's own 推断 / 常识 are only passed on: nobody can check those here. Whatever does not match is said (Wrong), so it
// can be asked again once (services/task-check.ts) and is marked if it still does not. Nothing here changes the answer.
// Pure: no Obsidian, no editor, nothing is sent.
import { type NoteText, quoteInNote, readyNote, sentenceAt } from "../context/plain-note";
import { type Tag, lettersIn } from "../context/cite";
import type { Sent } from "../context/sent";
import { type Num, bareNumbers, numbersIn, sameNumber, turnedInto } from "../core/numbers";
import { saysEnough } from "../core/quote-check";
import { type Mark, QUOTE_MAX, type Source } from "../core/source";
import { checkSum } from "../core/sum-check";
import { isCount } from "../core/units";
import { pickItems } from "../tasks/pick";

/** A part of an answer that is checked as one: a sentence, a list item, a table, with the tags that came after it. */
export interface Piece { src: string; whole: boolean; para: number; tags: Tag[] }

/** The answer cut into its parts, each with its tags (a tag past the end of an answer that was cut short is dropped). */
export function piecesWithTags(answer: string, tags: readonly Tag[]): Piece[] {
  const out: Piece[] = pickItems(answer).map(i => ({ ...i, tags: [] })), ends: number[] = [];
  let n = 0;
  for (const p of out) ends.push(n += lettersIn(p.src));
  for (const t of tags) { const k = ends.findIndex(e => e >= Math.max(1, t.at)); if (k >= 0) out[k].tags.push(t); }
  return out;
}
export const textOf = (pieces: readonly Piece[]) => pieces.map(p => p.src).join("");

export interface CheckWith {
  sent: readonly Sent[];
  /** Your own words: what you asked, the part you pointed at, headings and names that went along, sums shown earlier. */
  said: string;
  /** What you typed in this discussion: a number in it is yours whatever unit its place gives it ("把 90 改成 85"). */
  typed?: string;
  /** What AI read in the pictures. */
  seen?: string;
  /** What AI said earlier with nothing behind it (general knowledge, numbers found nowhere): no basis, only named when it is asked again. */
  claimed?: string;
  /** What was compared in earlier answers of this discussion, and held. */
  checked?: string;
}

/** Where a source of an answer stands in what was sent. */
export interface Cited { sent: number; from: number; to: number; quote: string; known?: Source; seen?: boolean }
/** Something that did not match: which part of the answer, what kind of thing, and what is wrong (told to AI when it is asked again). */
export interface Wrong { piece: number; what: "quote" | "words" | "sum" | "number"; why: string }
export interface Checked { cited: Cited[]; marks: Mark[]; wrong: Wrong[]; /** Numbers nothing went along for: neither right nor wrong here, and no basis later. */ loose: [number, number][] }

const isBlock = (src: string) => /^\s*(?:`{3,}|~{3,}|\$\$)/.test(src);
const same = (a: Cited, b: Cited) => a.quote === b.quote && a.sent === b.sent && !!a.seen === !!b.seen;

/** Numbers you typed without saying what of: not "20 %" (that is 20 %), not "列 20 条" (that is how many). */
function typedNumbers(typed: string): Num[] {
  const said = numbersIn(typed, { words: true });
  return bareNumbers(typed).filter(n => !n.unit && !/^\s*[条个行列字句张页点段项组种份]/.test(typed.slice(n.to)) && !said.some(x => n.from < x.to && x.from < n.to));
}

/** All the numbers of an answer (not how many of something) are ones you typed in this discussion ("yours"), or that and ones compared before ("before"). */
export function saidBefore(answer: string, c: CheckWith): "yours" | "before" | undefined {
  const all = numbersIn(answer).filter(n => !isCount(n.unit)), typed = c.typed ?? "", yours = numbersIn(typed, { words: true }), bare = typedNumbers(typed), checked = numbersIn(c.checked ?? "", { words: true });
  const mine = (n: Num) => yours.some(x => sameNumber(n, x)) || bare.some(x => sameNumber({ ...n, unit: undefined }, x));
  if (!all.length || !all.every(n => mine(n) || checked.some(x => sameNumber(n, x)))) return undefined;
  return all.every(mine) ? "yours" : "before";
}

/** The texts made ready to look in, once for a whole answer. */
class Texts {
  private notes = new Map<number, NoteText>();
  private nums: { sent: number; num: Num }[] | null = null;
  private own: Num[];
  private read: Num[];
  private bare: { all: Num[]; typed: Num[] } | null = null;
  constructor(private c: CheckWith) { this.own = numbersIn(c.said, { words: true }); this.read = numbersIn(c.seen ?? "", { words: true }); }

  note(i: number): NoteText {
    let n = this.notes.get(i);
    if (!n) this.notes.set(i, n = readyNote(this.c.sent[i].text));
    return n;
  }
  private all() { return this.nums ??= this.c.sent.flatMap((s, sent) => numbersIn(s.text, { words: true }).map(num => ({ sent, num }))); }

  /** The sentence at a place of a sent text, as a source. */
  cite(sent: number, from: number, to: number): Cited {
    const s = this.c.sent[sent], at = sentenceAt(s.text, from, to), quote = s.text.slice(at.from, at.to);
    const known = s.known?.find(k => k.quote === quote || k.quote.includes(quote));
    return { sent, ...at, quote: known?.quote ?? quote, ...(known ? { known } : {}) };
  }

  /** A quoted sentence in text `n` (from 1): where, or why it does not count. */
  quoted(n: number | undefined, quote: string): Cited | { why: string } {
    if (n === undefined || !this.c.sent[n - 1]) return { why: `<src> names a text that was not sent (${n ?? "no number"})` };
    if (quote.length > QUOTE_MAX) return { why: `the quotation is longer than ${QUOTE_MAX} characters: take a shorter one` };
    const { at, enough } = quoteInNote(this.note(n - 1), quote);
    if (!at.length) return { why: `the words "${quote}" do not stand in text [${n}] like that` };
    if (!enough) return { why: `"${quote}" is too short to show anything: copy the whole sentence, row or item from text [${n}]` };
    return this.cite(n - 1, at[0].from, at[0].to);
  }

  /** The same number somewhere it may come from. cite = its sentence, when there is only one. */
  find(n: Num, test = sameNumber): { num: Num; cite?: Cited } | undefined {
    const own = this.own.find(x => test(n, x));
    const hits = this.all().filter(x => test(n, x.num)), cites: Cited[] = [];
    if (hits.length <= 20) for (const h of hits) { const c = this.cite(h.sent, h.num.from, h.num.to); if (!cites.some(x => same(x, c))) cites.push(c); }
    if (own) return { num: own };
    if (hits.length) return { num: hits[0].num, ...(cites.length === 1 ? { cite: cites[0] } : {}) };
    const read = this.read.find(x => test(n, x));
    if (read) return { num: read, cite: { sent: -1, from: 0, to: 0, quote: "", seen: true } };
    const num = this.without(n, test);
    return num && { num };
  }
  /** The same among the numbers no unit follows. Last, and never a source by itself: a bare 3 stands in many places. */
  private without(n: Num, test: typeof sameNumber): Num | undefined {
    const b = this.bare ??= { all: [this.c.said, ...this.c.sent.map(s => s.text), this.c.seen ?? ""].flatMap(bareNumbers), typed: typedNumbers(this.c.typed ?? "") };
    return b.all.find(x => test(n, x)) ?? (test === sameNumber ? b.typed.find(x => sameNumber({ ...n, unit: undefined }, x)) : undefined);
  }

  /** Does this quotation stand anywhere in what was sent, or in what you said? */
  has(words: string): boolean { return quoteInNote(readyNote(this.c.said), words).at.length > 0 || this.c.sent.some((_, i) => quoteInNote(this.note(i), words).at.length > 0); }
}

/** What one part of the answer rests on. */
interface Basis { cited: Cited[]; sums: string[]; results: Num[]; is?: "guess" | "known"; lost?: "quote" | "words" }

/** Check every part of an answer. */
export function checkAnswer(pieces: readonly Piece[], c: CheckWith): Checked {
  const texts = new Texts(c), cited: Cited[] = [], marks: Mark[] = [], wrong: Wrong[] = [], loose: [number, number][] = [], claimed = numbersIn(c.claimed ?? "", { words: true });
  const plain = pieces.some(p => p.tags.some(t => t.kind === "plain"));
  const basis: Basis[] = pieces.map((p, k) => basisOf(p, k, texts, wrong));
  coverBefore(pieces, basis);
  const idOf = (x: Cited) => { let i = cited.findIndex(y => same(x, y)); if (i < 0) i = cited.push(x) - 1; return i + 1; };
  const results = basis.flatMap(b => b.results);
  let at = 0;
  pieces.forEach((p, k) => {
    const b = basis[k], from = at + p.src.length - p.src.trimStart().length, to = at + p.src.trimEnd().length, bad: Mark[] = [];
    if (!isBlock(p.src)) for (const n of numbersIn(p.src)) {
      if (!c.sent.length && b.is !== "known" && !accounted(n, b, results, texts)) loose.push([at + n.from, at + n.to]);
      if (b.is === "known" || !c.sent.length || (isCount(n.unit) && (b.is || plain || /^\s*#/.test(p.src)))) continue;
      if (accounted(n, b, results, texts)) continue;
      bad.push({ from: at + n.from, to: at + n.to, is: "number" });
      wrong.push({ piece: k, what: "number", why: `${n.text} stands in none of the texts and was not worked out from them${claimed.some(x => sameNumber(n, x)) ? "; an earlier answer of yours is no source for it: if it is general knowledge, put <known/> after it" : ""}` });
    }
    const ids = [...new Set(b.cited.map(idOf))];
    if (ids.length) marks.push({ from, to, is: "source", ids, ...(b.sums.length ? { sums: b.sums } : {}) });
    else if (b.sums.length) marks.push({ from, to, is: "sum", sums: b.sums });
    else if (b.is) marks.push({ from, to, is: b.is });
    if (b.lost === "words" || (b.lost && !ids.length)) marks.push({ from, to, is: "lost" });
    marks.push(...bad);
    at += p.src.length;
  });
  if (plain && !marks.some(m => m.is !== "number")) marks.unshift({ from: 0, to: at, is: "plain" });
  // A quotation that was not copied well is let go where another one holds, or the numbers were found all the same
  return { cited, marks, loose, wrong: wrong.filter(w => w.what !== "quote" || !basis[w.piece].cited.length) };
}

/** What AI said a part rests on, as far as it holds. */
function basisOf(p: Piece, k: number, texts: Texts, wrong: Wrong[]): Basis {
  const b: Basis = { cited: [], sums: [], results: [] };
  for (const t of p.tags) {
    if (t.kind === "guess" || t.kind === "known") b.is ??= t.kind;
    if (t.kind === "src") {
      const got = texts.quoted(t.n, t.text);
      if ("why" in got) { b.lost ??= "quote"; wrong.push({ piece: k, what: "quote", why: got.why }); } else b.cited.push(got);
    }
    if (t.kind !== "calc") continue;
    const sum = checkSum(t.text, n => texts.find(n)?.num);
    if ("bad" in sum) { wrong.push({ piece: k, what: "sum", why: sum.bad === "from" ? `the sum "${t.text}" uses a number that stands in none of the texts` : sum.bad === "value" ? `the sum "${t.text}" does not come to that` : `the sum "${t.text}" cannot be read: only + - * / and brackets, with "= result"` }); continue; }
    b.sums.push(sum.shown);
    b.results.push(sum.result, ...sum.used);
    // Between two shares: said in percentage points
    if (sum.result.unit === "%" && !/[÷×]/.test(sum.shown)) b.results.push({ ...sum.result, unit: "百分点" });
    for (const n of sum.used) { const c = texts.find(n)?.cite; if (c && !b.cited.some(x => same(x, c))) b.cited.push(c); }
  }
  // Words between quotation marks in a sentence that comes from a text are said to be that text's own
  if (b.cited.length || b.lost) for (const m of p.src.matchAll(/[“「『]([^”」』\n]+)[”」』]/g)) {
    if (!saysEnough(m[1]) || texts.has(m[1])) continue;
    b.lost = "words";
    wrong.push({ piece: k, what: "words", why: `"${m[1]}" is between quotation marks but stands in none of the texts like that` });
  }
  return b;
}

/** <guess/> and <known/> also stand for the sentences right before them in the same paragraph that have nothing. */
function coverBefore(pieces: readonly Piece[], basis: Basis[]) {
  for (let k = pieces.length - 1; k > 0; k--) {
    const b = basis[k], a = basis[k - 1];
    if (b.is && pieces[k - 1].para === pieces[k].para && !pieces[k - 1].tags.length && !isBlock(pieces[k - 1].src)) a.is ??= b.is;
  }
}

/** Where a number of the answer comes from; what is found for it is added to what its part rests on. */
function accounted(n: Num, b: Basis, results: readonly Num[], texts: Texts): boolean {
  if (b.cited.some(x => numbersIn(x.quote, { words: true }).some(y => sameNumber(n, y))) || b.results.some(y => sameNumber(n, y))) return true;
  const add = (c?: Cited) => { if (c && !b.cited.some(x => same(x, c))) b.cited.push(c); return true; };
  if (results.some(y => sameNumber(n, y))) return true; // worked out in another sentence of this answer
  const got = texts.find(n);
  if (got) return add(got.cite);
  const turned = texts.find(n, turnedInto) ?? (r => r && { num: r, cite: undefined })(results.find(r => turnedInto(n, r)));
  if (!turned) return false;
  b.sums.push(`${turned.num.text} = ${n.text}`);
  return add(turned.cite);
}
