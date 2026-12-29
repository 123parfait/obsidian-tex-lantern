// The texts an answer is compared with (services/answer-check.ts), made ready once: is this sentence there, and where
// does this number stand? Pure: no Obsidian, no editor, nothing is sent.
import { withoutUnchecked } from "../core/unchecked";
import { type NoteText, quoteInNote, readyNote, sentenceAt } from "../context/plain-note";
import type { Sent } from "../context/sent";
import { numbersInDrawings, withoutDrawings } from "../core/drawing-numbers";
import { type Num, bareNumbers, numbersIn, sameNumber } from "../core/numbers";
import { type RowNum, headAbove, rowNumbers } from "../core/row-units";
import { type Replaced, replacedBy } from "../core/old-values";
import { QUOTE_MAX, type Source } from "../core/source";
import { convert } from "../core/units";

export interface CheckWith {
  sent: readonly Sent[];
  /** Your own words: what you asked, the part you pointed at, headings and names that went along, sums shown earlier. */
  said: string;
  /** The names of what was read or looked through for this ("Smith 2021"), with or without a text of it going along. */
  names?: readonly string[];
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
  /** Values you changed later in this discussion (round = the id of the one you did it in): no basis any more, unless a text that went along still has them. */
  gone?: readonly (Replaced & { round?: string })[];
  /** Values that may not hold any more: only a reminder. */
  maybe?: readonly (Replaced & { round?: string })[];
}

/** Where a source of an answer stands in what was sent. */
export interface Cited { sent: number; from: number; to: number; quote: string; known?: Source; seen?: boolean; /** AI did not point at it: the plugin found a number of the answer there. */ found?: true }
export const same = (a: Cited, b: Cited) => a.quote === b.quote && a.sent === b.sent && !!a.seen === !!b.seen;

/** A number with so many digits that it stands in a table by chance only seldom (19.98, 990; not 8). */
const telling = (n: Num) => (n.text.match(/\d/g) ?? []).length >= 3;

/** Numbers you typed without saying what of: not "20 %" (that is 20 %), not "列 20 条" (that is how many). */
export function typedNumbers(typed: string): Num[] {
  const said = numbersIn(typed, { words: true });
  return bareNumbers(typed).filter(n => !n.unit && !/^\s*[条个行列字句张页点段项组种份]/.test(typed.slice(n.to)) && !said.some(x => n.from < x.to && x.from < n.to));
}

/** So many characters before or after a quoted sentence are still about the same thing: a table with its caption, a paragraph. */
const NEAR = 800;

/** The texts made ready to look in, once for a whole answer. */
export class Texts {
  private notes = new Map<number, NoteText>();
  private nums: { sent: number; num: Num }[] | null = null;
  private own: Num[];
  readonly kept: Num[];
  private read: Num[];
  private bare: { all: Num[]; typed: Num[] } | null = null;
  /** The texts to compare numbers with: without those still marked 〔待查〕, everything else at its place. */
  readonly plain: readonly string[];
  constructor(readonly c: CheckWith) {
    this.plain = c.sent.map(s => withoutUnchecked(s.text));
    // (what stands in a drawing you have is yours as well)
    this.own = [...numbersIn(c.said, { words: true }), ...[c.said, ...this.plain].flatMap(numbersInDrawings)];
    this.kept = numbersIn(c.rewriting ?? "", { words: true });
    this.read = numbersIn(c.seen ?? "", { words: true });
    if (c.gone?.length) this.own = this.own.filter(n => !this.gone(n, ""));
  }
  /** Numbers the answer only assumes ("假设每周冲 5 天"): it may work with them. */
  assume(nums: readonly Num[]) { this.own.push(...nums); }
  /** You changed this value since. */
  gone(n: Num, around: string) { return replacedBy(n, around, this.c.gone ?? []); }
  /** It stands in a text that goes along now. */
  sends(n: Num) { return this.all().some(x => sameNumber(n, x.num)) || this.read.some(x => sameNumber(n, x)) || this.plain.some(t => bareNumbers(withoutDrawings(t)).some(x => sameNumber(n, x)) || numbersInDrawings(t).some(x => sameNumber(n, x))); }

  note(i: number): NoteText {
    let n = this.notes.get(i);
    if (!n) this.notes.set(i, n = readyNote(this.c.sent[i].text));
    return n;
  }
  /** The numbers of rows out of a PDF, with the unit of their head (core/row-units.ts). */
  private rowed: { sent: number; num: RowNum }[] | null = null;
  private rows() { return this.rowed ??= this.plain.flatMap((t, sent) => rowNumbers(t).map(num => ({ sent, num }))); }
  private all() { return this.nums ??= this.plain.flatMap((t, sent) => numbersIn(t, { words: true }).map(num => ({ sent, num }))); }

  /** Every number with a unit that is given: in the texts, or in your own words. */
  given(): Num[] { return [...this.all().map(x => x.num), ...this.own]; }

  /** The rows and sentences AI quoted anywhere in this answer: "8 MPa" may come from a row it named two sentences before. */
  point(cited: readonly Cited[]) { this.pointed = cited; }
  private pointed: readonly Cited[] | undefined;

  private digits: Num[] | null = null;
  /** Does this number say the same wherever it stands ("5 km" and nowhere 5 of something else)? */
  agreed(n: Num): boolean {
    const says = new Set([...this.given(), ...this.rows().map(x => x.num)].filter(x => x.value === n.value).map(x => [x.unit ?? x.ratio, x.per, ...(x.each ?? [])].join())), bare = (this.digits ??= [this.c.said, ...this.plain].flatMap(t => bareNumbers(t))).filter(x => x.value === n.value && !x.unit), all = this.given().filter(x => x.value === n.value).length;
    if (bare.length > all) for (const x of bare) says.add("of " + (x.of ?? ""));
    return says.size <= 1;
  }

  /** The sentence at a place of a sent text, as a source. */
  cite(sent: number, from: number, to: number): Cited {
    const s = this.c.sent[sent], at = sentenceAt(s.text, from, to), quote = s.text.slice(at.from, at.to);
    const known = s.known?.find(k => k.quote === quote || k.quote.includes(quote));
    return { sent, ...at, quote: known?.quote ?? quote, ...(known ? { known } : {}) };
  }

  /**
   * A quoted sentence in text `n` (from 1): where, or why it does not count. near = it stands there once, only too short
   * to show anything by itself. AI counted the texts wrong, and it stands word for word in another: that one.
   */
  quoted(n: number | undefined, quote: string): Cited | { why: string; near?: Cited } {
    if (n === undefined || !this.c.sent[n - 1]) return this.elsewhere(-1, quote) ?? { why: `<src> names a text that was not sent (${n ?? "no number"})` };
    if (quote.length > QUOTE_MAX) return { why: `the quotation is longer than ${QUOTE_MAX} characters: take a shorter one` };
    const { at, enough } = quoteInNote(this.note(n - 1), quote);
    if (!at.length) return this.elsewhere(n - 1, quote) ?? { why: `the words "${quote}" do not stand in text [${n}] like that` };
    if (!enough) return { why: `"${quote}" is too short to show anything: copy the whole sentence, row or item from text [${n}]`, ...(at.length === 1 ? { near: this.cite(n - 1, at[0].from, at[0].to) } : {}) };
    return this.cite(n - 1, at[0].from, at[0].to);
  }
  private elsewhere(not: number, quote: string): Cited | undefined {
    if (quote.length > QUOTE_MAX) return undefined;
    const there = this.c.sent.flatMap((_, i) => { const got = i === not ? undefined : quoteInNote(this.note(i), quote); return got?.enough && got.at.length ? [this.cite(i, got.at[0].from, got.at[0].to)] : []; });
    return there.find(x => x.known) ?? there[0];
  }

  /** The same number somewhere it may come from. cite = its sentence, when there is only one. */
  find(n: Num, test = sameNumber): { num: Num; cite?: Cited } | undefined {
    const own = this.own.find(x => test(n, x));
    const kept = this.kept.find(x => test(n, x));
    if (kept) return { num: kept };
    const plainly = this.all().filter(x => test(n, x.num)), hits = plainly.length || !telling(n) ? plainly : this.rows().filter(x => !x.num.maybe && test(n, x.num)), cites: Cited[] = [];
    if (hits.length <= 20) for (const h of hits) { const c = this.cite(h.sent, h.num.from, h.num.to); if (!cites.some(x => same(x, c))) cites.push(c); }
    // Said before in this discussion and in a text: that text is still where it comes from
    if (own || hits.length) return { num: own ?? hits[0].num, ...(cites.length === 1 ? { cite: cites[0] } : {}) };
    const read = this.read.find(x => test(n, x));
    if (read) return { num: read, cite: { sent: -1, from: 0, to: 0, quote: "", seen: true } };
    const row = n.unit ? this.pointed?.find(x => this.rows().some(h => h.sent === x.sent && h.num.from >= x.from && h.num.to <= x.to && test(n, h.num))) : undefined;
    if (row) return { num: this.inside(n, [row], test)!, cite: row };
    const num = this.without(n, test);
    if (num || test !== sameNumber) return num && { num };
    return this.shares(n) ? { num: n } : undefined;
  }
  /** "0.67" where a sentence AI quoted says 67%: one and the same. In a sum (worked out before that is known) any text may say it. */
  private shares(n: Num): boolean { return !n.unit && !n.ratio && n.value > 0 && n.value < 1 && n.step <= 0.01 && (this.pointed ? this.pointed.flatMap(x => numbersIn(x.quote, { words: true })) : this.given()).some(x => x.unit === "%" && Math.abs(x.value - n.value * 100) < 1e-9); }
  /** The same number in one of these sentences, or (a table, whose units stand in its head) at its place in the text. */
  inside(n: Num, cited: readonly Cited[], test = sameNumber): Num | undefined {
    for (const x of cited) {
      const hit = numbersIn(withoutUnchecked(x.quote), { words: true }).find(y => test(n, y)) ?? this.all().find(h => h.sent === x.sent && (h.num.from >= x.from && h.num.to <= x.to || this.inHead(h, x)) && test(n, h.num))?.num ?? bareNumbers(withoutUnchecked(x.quote)).find(y => test(n, y)) ?? this.asMuch(n, x.quote) ?? this.rows().find(h => h.sent === x.sent && h.num.from >= x.from && h.num.to <= x.to && test(n, h.num))?.num ?? this.headed(n, x, test) ?? this.unnamed(n, x, test);
      if (hit) return hit;
    }
    return undefined;
  }
  /** "5–10 as much" is "5–10 倍": a number of the sentence that has no unit there. */
  private asMuch(n: Num, quote: string): Num | undefined {
    const units = n.unit === "倍" ? numbersIn(quote, { words: true }) : [];
    return n.unit === "倍" ? bareNumbers(quote).find(y => !y.unit && !y.of && y.value === n.value && !units.some(u => u.from < y.to && y.from < u.to)) : undefined;
  }
  /** A row out of a PDF that names no unit anywhere ("Compressive str. 78.06 ± 0.55 65.94 ± 9.0"), and another place has the very same amount with one. */
  private unnamed(n: Num, x: Cited, test: typeof sameNumber): Num | undefined {
    if (!telling(n) || !n.unit || !headAbove(this.plain[x.sent] ?? "", x.from) || this.rows().some(h => h.sent === x.sent && h.num.from >= x.from && h.num.to <= x.to)) return undefined;
    return bareNumbers(x.quote).some(y => y.value === n.value) ? this.all().find(h => test(n, h.num))?.num : undefined;
  }
  /** …also of a row out of a PDF: "400 min 1440 min" stands above it. */
  private headed(n: Num, x: Cited, test: typeof sameNumber): Num | undefined {
    const at = headAbove(this.plain[x.sent] ?? "", x.from);
    return at ? this.all().find(h => h.sent === x.sent && h.num.from >= at.from && h.num.to <= at.to && test(n, h.num))?.num : undefined;
  }
  /** The head of a quoted row says what its cells are ("30 分钟后"): it is quoted with it. */
  private inHead(h: { sent: number; num: Num }, x: Cited): boolean {
    const t = this.plain[x.sent] ?? "";
    if (h.num.to > x.from || !/^\s*\|/.test(x.quote) || !/^[ \t]*\|/.test(t.slice(t.lastIndexOf("\n", h.num.from) + 1))) return false;
    const between = t.slice(h.num.to, x.from).split("\n").slice(1, -1);
    return /^\s*\|(?:\s*:?-{2,}:?\s*\|)+\s*$/.test(between[0] ?? "") && between.every(l => /^\s*\|/.test(l));
  }
  /** The numbers of quoted rows of tables, each with the unit that stands in the head. */
  /** The first line of a text AI quotes says which year it is from ("论文: Smith（2018）"): that holds for each sentence of it. */
  dated(n: Num, cited: readonly Cited[]): boolean { return cited.some(x => bareNumbers(/\S.*/.exec(this.plain[x.sent] ?? "")?.[0] ?? "").some(y => y.unit === undefined && sameNumber(n, y))); }
  cells(cited: readonly Cited[]): Num[] { return cited.filter(x => /^\s*\|/.test(x.quote)).flatMap(x => this.all().filter(h => h.sent === x.sent && h.num.from >= x.from && h.num.to <= x.to).map(h => h.num)); }
  /** A number of the name of one of these documents, said with the rest of that name: "Smith（2021）" (a 2021 anywhere else is no name). */
  named(n: Num, src: string): boolean {
    const words = (s: string) => [...(s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().match(/\p{L}+|\d+/gu) ?? [])], here = new Set<string>(words(src));
    return (this.c.names ?? []).some(name => { const all = words(name); return all.length > 1 && all.includes(String(n.value)) && all.every(w => here.has(w) || (/\p{Script=Han}/u.test(w) && src.includes(w))); });
  }
  /** Yours: in what you said, or typed without a unit. */
  yours(n: Num): boolean { return this.own.some(x => sameNumber(n, x)) || (!this.gone(n, "") && typedNumbers(this.c.typed ?? "").some(x => sameNumber({ ...n, unit: undefined }, x))); }
  /** Do these sentences have another number of the same kind (88 ℃ for 92 ℃)? */
  rival(n: Num, cited: readonly Cited[]): Num | undefined { return cited.flatMap(x => [...numbersIn(x.quote, { words: true }), ...this.all().filter(h => h.sent === x.sent && h.num.from >= x.from && h.num.to <= x.to).map(h => h.num)]).find(y => (n.ratio ? !!y.ratio : !!n.unit && !!y.unit && convert(1, y.unit, n.unit) !== null) && !sameNumber(n, y)); }
  /** Does it stand in a sentence AI quoted elsewhere in this answer, or near one it quoted here (another row, the caption, the sentence before)? */
  beside(n: Num, cited: readonly Cited[]): boolean {
    return !!this.inside(n, this.pointed ?? []) || [...this.all(), ...(telling(n) ? this.rows().filter(x => !x.num.maybe) : [])].some(h => sameNumber(n, h.num) && cited.some(x => x.sent === h.sent && h.num.to > x.from - NEAR && h.num.from < x.to + NEAR));
  }
  /** The sentences it stands in, the first ones. */
  places(n: Num, test = sameNumber): Cited[] {
    const out: Cited[] = [];
    for (const h of [...this.all(), ...(telling(n) ? this.rows().filter(x => !x.num.maybe) : [])]) if (out.length < 2 && test(n, h.num)) { const c = this.cite(h.sent, h.num.from, h.num.to); if (!out.some(x => same(x, c))) out.push(c); }
    return out;
  }

  /** The same among the numbers no unit follows (never the coordinates of a drawing). Last, and never a source by itself: a bare 3 stands in many places. */
  private without(n: Num, test: typeof sameNumber): Num | undefined {
    const b = this.bare ??= { all: [this.c.said, ...this.plain, this.c.seen ?? ""].flatMap(t => bareNumbers(withoutDrawings(t))), typed: typedNumbers(this.c.typed ?? "") };
    if (this.c.gone?.length && this.gone(n, "")) return undefined;
    return b.all.find(x => test(n, x)) ?? (test === sameNumber ? b.typed.find(x => sameNumber({ ...n, unit: undefined }, x)) : undefined);
  }

  /** Words in Chinese between quotation marks, and every text that went along is in another language: said in translation, not copied wrong. */
  foreign(words: string): boolean { return /\p{Script=Han}/u.test(words) && this.plain.length > 0 && this.plain.every(t => (t.match(/\p{Script=Han}/gu) ?? []).length * 50 < t.length); }
  /** Does this quotation stand anywhere in what was sent, or in what you said? */
  has(words: string): boolean { return quoteInNote(readyNote(this.c.said), words).at.length > 0 || this.c.sent.some((_, i) => quoteInNote(this.note(i), words).at.length > 0); }
}
