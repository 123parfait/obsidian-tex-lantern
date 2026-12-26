// The details in a one-line request (parse.ts): numbers said in words, a size ("三行五列", "3x5"), a heading level,
// a count. Taken out of the request, so what is left names the structure.
import { type Detail, MAX_COLS, MAX_ITEMS, MAX_ROWS, type Params } from "./defs";

const ZH_NUM = "零一二两三四五六七八九十";
// ---- numbers ------------------------------------------------------------------------------------------------------
function zhToInt(s: string): number {
  const d = (c: string) => (c === "两" ? 2 : "零一二三四五六七八九".indexOf(c));
  if (s === "十") return 10;
  if (s.startsWith("十")) return 10 + d(s[1]);
  if (s.includes("十")) { const [a, b] = s.split("十"); return d(a) * 10 + (b ? d(b) : 0); }
  return d(s);
}
const EN_NUM = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty"];
const COUNT_AFTER = "行列个条级阶项件乘x×*✕";
/** 三行五列 → 3行5列, "three rows" → "3 rows". "一个/一条" stay words (they mean "a", not a count). */
export function numbers(s: string): string {
  s = s.replace(new RegExp(`([${ZH_NUM}]+)(?=\\s*[${COUNT_AFTER}])`, "g"), (m, _r, off: number) => {
    const next = s.slice(off + m.length).trimStart()[0];
    if (m === "一" && (next === "个" || next === "条")) return m;
    return String(zhToInt(m));
  });
  s = s.replace(/([乘x×*✕]\s*)([零一二两三四五六七八九十]+)/g, (_m, a: string, n: string) => a + zhToInt(n));
  return s.replace(new RegExp(`\\b(${EN_NUM.join("|")})\\b`, "g"), w => String(EN_NUM.indexOf(w)));
}

// ---- details -----------------------------------------------------------------------------------------------------
export interface Taken { rest: string; params: Params; used: Detail[] }
const SIZE: [RegExp, (m: RegExpMatchArray) => Params][] = [
  [/(\d+)\s*行\s*[,，、和]?\s*(\d+)\s*列/, m => ({ rows: +m[1], cols: +m[2] })],
  [/(\d+)\s*列\s*[,，、和]?\s*(\d+)\s*行/, m => ({ cols: +m[1], rows: +m[2] })],
  [/(\d+)\s*rows?\s*(?:and|by|x|,|×)?\s*(\d+)\s*(?:columns?|cols?)/, m => ({ rows: +m[1], cols: +m[2] })],
  [/(\d+)\s*(?:columns?|cols?)\s*(?:and|by|x|,|×)?\s*(\d+)\s*rows?/, m => ({ cols: +m[1], rows: +m[2] })],
  [/(\d+)\s*(?:x|×|\*|✕|乘|by)\s*(\d+)/, m => ({ rows: +m[1], cols: +m[2] })],
  [/(\d+)\s*阶/, m => ({ rows: +m[1], cols: +m[1] })],
  [/(\d+)\s*行/, m => ({ rows: +m[1] })],
  [/(\d+)\s*列/, m => ({ cols: +m[1] })],
  [/(\d+)\s*rows?\b/, m => ({ rows: +m[1] })],
  [/(\d+)\s*(?:columns?|cols?)\b/, m => ({ cols: +m[1] })],
];
const LEVEL: [RegExp, string][] = [
  [/\bh\s*([1-6])\b/, " heading "], [/([1-6])\s*级/, ""], [/(?:heading|header|title)\s*([1-6])\b/, " heading "],
  [/level\s*([1-6])\b/, ""], [/([1-6])(?:st|nd|rd|th)?\s*level\b/, ""], [/标题\s*([1-6])/, "标题"], [/([1-6])\s*号/, ""],
];
export const LEVEL_WORDS: Record<string, number> = { "大标题": 1, "主标题": 1, "副标题": 2, "小标题": 3, title: 1, subtitle: 2, subheading: 3, "sub heading": 3, h1: 1, h2: 2, h3: 3 };
const COUNT = /(\d+)\s*(?:个|条|项|件|行|items?|entries|things|lines)?/;

export function details(s: string): Taken | null {
  const params: Params = {}, used: Detail[] = [];
  let rest = s;
  for (const [re, f] of SIZE) {
    const m = rest.match(re);
    if (m) { Object.assign(params, f(m)); used.push("size"); rest = rest.replace(re, " "); break; }
  }
  for (const [re, put] of LEVEL) {
    const m = rest.match(re);
    if (m) { params.level = +m[1]; used.push("level"); rest = rest.replace(re, put); break; }
  }
  const m = rest.match(COUNT);
  if (m) { params.n = +m[1]; used.push("n"); rest = rest.replace(COUNT, " "); }
  if (/\d/.test(rest)) return null;
  if ((params.rows ?? 1) > MAX_ROWS || (params.cols ?? 1) > MAX_COLS || (params.n ?? 1) > MAX_ITEMS) return null;
  if ([params.rows, params.cols, params.n, params.level].some(v => v === 0)) return null;
  // Joining words only go when a detail was taken out ("table with 3 rows" → "table"), so "list of" stays a sentence
  return { rest: used.length ? tidy(rest) : rest.trim(), params, used };
}

/** Joining words left over once the details are out ("table with", "的表格"). */
export function tidy(s: string): string {
  let t = s.replace(/\s+/g, " ").trim(), prev = "";
  while (t !== prev) {
    prev = t;
    t = t.replace(/^(的|个|张|条|项|with|of|and|by|in|a|an|the|for|having|containing)(\s+|$)/, "").replace(/(^|\s+)(with|of|and|by|in|for|having|containing)$/, "").trim();
    t = t.replace(/^的/, "").trim();
  }
  return t;
}

