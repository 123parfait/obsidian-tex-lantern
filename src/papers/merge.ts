// A document read once more (0.5.5, user 12-28): what its card says already stays, what is new is added to it. AI picks
// other facts each time, so the last reading would throw away what the one before had found. Nothing leaves the card
// by itself: a line that no longer holds against the document is shown as such, and you take it off or leave it.
// Told apart by numbers, sentences and words, never by asking AI. Pure.
import { everyNumber, standsIn } from "../core/facts";
import { fold } from "../core/quote-check";
import { PARTS, type PartName } from "./ask";
import { unmarked } from "./beside";
import { type Draft, FIELDS, type Lang, pagesOf } from "./card";
import type { Item, Quote } from "./check";
import { edited } from "./edits";
import { readLink } from "./link";
import { TAGS, tagsOf, topicsIn } from "./topic";

export type Row = PartName | "data";
export const ROWS: readonly Row[] = [...PARTS, "data"];
/** One line of the card as it will be. kept = it says so already; yours = you wrote it; new = found this time; lost = on the card, but its sentence is not found now. */
export interface Line extends Item { is: "kept" | "yours" | "new" | "lost"; /** Said more fully this time, or in another way with the same numbers. */ now?: Item; /** `now` may be another fact: you can have both. */ both?: true; /** You chose what was said this time. */ swap?: true; /** You took it off. */ off?: true }
export type Lines = Record<Row, Line[]>;

const list = (v: unknown) => (Array.isArray(v) ? v : v ? [v] : []).filter((x): x is string => typeof x === "string");
const QUOTED = { zh: /^(.+?)，第 (\d+)(?:–(\d+))? 页(?:（刊印 (\d+)(?:–\d+)?）)?：“([\s\S]*)”$/, en: /^(.+?), pp?\. (\d+)(?:–(\d+))?(?: \(printed (\d+)(?:–\d+)?\))?: “([\s\S]*)”$/ };
/** 「（第 3 页）」 at the end of a line of 关键数据. */
export const PAGE = /\s*(?:（第 \d[^（）]*页[^（）]*）|\(pp?\. \d[^()]*\))$/;

/** What stands on a card, fact by fact, with the sentences it rests on. */
export function onCard(card: Record<string, unknown>, l: Lang): { items: Record<Row, Item[]>; quotes: { for: string; q: Quote }[] } {
  const f = FIELDS[l], quotes = list(card[f.proof]).flatMap(p => {
    const link = readLink(p), m = QUOTED[l].exec((link?.words ?? p).trim());
    return m ? [{ for: m[1], q: { page: Number(m[2]), ...(m[3] ? { pageEnd: Number(m[3]) } : {}), text: m[5], ...(link?.spot ? { spot: link.spot } : {}), ...(m[4] ? { print: Number(m[4]) } : {}) } }] : [];
  });
  const items = Object.fromEntries(PARTS.map(p => {
    const said = typeof card[f[p]] === "string" ? card[f[p]] as string : "", own = quotes.filter(x => x.for === f[p]).map(x => x.q);
    return [p, said.split(/；|; (?=\S)/).map(x => x.trim()).filter(Boolean).map(say => ({ say, quotes: own }))];
  })) as Record<Row, Item[]>;
  items.data = list(card[f.data]).map(x => {
    const link = readLink(x), say = (link?.words ?? x).replace(PAGE, "").trim(), on = quotes.filter(q => q.q.page === link?.page);
    // (its link leads to its sentence; else the one of that page that has its numbers)
    const best = on.find(q => link?.spot && q.q.spot === link.spot) ?? on.find(q => everyNumber(unmarked(say)).every(n => standsIn(n, everyNumber(q.q.text))));
    return { say, quotes: best ? [best.q] : link?.page ? [{ page: link.page, text: "", ...(link.spot ? { spot: link.spot } : {}) }] : [] };
  });
  // (a line may rest on two sentences: each stays with the line that has its numbers)
  for (const { q } of quotes.filter(x => x.for === f.data && !items.data.some(d => d.quotes.includes(x.q)))) {
    const nums = everyNumber(q.text), near = items.data.filter(d => d.quotes[0]?.page === q.page), to = near.find(d => nums.some(n => standsIn(n, everyNumber(unmarked(d.say))))) ?? near[0] ?? items.data[0];
    to?.quotes.push(q);
  }
  return { items, quotes };
}

/** Its words in pieces that can be counted: two Chinese characters beside each other, or a word. */
const pieces = (say: string, s = unmarked(say)) => new Set([...(s.match(/[\u3400-\u9fff]+/g) ?? []).flatMap(r => (r.length < 2 ? [r] : Array.from({ length: r.length - 1 }, (_, i) => r.slice(i, i + 2)))), ...(s.toLowerCase().match(/[a-z][a-z\d]*|\d+(?:\.\d+)?/g) ?? [])]);
/** How much of `a` is said in `b` (0 to 1). */
function shared(a: string, b: string): number { const x = pieces(a), y = pieces(b); return x.size ? [...x].filter(p => y.has(p)).length / x.size : 1; }
const numbersOf = (a: string, b: string) => { const there = everyNumber(unmarked(b)); return everyNumber(unmarked(a)).every(n => standsIn(n, there)); };
const same = (a: Quote, b: Quote) => { const x = fold(a.text).s, y = fold(b.text).s; return !!x && !!y && (x.includes(y) || y.includes(x)); };
/** Alike enough when they rest on the same sentence, and when nothing but their words shows it. */
const WITH_QUOTE = 0.3, BY_WORDS = 0.6;
/** A line of 关键数据 is about its numbers. The very same ones, from the same sentence or with words in common: most often one thing in two wordings (the abstract and a later page). It is shown beside that line, for you to choose. */
const alike = (n: Item, o: Item) => {
  const bare = (s: string) => unmarked(s).replace(/\d+/g, " "), a = bare(n.say), b = bare(o.say);
  return everyNumber(unmarked(n.say)).length > 0 && numbersOf(n.say, o.say) && (Math.max(shared(a, b), shared(b, a)) >= WITH_QUOTE || n.quotes.some(q => o.quotes.some(p => same(q, p))));
};
/** The sentences of a line to hold against another wording: those with its numbers (a line may have all of its part of the card). */
export function quotesOf(x: Item): Quote[] {
  const all = x.quotes.filter(q => q.text), nums = everyNumber(unmarked(x.say)), with_ = all.filter(q => { const there = everyNumber(q.text); return nums.some(n => standsIn(n, there)); });
  return (with_.length ? with_ : all).slice(0, 2);
}
const says = (n: Item, o: Item) => numbersOf(n.say, o.say) && shared(n.say, o.say) >= (n.quotes.some(a => o.quotes.some(b => same(a, b))) ? WITH_QUOTE : BY_WORDS);

/**
 * The card `old` and what was found this time. `holds` = does this line of it still stand in the document (asked for
 * every line the plugin wrote; yours are never judged).
 */
export function merge(old: Record<string, unknown>, now: Draft, l: Lang, holds: (row: Row, x: Item) => boolean): Lines {
  const f = FIELDS[l], mine = new Set<string>(edited(old, l)), had = onCard(old, l).items;
  return Object.fromEntries(ROWS.map((row): [Row, Line[]] => {
    if (mine.has(row)) return [row, [{ say: list(old[f[row]]).map(x => readLink(x)?.words ?? x).join("\n"), quotes: [], is: "yours" }]];
    const fresh = row === "data" ? now.data : now[row].facts ?? (now[row].say ? [now[row]] : []), kept: Line[] = had[row].map(x => ({ ...x, is: holds(row, x) ? "kept" : "lost" }));
    // (a number the main result gives already is no news in the data)
    const besides = row === "data" ? had.finding : [], all = [...kept, ...besides];
    const added = fresh.filter(n => {
      const one = kept.find(o => says(n, o) || says(o, n));
      if (one && says(n, one) && !one.now && numbersOf(one.say, n.say) && shared(one.say, n.say) >= BY_WORDS && shared(n.say, one.say) < 0.8 && n.say.length > one.say.length) one.now = { say: n.say, quotes: n.quotes };
      if (all.some(o => says(n, o))) return false;
      const other = row === "data" ? kept.find(o => !o.now && alike(n, o)) : undefined;
      if (other) Object.assign(other, { now: { say: n.say, quotes: n.quotes }, both: true });
      return !other;
    });
    // What it set out to find is one thing: another wording of it is offered, not put beside it
    if (row === "question" && kept.length) { if (added.length && !kept[0].now) kept[0].now = added[0]; return [row, kept]; }
    return [row, [...kept, ...added.map((x): Line => ({ say: x.say, quotes: x.quotes, is: "new" }))]];
  })) as Lines;
}

/** The topic its card has: it stays, whatever this reading would call it ("" = none, or only marks of your own). */
export function topicOn(old: Record<string, unknown>, l: Lang): string {
  const tags = tagsOf(old[TAGS]);
  return topicsIn(tags)[0] ?? (edited(old, l).includes("topic") ? "" : tags[0] ?? "");
}

const join = (l: readonly string[]) => l.map((s, i) => (i < l.length - 1 ? s.replace(/[。.；;]$/, "") : s)).join(l.some(s => /[\u3400-\u9fff]/.test(s)) ? "；" : "; ");
const once = (l: readonly Quote[]) => l.filter((q, i) => l.findIndex(x => x.text === q.text && x.page === q.page) === i);

/** What will be written: the lines as you left them, and of the rest nothing the card had is lost. */
export function settled(now: Draft, old: Record<string, unknown>, l: Lang, lines: Lines): Draft {
  const f = FIELDS[l], out: Draft = { ...now }, stay = (row: Row) => lines[row].filter(x => !x.off).map((x): Item => (x.swap && x.now ? { say: x.now.say, quotes: x.is === "new" ? x.now.quotes : [...x.quotes, ...x.now.quotes] } : { say: x.say, quotes: x.quotes }));
  for (const p of PARTS) { const s = stay(p); out[p] = { say: join(s.map(x => x.say)), quotes: once(s.flatMap(x => x.quotes)) }; }
  out.data = stay("data");
  const title = (readLink(list(old[f.source])[0] ?? "")?.words ?? "").replace(/\s*[（(]\d{4}[)）]$/, ""), by = list(old[f.by])[0]?.split(" · ") ?? [], year = by.findIndex(x => /^\d{4}$/.test(x)), topic = topicOn(old, l);
  if (!out.title) out.title = title;
  if (!out.author && !out.year && !out.venue) Object.assign(out, { author: by.slice(0, year < 0 ? 1 : year).join(" · "), year: by[year] ?? "", venue: by.slice(year < 0 ? 1 : year + 1).join(" · ") });
  if (topic) out.topic = topic;
  out.read = [...new Set([...now.read, ...pagesOf(list(old[f.read])[0] ?? "", now.count)])].sort((a, b) => a - b);
  return out;
}
