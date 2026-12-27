// The texts an answer is compared with (services/answer-check.ts), made ready once: is this sentence there, and where
// does this number stand? Pure: no Obsidian, no editor, nothing is sent.
import { type NoteText, quoteInNote, readyNote, sentenceAt } from "../context/plain-note";
import type { Sent } from "../context/sent";
import { type Num, bareNumbers, numbersIn, sameNumber } from "../core/numbers";
import { QUOTE_MAX, type Source } from "../core/source";
import { convert } from "../core/units";

export interface CheckWith {
  sent: readonly Sent[];
  /** Your own words: what you asked, the part you pointed at, headings and names that went along, sums shown earlier. */
  said: string;
  /** The text being rewritten: its own numbers need no source, they are what stands there. */
  rewriting?: string;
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
export interface Cited { sent: number; from: number; to: number; quote: string; known?: Source; seen?: boolean; /** AI did not point at it: the plugin found a number of the answer there. */ found?: true }
export const same = (a: Cited, b: Cited) => a.quote === b.quote && a.sent === b.sent && !!a.seen === !!b.seen;

/** Numbers you typed without saying what of: not "20 %" (that is 20 %), not "列 20 条" (that is how many). */
export function typedNumbers(typed: string): Num[] {
  const said = numbersIn(typed, { words: true });
  return bareNumbers(typed).filter(n => !n.unit && !/^\s*[条个行列字句张页点段项组种份]/.test(typed.slice(n.to)) && !said.some(x => n.from < x.to && x.from < n.to));
}

/** The texts made ready to look in, once for a whole answer. */
export class Texts {
  private notes = new Map<number, NoteText>();
  private nums: { sent: number; num: Num }[] | null = null;
  private own: Num[];
  readonly kept: Num[];
  private read: Num[];
  private bare: { all: Num[]; typed: Num[] } | null = null;
  constructor(readonly c: CheckWith) { this.own = numbersIn(c.said, { words: true }); this.kept = numbersIn(c.rewriting ?? "", { words: true }); this.read = numbersIn(c.seen ?? "", { words: true }); }

  note(i: number): NoteText {
    let n = this.notes.get(i);
    if (!n) this.notes.set(i, n = readyNote(this.c.sent[i].text));
    return n;
  }
  private all() { return this.nums ??= this.c.sent.flatMap((s, sent) => numbersIn(s.text, { words: true }).map(num => ({ sent, num }))); }

  /** Every number with a unit that is given: in the texts, or in your own words. */
  given(): Num[] { return [...this.all().map(x => x.num), ...this.own]; }

  /** The sentence at a place of a sent text, as a source. */
  cite(sent: number, from: number, to: number): Cited {
    const s = this.c.sent[sent], at = sentenceAt(s.text, from, to), quote = s.text.slice(at.from, at.to);
    const known = s.known?.find(k => k.quote === quote || k.quote.includes(quote));
    return { sent, ...at, quote: known?.quote ?? quote, ...(known ? { known } : {}) };
  }

  /** A quoted sentence in text `n` (from 1): where, or why it does not count. near = it stands there once, only too short to show anything by itself. */
  quoted(n: number | undefined, quote: string): Cited | { why: string; near?: Cited } {
    if (n === undefined || !this.c.sent[n - 1]) return { why: `<src> names a text that was not sent (${n ?? "no number"})` };
    if (quote.length > QUOTE_MAX) return { why: `the quotation is longer than ${QUOTE_MAX} characters: take a shorter one` };
    const { at, enough } = quoteInNote(this.note(n - 1), quote);
    if (!at.length) return { why: `the words "${quote}" do not stand in text [${n}] like that` };
    if (!enough) return { why: `"${quote}" is too short to show anything: copy the whole sentence, row or item from text [${n}]`, ...(at.length === 1 ? { near: this.cite(n - 1, at[0].from, at[0].to) } : {}) };
    return this.cite(n - 1, at[0].from, at[0].to);
  }

  /** The same number somewhere it may come from. cite = its sentence, when there is only one. */
  find(n: Num, test = sameNumber): { num: Num; cite?: Cited } | undefined {
    const own = this.own.find(x => test(n, x));
    const kept = this.kept.find(x => test(n, x));
    if (kept) return { num: kept };
    const hits = this.all().filter(x => test(n, x.num)), cites: Cited[] = [];
    if (hits.length <= 20) for (const h of hits) { const c = this.cite(h.sent, h.num.from, h.num.to); if (!cites.some(x => same(x, c))) cites.push(c); }
    // Said before in this discussion and in a text: that text is still where it comes from
    if (own || hits.length) return { num: own ?? hits[0].num, ...(cites.length === 1 ? { cite: cites[0] } : {}) };
    const read = this.read.find(x => test(n, x));
    if (read) return { num: read, cite: { sent: -1, from: 0, to: 0, quote: "", seen: true } };
    const num = this.without(n, test);
    return num && { num };
  }
  /** The same number in one of these sentences, or (a table, whose units stand in its head) at its place in the text. */
  inside(n: Num, cited: readonly Cited[], test = sameNumber): Num | undefined {
    for (const x of cited) {
      const hit = numbersIn(x.quote, { words: true }).find(y => test(n, y)) ?? this.all().find(h => h.sent === x.sent && h.num.from >= x.from && h.num.to <= x.to && test(n, h.num))?.num ?? bareNumbers(x.quote).find(y => test(n, y));
      if (hit) return hit;
    }
    return undefined;
  }
  /** Yours: in what you said, or typed without a unit. */
  yours(n: Num): boolean { return this.own.some(x => sameNumber(n, x)) || typedNumbers(this.c.typed ?? "").some(x => sameNumber({ ...n, unit: undefined }, x)); }
  /** Do these sentences have another number of the same kind (88 ℃ for 92 ℃)? */
  rival(n: Num, cited: readonly Cited[]): Num | undefined { return cited.flatMap(x => [...numbersIn(x.quote, { words: true }), ...this.all().filter(h => h.sent === x.sent && h.num.from >= x.from && h.num.to <= x.to).map(h => h.num)]).find(y => (n.ratio ? !!y.ratio : !!n.unit && !!y.unit && convert(1, y.unit, n.unit) !== null) && !sameNumber(n, y)); }
  /** The sentences it stands in, the first ones. */
  places(n: Num, test = sameNumber): Cited[] {
    const out: Cited[] = [];
    for (const h of this.all()) if (out.length < 2 && test(n, h.num)) { const c = this.cite(h.sent, h.num.from, h.num.to); if (!out.some(x => same(x, c))) out.push(c); }
    return out;
  }

  /** The same among the numbers no unit follows. Last, and never a source by itself: a bare 3 stands in many places. */
  private without(n: Num, test: typeof sameNumber): Num | undefined {
    const b = this.bare ??= { all: [this.c.said, ...this.c.sent.map(s => s.text), this.c.seen ?? ""].flatMap(bareNumbers), typed: typedNumbers(this.c.typed ?? "") };
    return b.all.find(x => test(n, x)) ?? (test === sameNumber ? b.typed.find(x => sameNumber({ ...n, unit: undefined }, x)) : undefined);
  }

  /** Does this quotation stand anywhere in what was sent, or in what you said? */
  has(words: string): boolean { return quoteInNote(readyNote(this.c.said), words).at.length > 0 || this.c.sent.some((_, i) => quoteInNote(this.note(i), words).at.length > 0); }
}
