// What of an answer goes into a note (0.5.3, the user's bottom line of 12-24): a number the plugin found nowhere, or
// not where AI said, is never written there as if it were true. It keeps its place, with "〔待查〕" right after it (user
// 12-27: "21%〔待查〕"; before 0.5.5 it became "[数字待查]"), whatever way the answer takes: Tab, the button, sentences
// picked one by one, a copy, a discussion saved as a note. The discussion itself keeps the answer as it came, with
// those numbers marked. A drawing (0.5.5) stays whole: a line right under it says which of its numbers. No Obsidian and no editor here.
import { numbersInDrawings, withoutDrawings } from "../core/drawing-numbers";
import { type Num, numbersIn } from "../core/numbers";
import { type Review, reviewOf } from "../core/review";
import type { Mark } from "../core/source";
import { uncheckedAt } from "../core/unchecked";
import { T } from "../i18n";

/** What is needed of a round. */
export interface Compared { answer: string; marks?: readonly Mark[]; review?: Review }

/** 「使用修改建议」: the statements of an answer that go into the note as the second look suggested (only where you chose so). */
const fixesOf = (r: Compared): Spot[] => (reviewOf(r.answer, r.review)?.items ?? []).flatMap(i => (i.did === "fix" && i.fix && i.to <= r.answer.length ? [{ from: i.from, to: i.to, use: i.fix }] : []));

/** What stands in the note after such a number (core/unchecked.ts knows it again). */
export const checkMe = () => T("〔待查〕", "〔unverified〕");

const marked = (r: Compared, is: string) => (r.marks ?? []).filter(m => m.is === is && m.from >= 0 && m.to <= r.answer.length && m.from < m.to);
const missing = (r: Compared) => [...marked(r, "number"), ...marked(r, "other")];

export interface NumberAt { text: string; /** Which of the same ones in the answer (0 = the first). */ nth: number; mark: Mark; /** In a drawing. */ drawn?: true }
function spotsOf(r: Compared, marks: readonly Mark[]): NumberAt[] {
  const shown = withoutDrawings(r.answer);
  return marks.map(mark => {
    const text = r.answer.slice(mark.from, mark.to);
    if (shown.slice(mark.from, mark.to) !== text) return { text, nth: 0, mark, drawn: true as const };
    let nth = 0;
    for (let i = shown.indexOf(text); i >= 0 && i < mark.from; i = shown.indexOf(text, i + 1)) nth++;
    return { text, nth, mark };
  });
}

/** The numbers of an answer that were found nowhere, as they stand in it. */
export const badNumbers = (r: Compared): NumberAt[] => spotsOf(r, marked(r, "number"));
/** Words marked for something else ("soft", "half"), and numbers a rewrite brought into your own text ("new"), or gave the unit you named ("unit"): they go in as they are, you see every change. */
export const ownNumbers = (r: Compared, is: "new" | "unit" | "soft" | "half"): NumberAt[] => spotsOf(r, marked(r, is));
/** Those that are not in what AI quoted for them, or belong to something else (user 12-26). */
export const otherNumbers = (r: Compared): NumberAt[] => spotsOf(r, marked(r, "other"));

const same = (a: Num, b: Num) => a.value === b.value && a.unit === b.unit && a.ratio === b.ratio;

/** A place in a text: what goes there instead, or (none) 〔待查〕 right after it. */
interface Spot { from: number; to: number; use?: string }

/** `text` (the answer, a part of it, or what you made of it) as it goes into a note. */
export function forNote(text: string, r: Compared): string {
  // A statement that goes in as suggested is written anew: what was marked inside it is not in the note
  const fixes = fixesOf(r), free = (m: Mark) => !fixes.some(f => f.from < m.to && m.from < f.to);
  const bad = missing(r).filter(m => !m.use && free(m)), own = (r.marks ?? []).filter(m => m.use && m.from >= 0 && m.to <= r.answer.length && free(m));
  if (!bad.length && !own.length && !fixes.length) return text;
  // The whole answer, or a part that stands in it once: exactly the places that were marked
  const part = text.trim(), at = part ? r.answer.indexOf(part) : -1;
  if (at >= 0 && (part === r.answer.trim() || (part.length > 1 && r.answer.indexOf(part, at + 1) < 0 && !cutsNumber(r.answer, at, at + part.length)))) {
    const by = text.indexOf(part) - at;
    return write(text, [...bad, ...own, ...fixes].filter(m => m.from >= at && m.to <= at + part.length).map(m => ({ from: m.from + by, to: m.to + by, ...(m.use ? { use: m.use } : {}) })));
  }
  // Edited by you, or without its marks: the same number with the same unit, wherever it stands in there
  const all = [...numbersIn(r.answer), ...numbersInDrawings(r.answer)], nums = [...bad, ...own].flatMap(m => all.filter(n => n.from === m.from).map(n => ({ n, use: m.use })));
  const spots: Spot[] = [...numbersIn(text), ...numbersInDrawings(text)].flatMap(n => { const b = nums.find(x => same(n, x.n)); return b ? [{ from: n.from, to: n.to, ...(b.use ? { use: b.use } : {}) }] : []; });
  // …and a statement that goes in as suggested, where it still stands there as AI wrote it
  for (const f of fixes) { const was = r.answer.slice(f.from, f.to), i = text.indexOf(was); if (i >= 0 && text.indexOf(was, i + 1) < 0) { for (let k = spots.length - 1; k >= 0; k--) if (spots[k].from < i + was.length && i < spots[k].to) spots.splice(k, 1); spots.push({ from: i, to: i + was.length, use: f.use }); } }
  // One cell or row of a table, taken without the head that names its unit
  for (const m of [...bad, ...own]) {
    const word = r.answer.slice(m.from, m.to), use = m.use ? { use: m.use } : {};
    if (!/^[-−–]?[\d.,，]+$/.test(word)) continue;
    if (part === word) spots.push({ from: text.indexOf(word), to: text.indexOf(word) + word.length, ...use });
    for (let i = text.indexOf(word); i >= 0; i = text.indexOf(word, i + 1)) if (/\|\s*$/.test(text.slice(0, i)) && /^\s*\|/.test(text.slice(i + word.length))) spots.push({ from: i, to: i + word.length, ...use });
  }
  return write(text, spots);
}
/** "8.9%" picked out of "18.9%" is not that number. */
const cutsNumber = (all: string, from: number, to: number) => /[\d.]$/.test(all.slice(0, from)) && /\d/.test(all[from]) || /\d$/.test(all.slice(from, to)) && /^[\d.]*\d/.test(all.slice(to));

/** An answer as it stands in a note once it was put in whole. */
export const asPut = (r: Compared): string => forNote(r.answer, r).trim();

/** …and as it really went in: a table or a rewrite you took only a part of. */
export const stood = (r: Compared & { put?: string }): string => r.put ?? asPut(r);

/** 「〔待查〕 图里的 45、60 没有找到出处」: the line under a drawing that is made of such numbers. */
const underDrawing = (nums: readonly string[]) => checkMe() + " " + T(`图里的 ${nums.join("、")} 没有找到出处`, `no source found for ${nums.join(", ")} in this drawing`);
const UNDER = /\n\n((?:〔(?:待查|unverified)〕|\[(?:数字待查|number\?)\]) (?:图里的|no source found for) [^\n]*)\s*$/;
/** How long such a line is right after a drawing in a note (0 = none there): a new version brings its own. */
export const underAfter = (after: string) => /^\n\n(?:〔(?:待查|unverified)〕|\[(?:数字待查|number\?)\]) (?:图里的|no source found for) [^\n]*/.exec(after)?.[0].length ?? 0;
/** Such a line at the end of an answer, apart from it. */
export function splitUnder(text: string): { text: string; under?: string } {
  const m = UNDER.exec(text);
  return m ? { text: text.slice(0, m.index), under: m[1] } : { text };
}

/** Places a number may stand in where something put right behind it would break the link, or be copied with the code. */
const CLOSED = /`[^`\n]*`|!?\[\[[^\]\n]*\]\]|\]\([^)\n]*\)|<[^>\n]*>/g;

function write(text: string, spots: readonly Spot[]): string {
  const drawn = numbersInDrawings(text), under = new Map<number, string[]>(), closed = [...text.matchAll(CLOSED)].map(m => [m.index, m.index + m[0].length]), edits: { from: number; to: number; put: string }[] = [], seen = new Set<string>();
  for (const { from, to, use } of [...spots].sort((a, b) => a.from - b.from)) {
    if (from < 0 || seen.has(`${from}:${to}`)) continue; // (found twice)
    seen.add(`${from}:${to}`);
    if (use) { edits.push({ from, to, put: use }); continue; }
    const d = drawn.find(n => n.from <= from && to <= n.to);
    if (d) { const l = under.get(d.end) ?? []; if (!l.includes(d.text)) l.push(d.text); under.set(d.end, l); continue; }
    const at = closed.find(([a, b]) => a < from && to < b)?.[1] ?? to;
    if (uncheckedAt(text, at) || edits.some(e => e.from === at && e.to === at)) continue; // (AI copied it along with the number)
    const line = text.slice(text.lastIndexOf("\n", at - 1) + 1, at), math = (line.match(/(?:^|[^\\])\$/g) ?? []).length % 2 === 1;
    edits.push({ from: at, to: at, put: math ? `\\text{${checkMe()}}` : checkMe() });
  }
  for (const [at, nums] of under) edits.push({ from: at, to: at, put: "\n\n" + underDrawing(nums) + (/^\n(?!\n)/.test(text.slice(at)) ? "\n" : "") });
  // The last first, so that the places before stay right
  return edits.sort((a, b) => b.from - a.from || b.to - a.to).reduce((s, e) => s.slice(0, e.from) + e.put + s.slice(e.to), text);
}
