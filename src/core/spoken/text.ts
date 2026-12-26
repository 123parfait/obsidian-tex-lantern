// Reading plain-word math, the small parts (used by spoken.ts): Chinese numbers, tidying the request, and a reader
// that moves through the text word by word.
import { oneTimes } from "../times";
const CN_DIGITS: Record<string, number> = { 零: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
const CN_UNITS: Record<string, number> = { 十: 10, 百: 100, 千: 1000, 万: 10000 };

/** "三十二" → 32, "一百零五" → 105, "十" → 10 (null if not a Chinese number). */
export function cnNumber(s: string): number | null {
  if (!/^[零一二两三四五六七八九十百千万]+$/.test(s)) return null;
  let total = 0, section = 0, digit = -1;
  for (const ch of s) {
    if (ch in CN_DIGITS) { digit = CN_DIGITS[ch]; continue; }
    const unit = CN_UNITS[ch];
    if (unit === 10000) { total += (section + Math.max(digit, 0)) * unit; section = 0; digit = -1; continue; }
    section += (digit < 0 ? 1 : digit) * unit;
    digit = -1;
  }
  return total + section + Math.max(digit, 0);
}

/** Text tidied before reading: full-width forms, math symbols typed directly, filler words around the request. */
export function tidy(raw: string): string {
  return oneTimes(raw).normalize("NFKC")
    .replace(/×/g, "*").replace(/÷/g, "/").replace(/[−–]/g, "-").replace(/²/g, "^2").replace(/³/g, "^3")
    .replace(/≤/g, "<=").replace(/≥/g, ">=").replace(/≠/g, "!=").replace(/√/g, "根号").replace(/∫/g, "积分").replace(/∑/g, "求和").replace(/→/g, "->")
    .replace(/\s+/g, " ").trim()
    .replace(/(^|[^A-Za-z\\])lim\s?(?=[A-Za-z]\s?(?:趋|->))/g, "$1lim ") // "limx趋于0": lim, then x
    .replace(/[。.!！?？,，;；、]+$/, "")
    .replace(/^(?:请|麻烦)?(?:帮我|给我)?(?:写出|写一下|写个|写|打出|输入|来个|来一个)\s*/, "")
    .replace(/^(?:please )?(?:write|type|give me)\s+/i, "")
    .replace(/\s*(?:的)?(?:公式|式子|表达式|写法)$/, "")
    .trim();
}

/** A reader for one piece of text; fails (null) on anything it does not know. */
export class Reader {
  i = 0;
  constructor(readonly s: string) {}
  sp() { while (this.s[this.i] === " ") this.i++; }
  done() { this.sp(); return this.i >= this.s.length; }
  /** The longest of the words that is at the cursor (English words must end at a word boundary). */
  peekWord(words: readonly string[]): string | null {
    this.sp();
    for (const w of words) {
      if (!this.s.startsWith(w, this.i)) continue;
      if (/[A-Za-z]$/.test(w) && /[A-Za-z]/.test(this.s[this.i + w.length] ?? "")) continue;
      return w;
    }
    return null;
  }
  eat(...words: string[]): string | null {
    const w = this.peekWord(words.sort((a, b) => b.length - a.length));
    if (w !== null) this.i += w.length;
    return w;
  }
}
