// A number in a line of a card that its own quoted sentences do not have (user 12-29: the line stays, only the number is
// marked; before, 30 right lines of 144 were thrown away for it). The plugin only says where the number stands, never
// what it means there: 「6 A/mm²〔第 3 页〕」 = on that page of the document, not in this line's sentences; 「〔待查〕」 =
// nowhere in what was read. Plain text, so it is there without the plugin too. Pure.
import { type Gap, everyNumber, factsOf, standsIn } from "../core/facts";
import { type Num, bareNumbers } from "../core/numbers";
import { isCount } from "../core/units";
import type { Page } from "./pdf-text";

const MARKS = /〔(?:待查|unverified|第 \d+ 页|p\. \d+)〕/g;
/** A line without such marks: what it says. */
export const unmarked = (say: string): string => say.replace(MARKS, "");
/** …as AI gets it: the pages are for your eyes, a 〔待查〕 number is no basis for anything (core/unchecked.ts). */
export const forAi = (say: string): string => say.replace(MARKS, m => (/\d/.test(m) ? "" : m));
export const isMarked = (say: string): boolean => say.search(MARKS) >= 0;

/** Its digits stand there with no unit beside them, as in a table: told only of a number nobody meets by chance. */
const bare = (n: Num, text: string) => (n.value >= 100 || !Number.isInteger(n.value)) && bareNumbers(text).some(x => x.value === n.value);
/** The page nearest to the ones quoted that has it (0 = none). How many of something there were is a small number that stands everywhere: only looked for on the quoted pages. */
function pageWith(say: string, g: Gap, pages: readonly Page[], quoted: readonly number[]): number {
  const n = g.n, small = !!n && (!n.unit || isCount(n.unit)), far = (p: Page) => Math.min(...quoted.map(q => Math.abs(q - p.n)));
  const has = (p: Page) => (!n ? false : small ? n.value >= 10 && quoted.includes(p.n) && standsIn(n, everyNumber(p.text)) : factsOf(say, [p.text]).every(f => !f.gaps.some(x => x.to === g.to)) || bare(n, p.text));
  return pages.filter(has).sort((a, b) => far(a) - far(b))[0]?.n ?? 0;
}

/** `say` with its marks, and the numbers that got one. `quotes` = its own sentences, `pages` = all that was read. */
export function withMarks(say: string, quotes: readonly { page: number; text: string }[], pages: readonly Page[]): { say: string; missing: string[] } {
  const gaps = factsOf(say, quotes.map(q => q.text), pages.map(p => p.text)).flatMap(f => f.gaps).sort((a, b) => b.to - a.to), zh = /[\u3400-\u9fff]/.test(say), at = quotes.map(q => q.page);
  let out = say;
  for (const g of gaps) { const n = pageWith(say, g, pages, at); out = `${out.slice(0, g.to)}〔${n ? (zh ? `第 ${n} 页` : `p. ${n}`) : zh ? "待查" : "unverified"}〕${out.slice(g.to)}`; }
  return { say: out, missing: gaps.map(g => g.text).reverse() };
}
