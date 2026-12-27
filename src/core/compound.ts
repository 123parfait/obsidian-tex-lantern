// One amount written in several parts: "2 分 30 秒", "1 kg 200 g", "3 米 20 厘米", "3 元 5 角", 2'30", 30°15′. There is no list
// of such writings (user 12-26: 不能枚举). One rule reads them all: numbers with units right after each other, of one
// kind (core/units.ts knows how units turn into each other), each unit smaller than the one before, and each part less
// than one of that unit. Together they are one number: 150 s is the same, a changed part is noticed.
// A sign that means several things (分: minutes, money, a score; m; ′) has the meaning that fits its neighbours, and
// none when it stands alone. Pure.
import { NEARBY, UNIT, convert, readingsOf } from "./units";

/** An amount: where it stands, how much it is of `unit`, and what its last part counts. */
export interface Amount { from: number; to: number; value: number; step: number; unit: string }
type Digits = (s: string) => number | undefined;

const N = "(\\d{1,15}(?:\\.\\d{1,15})?|[零〇一二两三四五六七八九十百千]{1,9})", SIGN = `(${UNIT}|${NEARBY})`, GAP = "[^\\S\\n]*";
/** No amount is written in more parts than this (a long row of numbers is not read again from each of them). */
const MOST = 5;
const PART = new RegExp(`${N}${GAP}${SIGN}`, "gu"), NEXT = new RegExp(`${GAP}(?:(?:[,，]${GAP})?and |[零又])?${GAP}${N}${GAP}${SIGN}`, "uy");

interface Part { to: number; n: number; step: number; word: string; digits: string }
interface Sum { value: number; unit: string; size: number }

const part = (m: RegExpExecArray, n: string, word: string, chinese?: Digits): Part | null => {
  const v = /^\d/.test(n) ? Number(n) : chinese?.(n);
  return v === undefined ? null : { to: m.index + m[0].length, n: v, step: 10 ** -(n.split(".")[1]?.length ?? 0), word, digits: n };
};

/** `so` and one more part, in the first meaning of its sign that fits; null = they do not belong together. */
function plus(so: Sum, p: Part): Sum | null {
  for (const r of readingsOf(p.word)) {
    const one = convert(1, so.unit, r.unit); // how much the unit before is of this one
    if (one === null) continue;
    const before = so.size * one, value = so.value * one + p.n * r.times;
    if (r.times < before * (1 - 1e-9) && p.n * r.times < before * (1 - 1e-9)) return { value, unit: r.unit, size: r.times };
  }
  return null;
}

/** The longest amount that begins with these parts (at least two of them). */
function longest(parts: readonly Part[]): { sum: Sum; last: Part } | null {
  let best: { sum: Sum; last: Part; n: number } | null = null;
  for (const r of readingsOf(parts[0].word)) {
    let sum: Sum | null = { value: parts[0].n * r.times, unit: r.unit, size: r.times };
    for (let i = 1; i < parts.length && !parts[i - 1].digits.includes("."); i++) {
      sum = plus(sum, parts[i]);
      if (!sum) break;
      if (!best || i > best.n) best = { sum, last: parts[i], n: i };
    }
  }
  return best;
}

/** Every amount in several parts; `chinese` reads 两分三十秒 too (none = digits only). */
export function amountsIn(t: string, chinese?: Digits): Amount[] {
  const out: Amount[] = [];
  PART.lastIndex = 0;
  for (let m = PART.exec(t); m; m = PART.exec(t)) {
    const first = part(m, m[1], m[2], chinese);
    if (!first || (m.index && /[A-Za-z0-9_.:：零〇一二两三四五六七八九十百千]/.test(t[m.index - 1]))) continue;
    const parts = [first];
    while (parts.length < MOST) {
      NEXT.lastIndex = parts[parts.length - 1].to;
      const x = NEXT.exec(t), p = x && part(x, x[1], x[2], chinese);
      if (!p) break;
      parts.push(p);
    }
    const got = longest(parts);
    if (got) {
      out.push({ from: m.index, to: got.last.to, value: Number(got.sum.value.toPrecision(12)), step: got.last.step * got.sum.size, unit: got.sum.unit });
      PART.lastIndex = got.last.to;
    }
  }
  return out;
}

const HALF = new RegExp(`(?:${N}\\s*个?)?半个?\\s*(${UNIT})|${N}\\s*(${UNIT})半`, "gu");
/** 半小时, 两个半小时, 三斤半. */
export function halvesIn(t: string, chinese: Digits): Amount[] {
  return [...t.matchAll(HALF)].flatMap(m => {
    const n = m[1] ?? m[3], v = n === undefined ? 0 : /^\d/.test(n) ? Number(n) : chinese(n), r = readingsOf(m[2] ?? m[4])[0];
    return v === undefined || !r ? [] : [{ from: m.index, to: m.index + m[0].length, value: v + 0.5, step: 0.5, unit: r.unit }];
  });
}
