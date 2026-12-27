// What of an answer goes into a note (0.5.3, the user's bottom line of 12-24): a number the plugin found nowhere is
// never written there as if it were true. It goes in as "[数字待查]", whatever way the answer takes: Tab, the button,
// sentences picked one by one, a copy, a discussion saved as a note. The discussion itself keeps the answer as it
// came, with those numbers marked. No Obsidian and no editor here.
import { type Num, numbersIn } from "../core/numbers";
import type { Mark } from "../core/source";
import { T } from "../i18n";

/** What is needed of a round. */
export interface Compared { answer: string; marks?: readonly Mark[] }

/** What stands in the note for such a number. */
export const checkMe = () => T("[数字待查]", "[number?]");

const marked = (r: Compared, is: string) => (r.marks ?? []).filter(m => m.is === is && m.from >= 0 && m.to <= r.answer.length && m.from < m.to);
const missing = (r: Compared) => marked(r, "number");

export interface NumberAt { text: string; /** Which of the same ones in the answer (0 = the first). */ nth: number; mark: Mark }
function spotsOf(r: Compared, marks: readonly Mark[]): NumberAt[] {
  return marks.map(mark => {
    const text = r.answer.slice(mark.from, mark.to);
    let nth = 0;
    for (let i = r.answer.indexOf(text); i >= 0 && i < mark.from; i = r.answer.indexOf(text, i + 1)) nth++;
    return { text, nth, mark };
  });
}

/** The numbers of an answer that were found nowhere, as they stand in it. */
export const badNumbers = (r: Compared): NumberAt[] => spotsOf(r, missing(r));
/** Numbers a rewrite brought into your own text ("new"), or gave the unit you named ("unit"): they go in as they are, you see every change. */
export const ownNumbers = (r: Compared, is: "new" | "unit"): NumberAt[] => spotsOf(r, marked(r, is));
/** Those that are not in what AI quoted for them, but somewhere else (user 12-26). They go in as they are, after you were told (services/fresh-gate.ts). `text` = only those in this part of it. */
export function otherNumbers(r: Compared, text?: string): NumberAt[] {
  const list = spotsOf(r, marked(r, "other")), part = text?.trim();
  if (!list.length || !part || part === r.answer.trim()) return list;
  const has = numbersIn(part), all = numbersIn(r.answer);
  return list.filter(x => part.includes(x.text) || all.some(n => n.from === x.mark.from && has.some(y => same(n, y))));
}

const same = (a: Num, b: Num) => a.value === b.value && a.unit === b.unit && a.ratio === b.ratio;

/** `text` (the answer, a part of it, or what you made of it) as it goes into a note. */
export function forNote(text: string, r: Compared): string {
  const bad = missing(r);
  if (!bad.length) return text;
  // The whole answer: exactly the numbers that were marked
  if (text.trim() === r.answer.trim()) { const by = text.indexOf(text.trim()) - r.answer.indexOf(r.answer.trim()); return write(text, bad.map(m => [m.from + by, m.to + by])); }
  // A part of it, or edited by you: the same number with the same unit, wherever it stands in there
  const all = numbersIn(r.answer), nums = bad.flatMap(m => all.filter(n => n.from === m.from));
  const spots = numbersIn(text).filter(n => nums.some(b => same(n, b))).map(n => [n.from, n.to]);
  // One cell or row of a table, taken without the head that names its unit
  for (const m of bad) {
    const word = r.answer.slice(m.from, m.to);
    if (!/^[-−–]?[\d.,，]+$/.test(word)) continue;
    if (text.trim() === word) spots.push([text.indexOf(word), text.indexOf(word) + word.length]);
    for (let i = text.indexOf(word); i >= 0; i = text.indexOf(word, i + 1)) if (/\|\s*$/.test(text.slice(0, i)) && /^\s*\|/.test(text.slice(i + word.length))) spots.push([i, i + word.length]);
  }
  return write(text, spots);
}

/** An answer as it stands in a note once it was put in whole. */
export const asPut = (r: Compared): string => forNote(r.answer, r).trim();

function write(text: string, spots: number[][]): string {
  let out = text, last = Infinity;
  for (const [from, to] of [...spots].sort((a, b) => b[0] - a[0])) {
    if (to > last || from < 0) continue; // (found twice)
    last = from;
    const line = out.slice(out.lastIndexOf("\n", from - 1) + 1, from), math = (line.match(/(?:^|[^\\])\$/g) ?? []).length % 2 === 1;
    // "[数字待查](…)" would be a link, and "[数字待查]:" at the start of a line would not show at all
    out = out.slice(0, from) + (math ? `\\text{${checkMe()}}` : checkMe() + (/[([:]/.test(out[to] ?? "") ? " " : "")) + out.slice(to);
  }
  return out;
}
