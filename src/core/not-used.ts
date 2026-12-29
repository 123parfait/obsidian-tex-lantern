// A value you gave with the question that the answer does not have, while it gives another one for the same thing (0.5.5,
// user 12-28: "标准差 0.72" was asked for, the answer had the right 0.27 and not a word about it). Only told, never put
// right: which of the two holds is yours to say. Where it is not sure that both are of one thing, nothing is said. Pure.
import { type Num, sameNumber, turnedInto } from "./numbers";
import { numbersOf, pairIn, saidIn, sentences } from "./old-values";
import { type Names, namesOf, sameThing, wordsBefore } from "./value-names";

const SPREAD = /标准(?:偏)?差|误差|\b(?:SD|std|standard deviation|error)\b|±\s*$/i;
/** A limit, not a value to be written. */
const LIMIT = /超过|不到|低于|高于|大于|小于|至少|最多|不足|多于|少于|以内|以上|以下|[<>≤≥]|\b(?:below|above|over|under|than|at least|at most|within)\b/i;
interface Value { text: string; num: Num; of: Names; spread: boolean }

function valuesIn(text: string, given: boolean): Value[] {
  return sentences(text).flatMap(({ s: whole }) => {
    const s = given ? saidIn(whole) : whole, nums = numbersOf(s), pair = given ? pairIn(s, nums) : undefined;
    return nums.flatMap((num, i) => {
      if (pair && num.from === pair[0].from) return []; // ("90 改成 85": the 90 is not wanted)
      const words = wordsBefore(s, num.from, nums[i - 1]?.to);
      if (given && LIMIT.test(words + s.slice(num.to, num.to + 3))) return [];
      return [{ text: s.slice(num.from, num.to).trim(), num, of: namesOf(words), spread: !!num.spread || SPREAD.test(words) }];
    });
  });
}
const equal = (a: Num, b: Num) => (a.unit !== undefined && b.unit !== undefined ? sameNumber(a, b) || turnedInto(a, b) : a.value === b.value);

/** The values of `asked` that are not in `answer`, each with the one that stands there instead. */
export function notUsed(asked: string, answer: string): { said: string; now: string }[] {
  const there = valuesIn(answer, false), given = valuesIn(asked, true);
  return given.flatMap(g => {
    if (there.some(x => equal(x.num, g.num))) return [];
    const like = there.filter(x => x.spread === g.spread && (x.num.unit === g.num.unit || (g.spread && (x.num.unit === undefined || g.num.unit === undefined))) && !given.some(y => equal(y.num, x.num))
      && (g.spread ? sameThing(g.of, x.of) !== "other" || !x.of.runs.length : g.of.runs.length > 0 && sameThing(g.of, x.of) === "same"));
    return like.length && like.every(x => equal(x.num, like[0].num)) ? [{ said: g.text, now: like[0].text }] : [];
  });
}
