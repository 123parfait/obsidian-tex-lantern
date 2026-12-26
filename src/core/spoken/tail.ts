// Math said in words at the end of a line of ordinary text, no $ yet: "所以面积是二分之一", "得到x的平方加一",
// "根号二", "增长了百分之三十". The longest ending that reads as math in full; never a part of a word or number.
import { spokenMath } from "./index";
import { ATOMS, FUNCS, GREEK, SYMBOLS } from "./data/words";
import { partOfLonger } from "../plain-math";

/** Words that make plain words math (a bare number or letter is not). */
const MATH_WORD = /分之|平方|立方|次方|根号|开方|[加减乘除]|等于|趋[于近向]|积分|求和|极限|导数|绝对值|阶乘|的模|大于|小于|不等于|约等于|点乘|叉乘|倒数|对数|正弦|余弦|sin|cos|tan|log|ln|pingfang|lifang|genhao/;
/** Pinyin typed with the IME off, glued to its number or letter or one space away ("xpingfang", "x pingfang",
 * "genhao2", "genhao 2"): the same words. */
const pinyin = (t: string) => t.replace(/([A-Za-z0-9)])(?:de)?(pingfang|lifang)(?![a-z])/g, (_, a: string, w: string) => a + (w === "pingfang" ? "平方" : "立方"))
  // with spaces ("x pingfang", "x de pingfang"): only after one letter, a number or a bracket, and not 平方米 ("wo de pingfang mi")
  .replace(/(^|[^A-Za-z])([A-Za-z]|\d+|\)) (?:de )?(pingfang|lifang)(?![a-z]| ?mi\b)/g, (_, b: string, a: string, w: string) => b + a + (w === "pingfang" ? "平方" : "立方"))
  .replace(/(^|[^a-z])genhao ?(?=[0-9A-Za-z(])/g, "$1根号");
/** A word operator at the end: the next part is still being typed ("x的平方加"). */
const OPEN_END = /(加上|减去|乘以|除以|等于|大于|小于|[加减乘除])\s*$/;
const AFTER_OP = /(大于|小于|等于|除以|乘以|加上|减去|趋于|趋向于|趋近于|趋向|趋近|->|→|[加减乘除]|分之|的)\s*$/;

/** Chinese characters math said in words can start with (a number, 根号, 负, 从…, a Greek letter, a function, 无穷…).
 * A piece starting with any other Chinese character is not tried: most of a sentence is skipped at once. */
const FIRST = new Set([..."零一二两三四五六七八九十百千万负正根立角对任存矩函求绝向以从积定不累连当极偏",
  ...[...Object.keys(GREEK), ...Object.keys(ATOMS), ...Object.keys(FUNCS)].map(k => k[0]).filter(c => /[一-龥]/.test(c))]);

export interface SpokenTail { start: number; tex: string }

/** Where the words read as math start, and their LaTeX, or null. Looks at the last 60 characters only. */
export function spokenTail(before: string): SpokenTail | null {
  const from = Math.max(0, before.length - 60);
  if (!MATH_WORD.test(before.slice(from)) || /[\s，,。、；;：:！？!?百]$/.test(before)) return null; // moved on past it, or 百分之 being typed
  for (let i = from; i < before.length; i++) {
    const prev = before[i - 1] ?? "";
    if (/[A-Za-z0-9.$\\_^{}]/.test(prev) || /\s/.test(before[i])) continue; // never from the middle of a word or number
    if (/[一-龥]/.test(before[i]) && !FIRST.has(before[i])) continue;
    const piece = before.slice(i);
    if (!MATH_WORD.test(piece) || piece.trim() in SYMBOLS) continue;
    // The words before go with it ("误差小于|百分之二", "三十除以12，除以|16乘以300"): not the whole of it, never half
    if (partOfLonger(before.slice(0, i)) || AFTER_OP.test(before.slice(0, i))) continue;
    const tex = spokenMath(pinyin(piece), 3, false);
    if (tex) return { start: i, tex };
  }
  return null;
}

/**
 * Math being said that stops at an operator ("x的平方加"): the part read so far, or null. For a quiet
 * "keep going" hint instead of no answer at all while the next part is typed.
 */
export function spokenSoFar(before: string): SpokenTail | null {
  const m = OPEN_END.exec(before);
  if (!m) return null;
  const head = spokenTail(before.slice(0, m.index));
  return head ? { start: head.start, tex: head.tex + " " + opTex(m[1]) + " \\ldots" } : null;
}

function opTex(w: string): string {
  return /^加/.test(w) ? "+" : /^减/.test(w) ? "-" : /^乘/.test(w) ? "\\cdot" : /^除/.test(w) ? "\\div" : w === "等于" ? "=" : w === "大于" ? ">" : "<";
}
