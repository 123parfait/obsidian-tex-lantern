// Numbers written in Chinese (三十二, 一百零五, 两万五千, 一百五), read in one place for the whole plugin: math said in
// words (core/spoken), one-line requests (features/intents) and comparing numbers (core/numbers.ts). Pure.
const DIGITS = "零一二三四五六七八九", TENS: Record<string, number> = { 十: 10, 百: 100, 千: 1000 }, BIG: Record<string, number> = { 万: 1e4, 亿: 1e8 };

/**
 * 三十二 → 32. undefined = not one number: 一一, 三四 (that is "three or four"). row = digits one after the other are
 * read as they stand (二零二五 → 2025), where nothing else can be meant.
 */
export function chineseNumber(s: string, o: { row?: boolean } = {}): number | undefined {
  const t = [...s.replace(/〇/g, "零").replace(/两/g, "二")];
  if (!t.length || t.some(c => !DIGITS.includes(c) && !(c in TENS) && !(c in BIG))) return undefined;
  if (o.row && t.length > 1 && t.every(c => DIGITS.includes(c))) return Number(t.map(c => DIGITS.indexOf(c)).join(""));
  let total = 0, section = 0, digit: number | undefined, unit = 1;
  for (const c of t) {
    if (c in TENS) { section += (digit ?? 1) * TENS[c]; unit = TENS[c]; digit = undefined; }
    else if (c in BIG) { const n = section + (digit ?? 0); total = c === "亿" ? (total + n) * BIG[c] : total + n * BIG[c]; section = 0; unit = BIG[c]; digit = undefined; }
    else if (digit) return undefined; // two digits in a row
    else if (c === "零") { digit = 0; unit = 1; }
    else digit = DIGITS.indexOf(c);
  }
  // 一百五 is 150, 一百零五 is 105
  return total + section + (digit ?? 0) * (unit >= 100 ? unit / 10 : 1);
}
