// What is right though it stands nowhere like that (0.5.5, user 12-27: too many of the warnings were wrong):
//   a bound or a round figure   "不到 3 分钟" for 2 分 30 秒, "20% 上下" for 19.8 % and 20.4 %
//   an assumption               "假设每周冲 5 天": said to be one
//   a simple sum                "升高了 40 mV" from 120 mV and 160 mV, where AI wrote no <calc> for it: tried only with
//                               the numbers of the very sentences it quoted. In the whole note something would always fit
// This only takes a warning back; nothing is ever called checked for it. Pure.
import { bareNumbers, type Num, numbersIn, sameNumber, turnedInto } from "../core/numbers";
import { oneKind, saidNumbers } from "../core/owner";
import { ratioHolds } from "../core/ratio";
import { saidOf } from "../core/spans";
import { checkSum } from "../core/sum-check";
import { convert, isCount } from "../core/units";
import { namesOf, sameThing } from "../core/value-names";

const UNDER = /(?:不到|不足|未到|未满|小于|低于|少于|不超过|不多于|不大于|不高于|至多|最多|以下|\b(?:under|below|less than|within|at most|up to|no more than))\s*$/i, OVER = /(?:超过|多于|大于|高于|不止|不低于|不少于|不小于|至少|\b(?:over|above|more than|at least))\s*$/i;
const ABOUT = /(?:约|约为|大概|近|差不多|几乎|~|～|≈|\b(?:about|around|approximately|roughly|nearly|almost))\s*(?:[为是有重长宽高厚深占用需要在达]|is|was)?\s*$/i, AFTER_ABOUT = /^\s*(?:左右|上下|or so\b)/i, AFTER_UNDER = /^\s*(?:以内|之内|以下|不到)/, AFTER_OVER = /^\s*(?:以上|出头|多(?=[，,。；;\s]|$))/;
const APART = /差|变化|波动|误差|浮动|涨幅|降幅|\b(?:differ|within|vary|spread)/i;

type Way = "under" | "over" | "about";
/** 不到, 超过, 上下: how this number is meant, if not as it is. */
export function wayOf(src: string, n: Num): Way | undefined {
  const before = src.slice(Math.max(0, n.from - 16), n.from), after = src.slice(n.to, n.to + 8);
  return UNDER.test(before) || AFTER_UNDER.test(after) ? "under" : OVER.test(before) || AFTER_OVER.test(after) ? "over" : ABOUT.test(before) || AFTER_ABOUT.test(after) ? "about" : undefined;
}
/** 2 分 30 秒 is "不到 3 分钟"; 1 分钟 is not (true, but nobody means that). */
function near(way: Way, n: number, x: number, apart: boolean): boolean {
  if (!(n > 0) || !(x > 0)) return false;
  const low = apart ? 0.4 : 0.75;
  return way === "under" ? x <= n && x >= low * n : way === "over" ? x >= n && x <= n / low : Math.abs(x - n) <= 0.05 * n;
}
const inUnit = (x: Num, n: Num) => (x.unit === n.unit ? x.value : x.unit && n.unit ? convert(x.value, x.unit, n.unit) ?? NaN : NaN);

/** The numbers of a quoted sentence, each once. */
const numbersOf = (quotes: readonly string[], cells: readonly Num[] = []): Num[] => {
  const out: Num[] = [...cells.filter((x, i) => cells.findIndex(y => y.value === x.value && y.unit === x.unit) === i)];
  for (const q of quotes) for (const n of [...numbersIn(q, { words: true }), ...bareNumbers(q).filter(b => b.unit === undefined && b.of !== undefined && !cells.length && !numbersIn(q, { words: true }).some(x => x.from < b.to && b.from < x.to))]) if (!out.some(x => x.value === n.value && x.unit === n.unit)) out.push(n);
  return out;
};

/** Is `n` a bound or a round figure of something that is given: in what was quoted, or, with nothing quoted, of a value named alike? */
export function roundly(src: string, n: Num, quotes: readonly string[], cells: readonly Num[], came: readonly Num[], texts: readonly string[]): boolean {
  const way = wayOf(src, n);
  if (!way) return false;
  const start = Math.max(0, ...[...src.slice(0, n.from).matchAll(/[，,。；;]/g)].map(m => m.index + 1)), clause = src.slice(start, n.from), apart = APART.test(clause);
  const given = quotes.length ? numbersOf(quotes, cells) : texts.flatMap(t => saidNumbers(t).filter(x => { const [a, b] = [namesOf(clause), namesOf(x.whole)]; return a.runs.length > 0 && ["same", "may"].includes(sameThing(a, b)) && b.runs.length > 0; }).map(x => x.num));
  // "超过 1.5 万册次": 万 is no unit
  const m = n.unit === "万" || n.unit === "亿" ? { ...n, value: n.value * (n.unit === "万" ? 1e4 : 1e8), unit: undefined } : n, list = [...given, ...came].filter(x => (m.unit ? oneKind(x, m) : !x.unit || isCount(x.unit))).map(x => (m.unit ? inUnit(x, m) : x.value)).filter(Number.isFinite);
  if (!apart) return list.some(x => near(way, m.value, x, false));
  return list.some((x, i) => list.slice(i + 1).some(y => near(way, n.value, Math.abs(x - y), true))) || came.some(x => oneKind(x, n) && near(way, n.value, Math.abs(inUnit(x, n)), true));
}

const IF = /(?:假设|假定|假如|假使|如果|要是|倘若|设(?=每|有|其|为)|若(?!干)|\b(?:if|assum(?:e|ing)|suppos(?:e|ing)|say),?\s)/i, REAL = /实测|测得|测出|原文|笔记|记录/;
/** What is only assumed: from 假设 to the end of that piece of the sentence. */
export function assumed(src: string): { text: string; nums: Num[] }[] {
  const out: { text: string; nums: Num[] }[] = [];
  for (const s of src.split(/[，,。；;！？!?\n]/)) {
    const m = IF.exec(s), text = m ? s.slice(m.index) : "";
    if (text && !REAL.test(text)) out.push({ text, nums: [...numbersIn(text, { words: true }), ...bareNumbers(text)] });
  }
  return out;
}

/** "8:30–21:00" is 12.5 小时. */
const clockSpans = (quotes: readonly string[]) => quotes.flatMap(q => [...q.matchAll(/(\d{1,2})[:：](\d{2})\s*(?:[-–—~～至到]|to)\s*(\d{1,2})[:：](\d{2})/g)]).map(m => ({ shown: m[0], hours: (((Number(m[3]) * 60 + Number(m[4])) - (Number(m[1]) * 60 + Number(m[2])) + 1440) % 1440) / 60 }));

/** "3 月 4 日…3 月 18 日", "2024-03-04 到 2024-03-18": how long that is, both days counted or not. */
const daySpans = (quotes: readonly string[]) => quotes.flatMap(q => {
  const at = [...q.matchAll(/(?:(\d{4})\s*[年./-]\s*)?(\d{1,2})\s*[月./-]\s*(\d{1,2})(?:\s*[日号]|(?=\D|$))/g)].filter(m => m[1] || /[日号]$/.test(m[0])).map(m => ({ shown: m[0].trim(), day: Date.UTC(Number(m[1] ?? 2023), Number(m[2]) - 1, Number(m[3])) / 86_400_000 }));
  if (at.length !== 2 || at[1].day <= at[0].day) return [];
  return [0, 1].map(more => ({ shown: `${at[0].shown} – ${at[1].shown}`, hours: (at[1].day - at[0].day + more) * 24 }));
});

/** The same for a number no unit follows ("30 多公里", "36 more tickets"): only its value is compared, with the numbers of the very sentences AI quoted. */
export function easyBare(src: string, n: Num, quotes: readonly string[]): boolean {
  const all = [...new Set(numbersOf(quotes).concat(quotes.flatMap(q => bareNumbers(q))).map(x => x.value))], way = wayOf(src, n) ?? (/^\s*多/.test(src.slice(n.to)) ? "over" : undefined);
  if (way && all.some(x => near(way, n.value, x, false))) return true;
  return all.length <= TRY_MAX && all.some((a, i) => all.some((b, j) => i !== j && (Math.abs(a - b - n.value) < 1e-9 || Math.abs(a + b - n.value) < 1e-9)));
}

/** What such a sum is said with: "不及格的占 9.5%", "平均 16.5 g". Without these words it is the wrong number that fits by chance. */
const REST = /[不非未无没]|其余|其他|剩|另|错误|误差|\b(?:rest|remain|other|error|fail|miss|not|without)|\bnon-/i, MEAN = /均|\b(?:mean|average)/i;

/** More numbers than this in what is quoted: not tried, something would fit by chance. */
const TRY_MAX = 8;
/** Does a simple sum of the quoted numbers come to it? "span" = it does, only what it is said of (每周) nobody gave. */
export function simpleSum(src: string, n: Num, quotes: readonly string[], cells: readonly Num[] = []): { is: "yes" | "span"; shown: string; result: Num; used: readonly Num[] } | undefined {
  const list = numbersOf(quotes, cells).filter(x => !x.ratio && !/^(?:年|月|日|岁)$/.test(x.unit ?? "")), want = n.text.replace(/\*\*|==|~~/g, "").trim();
  if (n.ratio) return ratioHolds(n, list.flatMap(a => list.flatMap(b => (a !== b && b.value && oneKind(a, b) ? [{ exact: a.value / inUnit(b, a), said: NaN, used: [] }] : []))), []) ? { is: "yes", shown: "", result: n, used: [] } : undefined;
  if (!n.unit) return undefined;
  const open = [...clockSpans(quotes), ...daySpans(quotes)].find(x => sameNumber(n, { ...n, value: x.hours, unit: "h", each: undefined, per: undefined }) || turnedInto(n, { ...n, value: x.hours, unit: "h", each: undefined, per: undefined }));
  if (open) return { is: "yes", shown: open.shown, result: n, used: [] };
  // "高 4 次/分", "各有 24 人": how many of one thing, only added and taken away
  if (isCount(n.unit) && n.unit !== "倍") {
    const what = (x: Num) => [x.unit ?? x.of, ...(x.each ?? [])].join(), of = list.filter(x => what(x) === what(n)), i = of.findIndex((x, k) => of.some((y, j) => j !== k && (x.value - y.value === n.value || (j > k && x.value + y.value === n.value))));
    return i < 0 ? undefined : { is: "yes", shown: "", result: n, used: [of[i]] };
  }
  // 及格率 90.5 %: the rest is 9.5 %
  const rest = n.unit === "%" && REST.test(src) && list.find(x => x.unit === "%" && Math.abs(100 - x.value - n.value) <= n.step / 2 + 1e-9);
  if (rest) return { is: "yes", shown: `100% − ${rest.text} = ${want}`, result: n, used: [rest] };
  if (list.length < 2 || list.length > TRY_MAX) return undefined;
  const say = (x: Num) => x.text.replace(/\*\*|==|~~/g, "").trim(), alike = list.filter(x => oneKind(x, n)), out: string[] = [], mean = MEAN.test(src);
  if (alike.length > 2) { const all = alike.map(say).join(" + "); out.push(all, ...(mean ? [`(${all}) / ${alike.length}`] : [])); }
  for (const a of list) for (const b of list) {
    if (a === b) continue;
    if (oneKind(a, b)) {
      if (oneKind(a, n)) out.push(`${say(a)} - ${say(b)}`, ...(list.indexOf(a) < list.indexOf(b) ? [`${say(a)} + ${say(b)}`, ...(mean ? [`(${say(a)} + ${say(b)}) / 2`] : [])] : []));
      if (n.unit === "%" || n.unit === "倍") out.push(`${say(a)} / ${say(b)}`, ...(n.unit === "%" ? [`(${say(a)} - ${say(b)}) / ${say(b)}`, `(${say(b)} - ${say(a)}) / ${say(b)}`] : []));
    } else if (a.unit !== "%" || oneKind(b, n)) out.push(`${say(a)} / ${say(b)}`, ...(list.indexOf(a) < list.indexOf(b) ? [`${say(a)} * ${say(b)}`] : []));
  }
  let span: { is: "span"; shown: string; result: Num; used: readonly Num[] } | undefined;
  for (const s of out) {
    const got = checkSum(`${s} = ${want}`, x => list.find(y => sameNumber(x, y)));
    if ("bad" in got || got.whole) continue;
    const is = saidOf(n, got.result);
    if (is === "yes") return { is, shown: got.shown, result: got.result, used: got.used };
    if (is === "unsure") span ??= { is: "span", shown: got.shown, result: got.result, used: got.used };
  }
  return span;
}
