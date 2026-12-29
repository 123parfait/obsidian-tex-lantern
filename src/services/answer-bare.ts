// Numbers of an answer that no unit follows ("the score is 0.92"): they have to stand somewhere too (0.5.5, user
// 12-29: an invented one passed unmarked). Only that is looked at: does it stand in a text that went along, in your own
// words, or in a sum? Whose number it is, is for AI to say. Not looked at: names (GPT-3, 「T5-XXL」), formulas, code,
// links, numbers of headings, lists and references, how many
// there are (answer-counts.ts), and whole numbers under ten, which stand everywhere. Pure.
import { codesOf, everyNumber, ofName } from "../core/facts";
import { type Num, bareNumbers, numbersIn, sameNumber } from "../core/numbers";
import { bare, blank } from "../core/un-tex";
import { countsIn } from "./answer-counts";
import { easyBare } from "./answer-ease";
import type { Texts } from "./answer-texts";

/** Those of one sentence, each once, the longest way to read it ("14,000", not 14 and 000). */
export function bareOnes(src: string): Num[] {
  if (/^\s*#/.test(src)) return [];
  const t = bare(src).replace(/!?\[\[[^\]\n]*\]\]|\[[\d\s,，–-]+\]|\$[^$\n]+\$/g, blank).replace(/\[[^\]\n]*\](?=\s*(?:\(|$))/g, blank), said = numbersIn(src, { words: true }), codes = codesOf(t), counts = countsIn(t), out: Num[] = [];
  const free = (n: Num) => ![...said, ...counts, ...out].some(x => x.from < n.to && n.from < x.to) && !codes.some(m => m.index < n.to && n.from < m.index + m[0].length);
  for (const n of bareNumbers(t)) if (n.unit === undefined && free(n) && !(Number.isInteger(n.value) && Math.abs(n.value) < 10) && !ofName(t, n) && !/第\s*$/.test(t.slice(0, n.from))) out.push({ ...n, text: src.slice(n.from, n.to) });
  return out;
}

/** Which of them stand nowhere. `came` = what the sums of the answer come to and use, `quotes` = the sentences AI quoted here. */
export function nowhere(src: string, texts: Texts, came: readonly Num[], quotes: readonly string[]): Num[] {
  return bareOnes(src).filter(n => !(texts.find(n) || texts.yours(n) || texts.named(n, src) || came.some(x => sameNumber(n, x)) || easyBare(src, n, quotes)
    || texts.plain.some(t => everyNumber(t).some(x => sameNumber(n, x)))));
}
