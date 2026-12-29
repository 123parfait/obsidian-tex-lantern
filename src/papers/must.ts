// Sentences a card should not miss, found on this computer before AI is asked (0.5.5, user 12-28: three readings of one
// paper gave three, two and one of its limitations): those that speak of a limitation, and the results with numbers in
// the abstract and conclusion. AI is shown them and says which of them count (user 12-29: the plugin finds places, AI
// judges what they mean); what it writes is checked like everything else. An abstract often gives a result without its
// condition ("30% faster", and not at which pressure): where the same number stands in the results goes along with it, so
// AI can take the condition from there. Pure.
import { everyNumber } from "../core/facts";
import { type Num, numbersIn, sameNumber } from "../core/numbers";
import { isCount } from "../core/units";
import { type Page, REFS } from "./pdf-text";
import { LIMIT } from "./sections";

export interface Must { page: number; text: string; /** Where the same number stands in the results, with the sentence before it. */ body?: Must[] }
const LIMITS = 6, RESULTS = 4, LONGEST = 400;
/** So many places for one result; a number that stands in more sentences than this names no place. */
const BODY = 2, EVERYWHERE = 8;
/** Whole sentences; a number of a reference may stand right after the full stop. */
const sentences = (s: string) => s.replace(/([A-Za-z])-\n([a-z])/g, "$1$2").replace(/\s+/g, " ").match(/\S[\s\S]*?(?:[。！？]|[.!?](?=(?:\d+(?:[,–-]\d+)*)?\s+[A-Z(“"]|\s*$)|$)/g)?.map(x => x.trim()).filter(x => x.length > 25 && x.length <= LONGEST) ?? [];
/** "5.", "5.1 |", "VIII.": what may stand before a heading. In small capitals its first letter may stand apart: "C ONCLUSION". */
const NO = String.raw`(?:(?:\d+(?:\.\d+)*|[IVX]{1,6}\b)\.?\s*[|]?\s*)?`;
const HEAD = new RegExp(String.raw`^[ \t]*${NO}(a\s*b\s*s\s*t\s*r\s*a\s*c\s*t|c ?onclu(?:sions?|ding remarks)|摘\s*要|结\s*论|总\s*结)[ \t]*[.:：|—–]?`, "gim");
/** A result: a number with a unit, or a mean with its spread. */
const isResult = (s: string) => /±\s*\d/.test(s) || everyNumber(s).some(n => n.unit !== undefined);
/** Of an abstract in parts what came out, and no line that comes after it. */
const NEXT = new RegExp(String.raw`^[ \t]*(?:key\s*words?|index terms|关键词|引\s*言|${NO}(?:i ?ntroduction|r ?eferences|a ?cknowledge?ments?)|参\s*考\s*文\s*献)`, "im");
const outcome = (s: string) => { const end = s.search(NEXT), t = end > 0 ? s.slice(0, end) : s, from = t.search(/\bresults?\s*[:：]|结果\s*[:：]/i); return from > 0 ? t.slice(from) : t; };

/** The numbers along the axes of a figure, a row of a table: no sentence. */
const reads = (s: string) => (s.match(/\d+/g) ?? []).length * 12 < s.length;
interface Line extends Must { before: string; nums: Num[] }
const measured = (s: string) => numbersIn(s, { words: true }).filter(n => n.unit && !isCount(n.unit) && !n.ratio);
/** Where the numbers of a result of the abstract stand in the text itself: the places that have most of them first. */
function inBody(m: Must, own: readonly Line[]): Must[] {
  const nums = measured(m.text).filter(n => { const k = own.filter(l => l.nums.some(y => sameNumber(n, y))).length; return k > 0 && k <= EVERYWHERE; });
  const has = (l: Line) => nums.filter(n => l.nums.some(y => sameNumber(n, y))).length;
  return own.map(l => ({ l, n: has(l) })).filter(x => x.n).sort((a, b) => b.n - a.n).slice(0, BODY).map(({ l }) => ({ page: l.page, text: l.before && l.before.length + l.text.length <= LONGEST ? `${l.before} ${l.text}` : l.text }));
}

export function mustHave(pages: readonly Page[]): { limits: Must[]; data: Must[] } {
  const limits: Must[] = [], data: Must[] = [], add = (to: Must[], m: Must, most: number) => { if (to.length < most && !to.some(x => x.text === m.text)) to.push(m); };
  // (the titles in its list of references are none of its own words)
  const own: Line[] = [], said: string[] = [], last = pages[pages.length - 1]?.n ?? 0, refs = pages.findIndex((p, i) => i >= pages.length * 0.3 && REFS.test(p.text));
  for (const [i, p] of pages.entries()) {
    const text = refs < 0 || i < refs ? p.text : i === refs ? p.text.slice(0, p.text.search(REFS)) : "";
    sentences(text).forEach((x, k, all) => own.push({ page: p.n, text: x, before: reads(all[k - 1] ?? "") ? all[k - 1] ?? "" : "", nums: measured(x) }));
    for (const x of sentences(text)) if ((p.n > 1 || last < 3) && x.search(LIMIT) >= 0) add(limits, { page: p.n, text: x }, Infinity);
    for (const m of p.text.matchAll(HEAD)) { // (so many of each: the abstract alone would fill the list)
      const most = data.length + RESULTS;
      const part = p.text.slice(m.index + m[0].length).slice(0, 2200), next = part.search(NEXT);
      said.push(...sentences(next > 0 ? part.slice(0, next) : part));
      for (const text of sentences(outcome(part))) if (isResult(text) && data.length < 2 * RESULTS) add(data, { page: p.n, text }, most);
    }
  }
  const body = own.filter(l => l.nums.length && reads(l.text) && !said.some(s => l.text.includes(s) || s.includes(l.text)));
  return { limits: limits.slice(-LIMITS), data: data.map(m => { const at = inBody(m, body); return at.length ? { ...m, body: at } : m; }) }; // (its own stand near its end)
}
