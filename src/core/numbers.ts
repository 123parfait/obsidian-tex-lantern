// The numbers in a text that say something measured or counted: a number with a unit ("20.1 %", "3–5 分钟", "1:15"),
// and the numbers in the cells of a table. Used to compare what AI wrote with the text it was sent: the same value
// and the same unit, never rounded for it (core/quote-check.ts finds sentences, this finds numbers). Left alone: code,
// formulas on their own lines, numbers of lists and headings ("第 3 步"), and names like "M20". Pure.
import { chineseNumber } from "./chinese-number";
import { amountsIn, halvesIn } from "./compound";
import { cellsOf } from "./table-cells";
import { bare, blank, braces, closed, letters, thousands, unTex } from "./un-tex";
import { UNIT, convert, eachOf, eachTime, howMany, isRate, powers, sameUnit, unitOf, withEach, writtenOf } from "./units";

/** A number as it stands in a text. */
export interface Num {
  from: number;
  to: number;
  /** As written, with its unit. */
  text: string;
  value: number;
  /** What its last digit counts (20.1 → 0.1): how finely it was given. */
  step: number;
  /** A ratio or a time ("1:15"): compared as it is written. */
  ratio?: string;
  /** Its unit in one form ("min" for 分钟, minutes, min); undefined = none (a bare number in a table cell). */
  unit?: string;
  /** In what time, where the words around it say so ("每秒 50 转" → "s"); with "/" in its unit it is there. */
  per?: string;
  /** All it is said of, times and people too ("每人每天 2 L" → 人, d): only for sums (core/spans.ts). */
  each?: string[];
  /** "一袋 500 g" → 袋: of one bag, if it is bags that are counted. */
  ones?: string[];
  /** A number with no unit: the word after it, how many of what ("3 袋" → 袋). */
  of?: string;
  /** "3 500 ml" may be 3 and 500 ml as well: the other way to read it, only in what is compared against. */
  part?: true;
  /** What stands after "±": how far the value before it spreads, no value of its own. */
  spread?: true;
  /** A sum's result that says how much more, not how much (21 ℃ − 15 ℃). */
  more?: boolean;
  /** What a sum came to: of what time or how many it is ("5 km a day, 6 days a week" → 周; [] = in all). undefined = the sum does not say. */
  over?: string[];
  /** …and the times and counts that went into it. */
  spans?: string[];
  /** …the counts it was multiplied by that nothing in it is said of ("每杯 15 g，喝 2 次" → 次). */
  many?: string[];
  /** …and how long it all is ("7 天"): in all is then of one 周 too. */
  long?: Num[];
}

const DIGITS = "(?:\\d{1,3}(?:[,，]\\d{3})+|\\d+)(?:\\.\\d+)?";
const POWER = "(?:\\s*(?:×|x|\\*|\\\\times)\\s*10\\s*(?:\\^\\s*\\{?\\s*([-−]?\\d+)\\s*\\}?|([⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+))|[eE]([-+]?\\d+))?";
const NUMBER = `([-−–]?)(${DIGITS})${POWER}`;
const JOIN = "\\s*(?:[-–—~～、,，/±]|至|到|和|与|及|or|and|to)\\s*";
const ONE = new RegExp(`${NUMBER}(?:\\s*(${UNIT}))?`, "gu"), NEXT = new RegExp(`(${JOIN})(?=[-−–]?\\d)`, "uy"), HERE = new RegExp(ONE.source, "uy"), BARE = new RegExp(NUMBER, "uy"), ALONE = new RegExp(`^${NUMBER}\\s*$`, "u");
const PLAIN = new RegExp(`(${DIGITS})${POWER}`, "gu"), LABEL = new RegExp(`[(（\\[]\\s*(${UNIT})\\s*[)）\\]]`, "gu");
/** "优势比 1.50，95% 置信区间 …": that % is of the interval, not of the number before it. */
const INTERVAL = /^9\d(?:\.\d+)?\s*%\s*(?:的?\s*置信|CI\b|confidence)/i;
const RATIO = /(\d+(?:\.\d+)?)\s*[:：]\s*(\d+(?:\.\d+)?)(?![\d:：])/g;
/** 2019-03-05, 2019/3/5: said as 2019 年 3 月 5 日. */
const DATE = /((?:19|20)\d\d)([-/.])(\d{1,2})\2(\d{1,2})(?![\d.])/g;
const CHINESE = /([零〇一二两三四五六七八九十百千万亿]+)\s?/gu, UNIT_FIRST = new RegExp(`^(${UNIT})`, "u");
const COUNTED = /^\s*(?:个(?=\p{Script=Han}))?(\p{Script=Han})/u;
const SUP = "⁰¹²³⁴⁵⁶⁷⁸⁹";

/** Every match that does not begin in the middle of a word or a number (no lookbehind: iOS before 16.4 has none). */
function* standing(re: RegExp, t: string, before: RegExp): Generator<RegExpExecArray> {
  re.lastIndex = 0;
  for (let m = re.exec(t); m; m = re.exec(t)) {
    const next = m.index + m[0].length;
    if (m.index && before.test(t[m.index - 1])) {
      let i = m.index + 1; // (the rest of a long row of digits begins no better)
      if (/\d/.test(t[i - 1])) while (/\d/.test(t[i] ?? "")) i++;
      re.lastIndex = i;
      continue;
    }
    yield m;
    re.lastIndex = next;
  }
}

const sticky = (re: RegExp, t: string, at: number) => { re.lastIndex = at; return re.exec(t); };
/**
 * The numbers that stand in a row and share the unit at its end ("19.8、20.1、20.4 %", "3–5 分钟"): each one once, up to
 * the last with a unit. Read number by number, never as one pattern: a long list without any unit ("100,200,300,…") would
 * be tried in every way it can be cut, and Obsidian would stand still.
 */
function* rows(t: string): Generator<RegExpExecArray[]> {
  let done = 0;
  for (const first of standing(ONE, t, /[A-Za-z0-9_.]/)) {
    if (first.index < done) continue;
    const row = [first];
    for (let m = first; ;) {
      const after = (x: RegExpExecArray) => { const j = sticky(NEXT, t, x.index + x[0].length); return j && !INTERVAL.test(t.slice(NEXT.lastIndex, NEXT.lastIndex + 24)) ? sticky(HERE, t, NEXT.lastIndex) : null; };
      let next = after(m);
      // "3 m, 5 m" goes on after its unit; where that leads nowhere, what looked like a unit may be the joining word
      if (!next && m[6]) { const b = sticky(BARE, t, m.index); next = b && after(b); if (next) row[row.length - 1] = b!; }
      if (!next) break;
      row.push(m = next);
    }
    const last = row[row.length - 1];
    done = last.index + last[0].length;
    while (row.length && !row[row.length - 1][6]) row.pop();
    if (row.length) yield row;
  }
}

const powerOf = (a?: string, sup?: string, e?: string) => Number((a ?? e ?? [...(sup ?? "")].map(c => (c === "⁻" ? "-" : SUP.indexOf(c))).join("")).replace("−", "-") || 0);

/** "+/-" is "±", and in "(88.97 ± 0.57)%" both are %: the brackets go, each sign at its place. */
const SPREAD = new RegExp(`[(（](\\s*${DIGITS}\\s*±\\s*${DIGITS}\\s*)[)）](?=\\s*(?:${UNIT}))`, "gu");
const unSpread = (s: string) => (/±|\+\/[-−]/.test(s) ? s.replace(/\+\/[-−]/g, " ± ").replace(SPREAD, " $1 ") : s);
const SPREAD_IN = new RegExp(`(\\d+(?:\\.\\d+)?)\\s*[(（]\\s*(?:SD|SE|SEM|s\\.?d\\.?|±|标准差|标准误)\\s*[=:：]?\\s*(\\d+(?:\\.\\d+)?)\\s*[)）]\\s*(${UNIT})`, "gu");
const TWO = new RegExp(`^(${DIGITS})\\s*±\\s*(${DIGITS})$`, "u");
/** "330M" is 330 million, "1M LiPF6" and "0.5 M" are so much in a litre: written close together, only a substance after it makes it that. */
const millions = (s: string) => (/\dM/.test(s) ? s.replace(/(\d)M(?![A-Za-z])(?!\s+[A-Z(（]|\s?(?:的|溶液|[\p{Script=Han}]{0,4}(?:酸|碱|盐|钠|钾|锂|铵|钙|镁|锌)))/gu, "$1\u0001") : s);
/** "a 20-minute break" has 20 minutes. */
const HYPHEN = /(\d)-(?=(?:second|minute|hour|day|week|month|year|inch|foot|mile|met(?:er|re)|gram|kilogram|lit(?:er|re)|degree|percent|watt|volt)s?\b)/gi;

/** Every number with a unit, every ratio, and (tables) every cell that is a number, in the order they stand. */
export function numbersIn(md: string, o: { /** 四分钟 and 2019-03-05 too: in the text that is compared against. */ words?: boolean } = {}): Num[] {
  const t = unSpread(unTex(closed(millions(thousands(o.words ? bare(md) : letters(bare(md))))))).replace(HYPHEN, "$1 "), out: Num[] = [];
  const add = (n: Num) => { if (!out.some(x => n.from < x.to && x.from < n.to)) out.push(n); };
  const plain = (from: number, to: number, value: number, unit?: string): Num => ({ from, to, text: md.slice(from, to), value, step: 1, ...(unit ? { unit } : {}) });
  /** m = [, sign, digits, power as ^, as ⁵, as e]. A dash before it is a sign only where nothing stands before it. */
  const read = (m: RegExpMatchArray, from: number, to: number, unit?: string): Num => {
    const less = !!m[1] && (from === 0 || /[\s(（=:：,，|]/.test(t[from - 1])), at = less ? from : from + m[1].length, pow = powerOf(m[3], m[4], m[5]);
    const digits = m[2].replace(/[,，]/g, ""), end = braces(md, at, to);
    return { from: at, to: end, text: md.slice(at, end).replace(/\$/g, ""), value: Number(digits) * 10 ** pow * (less ? -1 : 1), step: 10 ** (pow - (digits.split(".")[1]?.length ?? 0)), ...(unit ? { unit: unitOf(unit) } : {}) };
  };
  if (o.words) for (const m of standing(DATE, t, /[\d.]/)) {
    const [y, mo, d] = [m[1], m[3], m[4]], a = m.index, b = a + y.length + 1, c = b + mo.length + 1;
    out.push(plain(a, a + y.length, Number(y), "年"), plain(b, b + mo.length, Number(mo), "月"), plain(c, c + d.length, Number(d), "日"));
  }
  // 2 分 30 秒, 1 kg 200 g: one amount (150 s), never a 30 秒 of its own
  for (const x of [...amountsIn(t, o.words ? chineseNumber : undefined), ...(o.words ? halvesIn(t, chineseNumber) : [])]) {
    const to = braces(md, x.from, x.to);
    add({ from: x.from, to, text: md.slice(x.from, to), value: x.value, step: x.step, unit: x.unit });
  }
  for (const m of standing(RATIO, t, /[\d:：.]/)) add({ ...plain(m.index, m.index + m[0].length, Number(m[1])), ratio: `${Number(m[1])}:${Number(m[2])}` });
  // "40.5 (SD = 8.2) years": what stands in the brackets says how far it spreads, the unit is of both
  if (o.words) for (const m of standing(SPREAD_IN, t, /[A-Za-z0-9_.]/)) for (const [s, from] of [[m[1], m.index], [m[2], m.index + m[0].indexOf(m[2], m[1].length)]] as const) add(read(ALONE.exec(s)!, from, from + s.length, m[3]));
  for (const row of rows(t)) {
    if (/第\s*$/.test(t.slice(Math.max(0, row[0].index - 3), row[0].index))) continue; // 第 3 天: which one, not how many
    // One without a unit has that of the next one that has one ("19.8、20.4 %, 3 min": both are %)
    row.forEach((x, i) => add(read(x, x.index, x.index + x[0].trimEnd().length, row.slice(i).find(y => y[6])?.[6])));
  }
  for (const c of cellsOf(t)) {
    const two = TWO.exec(c.text), at = two ? [[two[1], c.from], [two[2], c.from + c.text.length - two[2].length]] as const : [[c.text, c.from]] as const; // "85.97±0.57": both have the unit of the head
    for (const [s, from] of at) { const m = ALONE.exec(s); if (m) add(read(m, from, from + s.length, c.unit)); }
  }
  if (o.words) for (const n of [...out]) {
    const last = / ([1-9]\d\d)(?!\d)/.exec(md.slice(n.from, n.to)), at = last ? n.from + last.index + 1 : 0;
    if (last && t[at - 1] === ",") out.push({ ...n, from: at, text: md.slice(at, n.to), value: Number(last[1]), part: true });
  }
  if (o.words) for (const m of t.matchAll(CHINESE)) {
    const whole = m.index + m[0].length, big = /^(.+)[万亿]$/.exec(m[1])?.[1]; // 三万元; 三万 alone: 3 of 万
    for (const [s, at] of [[m[1], whole], ...(big ? [[big, m.index + big.length]] : [])] as [string, number][]) {
      const v = chineseNumber(s), u = UNIT_FIRST.exec(t.slice(at, at + 40));
      if (v !== undefined && u) { add(plain(m.index, at + u[1].length, v, unitOf(u[1]))); break; }
    }
  }
  for (const n of out) {
    if (/±\s*$/.test(t.slice(Math.max(0, n.from - 4), n.from))) { n.spread = true; const own = /^[^)）]*(?=[)）])/.exec(n.text)?.[0]; if (own) { n.text = own; n.to = n.from + own.length; } }
    if (!n.unit) continue;
    const before = t.slice(Math.max(0, n.from - 24), n.from), after = t.slice(n.to, n.to + 16), per = isRate(n.unit) ? undefined : eachTime(before, after), { each, ones } = eachOf(before, after);
    if (per) n.per = per;
    if (each.length) n.each = each;
    if (ones.length) n.ones = ones;
  }
  return out.sort((a, b) => a.from - b.from);
}

/**
 * Every number of a text, also one that no unit follows ("小红 85", "把 90 改成 85", pasted rows): what a table cell or a
 * number you asked for may come from. Only in what is compared against: in an answer such numbers are not questioned.
 * It has a unit only where its line names one before it ("萃取率（%）：19.8"). Left out: names (M20), addresses, list numbers.
 */
export function bareNumbers(md: string): Num[] {
  const t = unTex(thousands(md).replace(/https?:\/\/\S+/g, blank).replace(/^[ \t]*\d+[.)][ \t]/gm, blank)), out: Num[] = [], labels = [...t.matchAll(LABEL)];
  let l = -1;
  for (const m of standing(PLAIN, t, /[A-Za-z0-9_.]/)) {
    while (l + 1 < labels.length && labels[l + 1].index < m.index) l++;
    const label = l >= 0 && !t.slice(labels[l].index, m.index).includes("\n") ? unitOf(labels[l][1]) : undefined;
    const less = /[-−]/.test(t[m.index - 1] ?? "") && !/[A-Za-z0-9%)）]/.test(t[m.index - 2] ?? ""), pow = powerOf(m[2], m[3], m[4]);
    const of = COUNTED.exec(t.slice(m.index + m[0].length, m.index + m[0].length + 6))?.[1], before = t.slice(Math.max(0, m.index - 24), m.index);
    const each = of && /[每均一]/.test(before) ? eachOf(before, "").each : []; // "每天 2 杯"
    const add = (digits: string, at: number, to: number, sign: boolean) => {
      const from = sign ? at - 1 : at;
      out.push({ from, to, text: md.slice(from, to), value: Number(digits) * 10 ** pow * (sign ? -1 : 1), step: 10 ** (pow - (digits.split(".")[1]?.length ?? 0)), ...(label ? { unit: label } : of ? { of, ...(each.length ? { each } : {}) } : {}) });
    };
    add(m[1].replace(/[,，]/g, ""), m.index, m.index + m[0].length, less);
    // "100,200,300" is one number or three: both
    let at = m.index;
    if (/[,，]/.test(m[1])) for (const part of m[1].split(/[,，]/)) { add(part, at, at + part.length, less && at === m.index); at += part.length + 1; }
  }
  return out;
}

/** (A long pasted list can read as one number past all bounds: that is no number, and equals none.) */
const close = (a: number, b: number) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));

/** 2:30 for 2 分 30 秒, 1:20 for 1 小时 20 分: a length of time in the short form. */
function clock(short: Num, long: Num): boolean {
  const [a, b] = short.ratio?.split(":").map(Number) ?? [], s = long.unit && !long.ratio ? convert(long.value, long.unit, "s") : null;
  return s !== null && b < 60 && (close(s, a * 60 + b) || close(s, a * 3600 + b * 60));
}

/** The units two numbers are compared in: is each of them so much in a time, the time counts too (每秒 50 转 is no 50 转/分). */
function unitsOf(a: Num, b: Num): [string, string] | undefined {
  if (!a.unit || !b.unit) return undefined;
  const rate = (n: Num) => (isRate(n.unit!) ? n.unit! : n.per && `${n.unit}/${n.per}`), x = rate(a), y = rate(b);
  if (x && y) return [x, y];
  if (!a.unit.includes("/") && !b.unit.includes("/")) {
    // 每公斤 10 元 is not 每斤 10 元 (it is 每斤 5 元); of 每人 and 每位 nothing can be told
    const other = a.each?.find(e => !b.each?.includes(e) && b.each?.some(f => !a.each!.includes(f) && convert(1, f, e) !== null)), its = other && b.each!.find(f => !a.each!.includes(f) && convert(1, f, other) !== null);
    return other && its ? [withEach(a.unit, [other]), withEach(b.unit, [its])] : [a.unit, b.unit];
  }
  // "每公斤 10 元" is 10 元/公斤
  const full = (n: Num, m: Num) => { const under = [...powers(m.unit!)].filter(([, p]) => p < 0).map(([u]) => u); return under.length && !/\//.test(n.unit!) && under.every(u => n.each?.includes(u)) ? withEach(n.unit!, under) : undefined; }, p = full(a, b), q = full(b, a);
  return p ? [p, writtenOf(powers(b.unit))] : q ? [writtenOf(powers(a.unit)), q] : [a.unit, b.unit];
}
const alike = ([a, b]: [string, string]) => sameUnit(a, b) || (isRate(a) && isRate(b) && close(convert(1, a, b) ?? 0, 1));

const isYear = (v: number) => Number.isInteger(v) && v >= 1500 && v < 2100;
/**
 * Is `a` (of an answer) the same number as `b` (of the text it was sent)? The same value and the same unit. A table
 * cell with no unit is compared by its value alone; "下降 5 %" for "-5 %" is the same, "-5 %" for "5 %" is not.
 */
export function sameNumber(a: Num, b: Num): boolean {
  if (a.ratio && b.ratio) return a.ratio === b.ratio;
  if (a.ratio || b.ratio) return clock(a, b) || clock(b, a);
  // 500 万 is 5,000,000; and "2019 年" is the 2019 of "Houlsby 2019": which year, no length of time
  if (b.unit === undefined) { const all = howMany(a.value, a.unit); if (all !== undefined) return close(all, b.value); if (a.unit === "年" && isYear(a.value) && a.value === b.value) return true; }
  return close(a.value, a.value < 0 ? b.value : Math.abs(b.value)) && (a.unit === undefined || (b.unit !== undefined && alike(unitsOf(a, b)!)));
}

/** Is `a` what `b` comes to in another unit (3 min for 180 s)? Given as finely as `a` is written, and at least to two digits. */
export function turnedInto(a: Num, b: Num): boolean {
  const units = unitsOf(a, b);
  if (!units || alike(units)) return false;
  const v = convert(b.value, units[1], units[0], a.more || b.more);
  return v !== null && (close(v, a.value) || (Math.abs(v - a.value) <= a.step / 2 + 1e-12 && Math.abs(a.value) >= 10 * a.step));
}
