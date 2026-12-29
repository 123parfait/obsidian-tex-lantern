// A sentence with a source is not all true for that (0.5.5, user 12-27: "三只杯子，热电偶测温，每组重复 5 次" with "Each run
// was repeated five times with a thermocouple": nothing there says three cups). So each piece of a sentence is looked
// at by itself. Only what a program can tell is told (user 12-28: no lists of wordings): a number written in digits has
// to stand in a source, in digits or in words, Chinese or English. A number written in words in the sentence itself
// is not questioned: 三个参数 with three names in the source, 二次回归 and an invented 三只 look alike from here, and
// that is for the second look by AI (复核). A name without a source ("热电偶") cannot be told either. Pure.
import { chineseNumber } from "./chinese-number";
import { bareNumbers, type Num, numbersIn, sameNumber, turnedInto } from "./numbers";
import { UNIT, howMany, isCount } from "./units";

const ENGLISH = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty"];
const TIMES: Record<string, number> = { twice: 2, thrice: 3, double: 2, triplicate: 3, duplicate: 2, half: 0.5, thirty: 30, forty: 40, fifty: 50, sixty: 60, hundred: 100 };
const WORD = new RegExp(`\\b(${[...ENGLISH.slice(2), ...Object.keys(TIMES)].join("|")})\\b(?:[\\s-]+(${UNIT}))?`, "gi");
/** 三只, 两组: not 一只 (often no more than "a"), and not 第三组 (which one). 十分, 万一 and 三明治 are no numbers either. */
const HAN = /([两二三四五六七八九十百千]+)\s*(?:个)?([只组种次个份杯台块片张条根支轮批类例项篇位名套])/gu;

/** "13B", "330M", "20K": 13 billion. One letter with no space before it. */
const LETTER: Record<string, string> = { B: "billion", M: "million", K: "thousand", k: "thousand" };
const scaled = (text: string, n: Num): Num => {
  const by = n.unit ? undefined : /^[BMKk](?![A-Za-z\d])/.exec(text.slice(n.to, n.to + 2))?.[0];
  return by ? { ...n, to: n.to + 1, text: n.text + by, unit: LETTER[by] } : n;
};
/** Every number of a text, also in words. */
export function everyNumber(text: string): Num[] {
  const out = numbersIn(text, { words: true }), free = (from: number, to: number) => !out.some(n => from < n.to && n.from < to);
  for (const n of bareNumbers(text)) if (free(n.from, n.to)) out.push(scaled(text, n));
  for (const m of text.matchAll(HAN)) {
    const value = chineseNumber(m[1]), to = m.index + m[0].length;
    if (value !== undefined && free(m.index, to) && !/[第几十一]$/.test(text.slice(0, m.index))) out.push({ from: m.index, to, text: m[0], value, step: 1, of: m[2] });
  }
  for (const m of text.matchAll(WORD)) {
    const w = m[1].toLowerCase(), to = m.index + m[0].length, unit = m[2] ? numbersIn(`1 ${m[2]}`)[0]?.unit : undefined;
    if (free(m.index, to)) out.push({ from: m.index, to, text: m[0], value: TIMES[w] ?? ENGLISH.indexOf(w), step: 1, ...(unit ? { unit } : {}) });
  }
  return out.sort((a, b) => a.from - b.from);
}

/** "倍" is how "five times" is read: it may be 5 次 as well. */
const counted = (n: Num) => !n.ratio && (n.unit === undefined || (isCount(n.unit) && howMany(1, n.unit) === undefined));
/** "20K" with no space is 20 kelvin as well as 20,000: read so where 2 万 is looked for. */
const thousands = (x: Num): Num => (x.unit === "K" && /\dK$/.test(x.text) ? { ...x, unit: "thousand" } : x);
/** Does one of these say it? A count is compared by its value: what is counted is called otherwise in another language. */
export const standsIn = (n: Num, there: readonly Num[]): boolean => (howMany(1, n.unit) === undefined ? there : there.map(thousands)).some(x => (sameNumber(n, x) && (n.unit === undefined ? howMany(1, x.unit) === undefined : x.unit !== undefined || howMany(1, n.unit) !== undefined || n.unit === "年")) || turnedInto(n, x) || (counted(n) && counted(x) && n.value === x.value));

/** COVID-19, SARS-CoV-2: a number that is part of a name. It counts nothing: the name has to stand there, no matter in which sentence. */
const NAME = /[a-z]{2,}[a-z\d]*(?:-[a-z\d]+)*-\d+(?:[bmk](?![a-z\d]))?(?![\d.]*\s*%|[\d.])/gi;
/** The 3 of "GPT-3", the 7 of "LLaMA-7B": parts of names, no values. */
export const ofName = (text: string, n: Num) => (n.unit === undefined || howMany(1, n.unit) !== undefined) && /[A-Za-z][\w.]*-$/.test(text.slice(Math.max(0, n.from - 24), n.from));
/** Names with a digit in them ("T5-XXL", "SQuADv2.0", "CO₂", a rate "C/10"), and where one starts ("5 mm2" is an amount). */
const CODE = /[a-z][a-z\d]*(?:[-./][a-z\d]+)*/gi;
/** "8/6", "16/12": what a kind is called by, one name and not two amounts ("1/2 mL" is one). */
const pairsOf = (s: string) => [...s.matchAll(/(^|[^\d./])(\d{1,3}\/\d{1,3})(?![\d./]|\s*[a-zμµ%]{1,3}\b)/g)].map(m => ({ 0: m[2], index: m.index + m[1].length }));
const digits = (s: string) => s.replace(/[₀-₉]/g, c => String(c.charCodeAt(0) - 0x2080));
export const codesOf = (say: string) => [...digits(say).matchAll(CODE)].filter(m => /\d/.test(m[0]) && !/[\d/·^]\s*$|[\w\d]$/.test(say.slice(0, m.index)) && !new RegExp(`^(?:${UNIT})$`, "u").test(m[0]));
const joined = (s: string) => digits(s).replace(/[\s\u2010-\u2013-]/g, "").toLowerCase();
/** The name stands there, or its last part does in a list of its kind: "LLaMA-7B/13B" has LLaMA-13B. */
function codeStands(code: string, sources: readonly string[]): boolean {
  if (sources.some(s => joined(s).includes(joined(code)))) return true;
  const [, head, tail] = /^(.+)-([a-z\d.]+)$/i.exec(code) ?? [], safe = (s: string) => s.replace(/\./g, "\\.");
  return !!tail && sources.some(s => new RegExp(`\\b${safe(head)}-[\\w.]+(?:\\s*(?:/|,|、|and|or|和)\\s*[\\w.-]+)*?\\s*(?:/|,|、|and|or|和)\\s*(?:and\\s+|or\\s+)?-?${safe(tail)}\\b`, "i").test(digits(s)));
}
const plain = (s: string) => s.replace(/[\u2010-\u2013]/g, "-").replace(/-\s+/g, "-").toLowerCase();
const ORDINALS = ["", "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"];
/** 第二年 is not two years: it is "the second year". */
function whichOne(say: string, n: Num, sources: readonly string[]): boolean {
  if (!/第\s*$/.test(say.slice(0, n.from)) || !Number.isInteger(n.value) || n.value < 1) return false;
  const word = ORDINALS[n.value], said = new RegExp(`\\b(?:${word ? word + "|" : ""}${n.value}(?:st|nd|rd|th))\\b`, "i");
  return sources.some(s => said.test(s));
}

/** 数十亿 is "billions": how large, no number of its own. Said by the same word in Chinese, by its own one in English. */
const LARGE = /[数几上]\s*([十百千万亿]+)/g;
const IN_ENGLISH: Record<string, string> = { "十": "tens|dozens", "百": "hundreds", "千": "thousands", "万": "tens of thousands", "十万": "hundreds of thousands", "百万": "millions", "千万": "tens of millions", "亿": "hundreds of millions", "十亿": "billions", "百亿": "tens of billions", "千亿": "hundreds of billions", "万亿": "trillions" };
const largeAt = (say: string, n: Num) => [...say.matchAll(LARGE)].find(x => n.from < x.index + x[0].length && x.index <= n.from);
function howLarge(say: string, n: Num, sources: readonly string[]): boolean {
  const m = largeAt(say, n), en = m && IN_ENGLISH[m[1]];
  if (!m) return false;
  return sources.some(s => s.includes(m[0].replace(/\s/g, "")) || (!!en && [...s.matchAll(new RegExp(`\\b(?:${en})\\b(?! of (?:thousands|millions|billions|trillions))`, "gi"))].some(x => !/\b(?:tens|hundreds|thousands) of\s*$/i.test(s.slice(0, x.index)))));
}

/** "每增 1 h" with "each hour increment": one of a unit is said by naming the unit, with no number before it. */
function oneOf(n: Num, sources: readonly string[]): boolean {
  if (n.value !== 1 || !n.unit || n.ratio) return false;
  const own = n.text.replace(/^[\d.\s]+/, ""), han = /^\p{Script=Han}+$/u.test(own);
  return sources.some(s => (han && s.includes(own)) || [...s.matchAll(/[A-Za-zμµ°]+/g)].some(m => !/\d\s*$/.test(s.slice(0, m.index)) && numbersIn(`1 ${m[0]}`)[0]?.unit === n.unit));
}
/** What is checked of the sentence itself: a number in digits, and how large (数十亿 has one word for it in English). */
const told = (say: string, n: Num) => /\d/.test(n.text) || !!largeAt(say, n);

/** A piece of a sentence, with the numbers in it no source says. */
export interface Fact { text: string; from: number; to: number; missing: string[]; /** The same with the place each ends at in the sentence. */ gaps: Gap[] }
export interface Gap { text: string; to: number; /** None = a name with a digit in it. */ n?: Num }
/** The pieces of `say`, each looked at by itself. `sources` = the sentences quoted for it, `whole` = the text they come from (names). */
export function factsOf(say: string, sources: readonly string[], whole: readonly string[] = []): Fact[] {
  const there = sources.flatMap(s => everyNumber(s).filter(n => !ofName(s, n))), all = [...sources, ...whole], pairs = pairsOf(say), codes = [...codesOf(say), ...pairs], lost = codes.filter(m => (pairs.includes(m) ? !all.some(t => pairsOf(t).some(x => x[0] === m[0])) : !codeStands(m[0], all))), nums = everyNumber(say).filter(n => !n.part && told(say, n)), names = [...say.matchAll(NAME)], texts = names.length ? all.map(plain) : [], out: Fact[] = [];
  const inName = (n: Num) => names.some(m => n.from >= m.index && n.to <= m.index + m[0].length && texts.some(t => t.includes(plain(m[0]))));
  let from = 0;
  for (const m of [...say.matchAll(/[，,；;。！？!?\n]|\.(?=\s|$)/g), { index: say.length, 0: "" }]) {
    if (nums.some(n => n.from < m.index && m.index < n.to)) continue; // 1,200
    const to = m.index + m[0].length;
    if (say.slice(from, to).trim()) {
      const start = from, gaps: Gap[] = [...nums.filter(n => n.from >= start && n.to <= to && !standsIn(n, there) && !inName(n) && !whichOne(say, n, sources) && !codes.some(m => n.from >= m.index && n.to <= m.index + m[0].length) && !howLarge(say, n, sources) && !oneOf(n, sources)).map(n => ({ text: n.text, to: n.to, n })), ...lost.filter(m => m.index >= start && m.index < to).map(m => ({ text: m[0], to: m.index + m[0].length }))];
      out.push({ text: say.slice(from, to), from, to, missing: gaps.map(g => g.text), gaps });
    }
    from = to;
  }
  return out;
}
