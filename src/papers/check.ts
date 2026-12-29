// Does what AI wrote about a document hold? (0.5.5 整理资料; user 12-24: nothing made up, sentences and numbers true;
// 12-27: a card is stricter than an answer, what has no source is left out.)
//   its sentences   word for word on the page it names; on another page that was read, there only once = that page
//   what it says    each fact needs such a sentence of its own. A number in it that they do not have is marked with the
//                   page it stands on, or 〔待查〕 (beside.ts). Whose number it is and whether it is said fairly is for AI to
//                   judge (复核), not for rules about wording here (user 12-29)
//   who, when, name stand at the beginning of the document (or in the file's own properties); else the file's name is used
// What does not hold is left out and said, never replaced by something near it. Pure.
import { oneLine } from "../core/one-line";
import { findQuote, fold, saysEnough } from "../core/quote-check";
import { unmarked, withMarks } from "./beside";
import { type Claim, PARTS, type PartName, type Reply, type Step } from "./ask";
import { overNotes } from "./over-notes";
import type { Page } from "./pdf-text";

/** What a study set out to do is often one very long sentence. */
const LONGEST = 600;

/** A sentence that stands there, as it stands there. */
export interface Quote { page: number; pageEnd?: number; text: string; /** Its place on that page (papers/spot.ts). */ spot?: string; /** The number the journal printed on that page, where it is another one. */ print?: number }
/** One thing a card says, and the sentences it rests on ("" and none = nothing that holds). */
export interface Item { say: string; quotes: Quote[]; /** The facts it was put together from, each with its own sentences. */ facts?: Item[] }
/** A step of 实验流程 that holds: `after` = the places of the steps before it in the same list. */
export interface FlowStep extends Item { after: number[] }
export interface Checked extends Record<PartName, Item> {
  data: Item[];
  /** How the work went, step by step (fewer than two = none). */
  flow: FlowStep[];
  /** Words to find it by: 「冷萃 cold brew」. */
  keywords: string[];
  topic: string;
  title: string;
  author: string;
  year: string;
  venue: string;
  /** What did not hold, told to AI when it is asked once more (in English). */
  wrong: string[];
}
export const nothing = (wrong: string[] = []): Checked => ({ question: { say: "", quotes: [] }, finding: { say: "", quotes: [] }, method: { say: "", quotes: [] }, limits: { say: "", quotes: [] }, about: { say: "", quotes: [] }, data: [], flow: [], keywords: [], topic: "", title: "", author: "", year: "", venue: "", wrong });

/** The words, with the mark that ends their sentence (left out when they are compared). */
const words = (t: string, from: number, to: number) => oneLine(t.slice(from, /[.。!！?？]/.test(t[to] ?? "") ? to + 1 : to), t);
/** Nothing else stands on its line. */
const ofLine = (text: string, from: number, to: number) => {
  const end = text.indexOf("\n", to), before = from ? text.slice(text.lastIndexOf("\n", from - 1) + 1, from) : "", after = text.slice(to, end < 0 ? text.length : end);
  return !before.trim() && !after.replace(/[.,;:。，；：]/g, "").trim();
};

/** Where this sentence stands among the pages that went along, or why it does not count. */
export function placeQuote(pages: readonly Page[], q: { page: number; text: string }): Quote | { why: string } {
  if (q.text.length > LONGEST) return { why: `a quote is longer than ${LONGEST} characters: take one sentence` };
  const on = (p: Page) => findQuote({ text: p.text }, q.text).map(a => ({ page: p.n, text: p.text, ...a }));
  const named = pages.find(p => p.n === q.page), here = named ? on(named) : [], all = here.length ? here : pages.flatMap(on);
  if (!all.length) { // it may run over to the next page
    for (const p of pages) {
      const next = pages.find(x => x.n === p.n + 1), both = next && p.text + "\n" + next.text, at = both ? findQuote({ text: both, pages: [0, p.text.length + 1] }, q.text).find(a => a.pageEnd) : undefined;
      if (both && at && saysEnough(q.text)) return { page: p.n, pageEnd: p.n + 1, text: words(both, at.from, at.to) };
    }
    for (const p of named ? [named] : []) { const at = saysEnough(q.text) ? overNotes(p.text, q.text) : null; if (at) return { page: p.n, text: words(at.text, at.from, at.to) }; }
    return { why: `the words "${q.text}" do not stand on any of the pages like that` };
  }
  if (!here.length && all.length > 1) return { why: `"${q.text}" is not on page ${q.page}, and stands in several other places: name its page` };
  const a = all[0];
  if (!saysEnough(q.text, ofLine(a.text, a.from, a.to))) return { why: `"${q.text}" is too short to show anything: copy the whole sentence` };
  return { page: a.page, text: words(a.text, a.from, a.to) };
}

/** It stands at the beginning of the document, or in what the file says of itself. */
const printed = (word: string, where: readonly string[]) => !!fold(word).s && where.some(t => findQuote({ text: t.toLowerCase() }, word.toLowerCase()).length > 0);

export interface CheckWith { /** The pages parts of which AI was given, whole. */ pages: readonly Page[]; whole: boolean; /** Title and authors in the file's own properties. */ info?: readonly string[] }

/** One fact against its own sentences (null = none of them stands in the document: a card is kept for long, so that is left out). */
function checkFact(name: string, c: Claim, o: CheckWith, wrong: string[]): Item | null {
  const quotes: Quote[] = [], bad = (why: string) => { wrong.push(`${name}, "${c.say}": ${why}`); };
  for (const q of c.quotes) {
    const at = placeQuote(o.pages, q);
    if ("why" in at) bad(at.why); else if (!quotes.some(x => x.text === at.text)) quotes.push(at);
  }
  // (whether a sentence speaks of a limitation of this study is for AI to say; a list of phrases for it dropped right ones, user 12-29)
  if (!quotes.length) { bad("no quote of it stands in the document"); return null; }
  // A number that does not stand in them (often the condition, said in another sentence) is marked, the line stays (user 12-29)
  const got = withMarks(c.say, quotes, o.pages);
  if (got.missing.length) bad(`${got.missing.join(", ")} ${got.missing.length > 1 ? "do" : "does"} not stand in its quotes like that (same number, same unit): quote the sentence that has it too`);
  return { say: got.say, quotes };
}

/** Does this line of a card there is already still stand in its document? `own` = its sentences, `card` = all of the card's. */
export const stillHolds = (name: string, say: string, own: readonly Quote[], card: readonly Quote[], o: CheckWith): boolean => {
  const look = (l: readonly Quote[]) => (l.some(q => q.text) ? checkFact(name, { say: unmarked(say), quotes: l.filter(q => q.text) }, o, []) : null), theirs = look(own);
  // (a line that names no sentence of its own: any of the card's may be meant, so its numbers have to stand in them)
  return !!theirs || unmarked(look(card)?.say ?? "\n") === look(card)?.say;
};

/** The steps that hold; what came after one that does not, comes after the steps before that one. */
function checkFlow(steps: readonly Step[], o: CheckWith, wrong: string[]): FlowStep[] {
  const held = steps.map(s => checkFact("flow", s, o, wrong)), id = (x: string) => steps.findIndex(s => s.id === x);
  const before = (i: number, seen: Set<number> = new Set()): number[] => steps[i].after.map(id).filter(k => k >= 0 && k !== i && !seen.has(k)).flatMap(k => (held[k] ? [k] : before(k, new Set([...seen, i]))));
  const kept = steps.flatMap((_, i) => (held[i] ? [i] : []));
  const out = kept.map((i): FlowStep => ({ ...held[i]!, after: [...new Set(before(i).map(k => kept.indexOf(k)))].filter(k => k >= 0).sort((a, b) => a - b) }));
  return out.length >= 2 ? out : [];
}

/** The year its publisher printed beside the ©, where the first pages name none: one year, on several pages ("" = there is no such one). */
function yearOf(pages: readonly Page[]): string {
  const on = pages.flatMap(p => [...new Set([...p.text.matchAll(/(?:©|\(c\)|\bcopyright)\s*(?:©|\(c\))?\s*((?:19|20)\d\d)(?!\d)/gi)].map(m => m[1]))]);
  return on.length > 1 && new Set(on).size === 1 ? on[0] : "";
}

export function checkReply(r: Reply, o: CheckWith): Checked {
  const wrong: string[] = [], out = nothing(wrong), facts = (p: PartName | "data") => r[p].flatMap(c => checkFact(p, c, o, wrong) ?? []);
  for (const p of PARTS) {
    const held = facts(p), zh = held.some(f => /[\u3400-\u9fff]/.test(f.say));
    out[p] = { say: held.map((f, i) => (i < held.length - 1 ? f.say.replace(/[。.；;]$/, "") : f.say)).join(zh ? "；" : "; "), quotes: held.flatMap(f => f.quotes).filter((q, i, all) => all.findIndex(x => x.text === q.text) === i), ...(held.length > 1 ? { facts: held } : {}) };
  }
  // (a result to look up again has a number in it)
  out.data = facts("data").filter((d, i, all) => /\d/.test(d.say) && all.findIndex(x => x.say === d.say) === i);
  out.flow = checkFlow(r.flow, o, wrong);
  // (a word to search by is one the document has; how it is said in Chinese is AI's own)
  const all = o.pages.map(p => p.text.toLowerCase());
  out.keywords = r.keywords.filter(k => printed(k.word, all)).map(k => (k.zh && k.zh !== k.word && !/[\u3400-\u9fff]/.test(k.word) ? `${k.zh} ${k.word}` : k.word)).filter((k, i, l) => l.indexOf(k) === i);
  if (!r.finding.length) wrong.push("finding is empty");
  const front = [...o.pages.filter(p => p.n <= 2).map(p => p.text), ...(o.info ?? []).filter(Boolean)], there = (s: string) => (printed(s, front) ? s : "");
  return { ...out, topic: r.topic, title: there(r.title).replace(/\s*[-–—:]$/, ""), author: there(r.author), year: (/^(?:19|20)\d\d$/.test(r.year) && there(r.year)) || yearOf(o.pages), venue: there(r.venue) };
}
/** Asked twice: what held the first time stays, what holds now is added. */
export function better(a: Checked, b: Checked): Checked {
  const out = { ...b, title: a.title || b.title, author: a.author || b.author, year: a.year || b.year, venue: a.venue || b.venue, topic: a.topic || b.topic, data: a.data.length ? a.data : b.data, flow: a.flow.length ? a.flow : b.flow, keywords: a.keywords.length ? a.keywords : b.keywords };
  for (const p of PARTS) if (a[p].say) out[p] = a[p];
  return out;
}
