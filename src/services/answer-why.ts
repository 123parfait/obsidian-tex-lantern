// Why a number of an answer does not hold (0.5.5, user 12-27: 计算错误, 依据不足 and 语义不确定 are three things). "Does
// not match" is only said where the sentence or the sum that says otherwise can be shown; else it was just not found.
import { changedIn, type Replaced, replacedBy } from "../core/old-values";
import { type Num, numbersIn, sameNumber } from "../core/numbers";
import { oneKind } from "../core/owner";
import type { Why } from "../core/source";
import { unitOf } from "../core/units";
import { isTime, saidOf } from "../core/spans";
import { sentenceAt } from "../context/plain-note";
import type { Texts } from "./answer-texts";

const EACH = /每(?:一|个)?\s*[^\s\d，。；、,.;:：]|\/\s*(?:[A-Za-z]+|\p{Script=Han})|\b(?:per|each|every|an?)\s+[A-Za-z]+/giu;
const formOf = (w: string) => unitOf(w.replace(/^(?:每(?:一|个)?|\/|(?:per|each|every|an?)\s)\s*/i, ""));
/** Where the words stand that say so ("每周" of "每周用粉 165 g"): the ones nearest to the number. */
export function eachWord(src: string, n: Num, e: string): [number, number] | undefined {
  let best: [number, number] | undefined;
  for (const m of src.matchAll(EACH)) if (formOf(m[0]) === e && m.index < n.to + 12 && (!best || Math.abs(m.index - n.from) < Math.abs(best[0] - n.from))) best = [m.index, m.index + m[0].length];
  return best;
}
/** What the answer says a sum's result of though nothing in the sum does. */
export const oddEach = (n: Num, y: Num): string[] => (n.each ?? []).filter(e => !y.over?.includes(e));

/** The text says so much each day too, only another amount. */
export function eachSays(n: Num, each: readonly string[], texts: Texts): Why | undefined {
  for (const [at, t] of texts.plain.entries()) for (const x of numbersIn(t, { words: true })) {
    if (!oneKind(n, x) || sameNumber(n, x) || !x.each?.some(e => each.includes(e))) continue;
    return { is: "each", text: quoteAt(t, x), right: [x.text], at };
  }
  return undefined;
}
/** Then "每人" is how it was shared out, not a word of AI's. */
const SHARED = /分给|平分|均分|平摊|AA/;

/**
 * The sum is right (`y`), only "每周" is said of it and nothing in the sum is a week: the words to look at. "assumed" =
 * the answer says that it takes it so ("假设每周冲 5 天"). A `why`, or neither: no doubt, it is wrong. The text gives
 * another amount for each of them, or `quotes` have 5 人 and the sum does not.
 */
export function ofEach(src: string, n: Num, y: Num, used: readonly Num[], texts: Texts, quotes: readonly string[], ifs: readonly { text: string; nums: Num[] }[]): "assumed" | { words: [number, number]; why: Why } | { why?: Why } {
  const odd = oddEach(n, y), why = eachSays(n, odd, texts);
  if (why) return { why };
  if (odd.length && ifs.some(x => odd.every(e => eachWord(x.text, { ...n, from: 0, to: 0 }, e) || x.nums.some(z => z.unit === e)))) return "assumed";
  const unused = SHARED.test(quotes.join()) && numbersIn(quotes.join("\n"), { words: true }).some(x => odd.includes(x.unit ?? x.of ?? "")), words = odd.map(e => eachWord(src, n, e)).find(Boolean);
  if (!words || unused) return {};
  // "每周用粉 165 g" out of 33 g × 5 天: "这 5 天" is what it is of
  const says = src.slice(...words).trim(), time = used.map(x => (x.unit ? x : texts.find(x)?.num ?? x)).find(x => x.unit && isTime(x.unit) && !x.per), en = /^[a-z/]/i.test(says);
  return { words, why: { is: "span", text: "", says, ...(time && odd.some(isTime) && !says.startsWith("/") ? { right: [`${en ? "in these" : "这"} ${time.text}`] } : {}) } };
}
const quoteAt = (t: string, x: Num) => { const s = sentenceAt(t, x.from, x.to); return t.slice(s.from, s.to).trim(); };

/** Why `n` does not hold, where it can be shown. sums = what the sums AI wrote really come to. */
export function whyNot(src: string, n: Num, sums: readonly { shown: string; text: string }[], came: readonly Num[], texts: Texts): Why | undefined {
  const said = came.find(y => sameNumber(n, y) && saidOf(n, y) === "no");
  if (said) { const got = eachSays(n, n.each ?? [], texts); if (got) return got; }
  const sum = sums.find(s => { const r = numbersIn(s.text)[0]; return !!r && oneKind(r, n); });
  if (sum) return { is: "sum", text: sum.shown, right: [sum.text] };
  // The same digits with another unit of that kind: 120 V for 120 mV
  for (const [at, t] of texts.plain.entries()) { const x = numbersIn(t, { words: true }).find(y => y.value === n.value && !!y.unit && y.unit !== n.unit && !y.ratio && oneKind(y, n)); if (x) return { is: "unit", text: quoteAt(t, x), right: [x.text], at }; }
  return undefined;
}

const FIX = /更正|订正|勘误|纠正|\bcorrection\b/i;
/** Corrections the notes themselves say: "更正：样品 B 的电压改为 180 mV" further down. Only where that very word stands. */
export function correctedIn(texts: readonly string[]): (Replaced & { note: true })[] {
  return texts.flatMap(t => {
    if (!FIX.test(t) || t.length > 60_000) return [];
    const said = t.split("\n").flatMap(l => l.match(/[^。！？!?]+[。！？!?]?/g) ?? []).filter(s => /\d/.test(s));
    return changedIn(said).gone.filter(g => FIX.test(said[g.by])).map(g => ({ ...g, note: true as const }));
  });
}
export const correctedBy = (n: Num, around: string, list: readonly (Replaced & { note: true })[]) => (list.length ? replacedBy(n, around, list) : undefined);
