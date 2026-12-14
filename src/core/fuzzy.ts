// Typos: a command or pinyin word with one or two letters wrong ("sqrr", "frca", "pingfnag"), and Chinese words
// typed with the wrong character of the same sound ("平放" for 平方). Only confident fixes: one clear best match.

/** Edit distance with swaps of two neighboring letters counted as one edit (optimal string alignment). */
export function editDistance(a: string, b: string): number {
  const m = a.length, n = b.length;
  if (Math.abs(m - n) > 2) return 3;
  const d: number[][] = Array.from({ length: m + 1 }, (_, i) => [i, ...new Array<number>(n).fill(0)]);
  for (let j = 1; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++)
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  return d[m][n];
}

/** How many wrong letters a word of this length may have: none under 4 letters, one up to 6, two from 7. */
export const allowedEdits = (len: number) => len < 4 ? 0 : len < 7 ? 1 : 2;

/**
 * The one word in `words` that `typed` is a typo of, or null. Exact words and words that start with `typed` are
 * not typos (the normal completion handles them). Two equally close words → not sure → null.
 */
export function nearestWord(typed: string, words: readonly string[]): string | null {
  const max = allowedEdits(typed.length);
  if (!max) return null;
  let best: string | null = null, bestD = max + 1, tie = false;
  for (const w of words) {
    if (w === typed || w.startsWith(typed)) return null;
    if (Math.abs(w.length - typed.length) > max || w.length < 4) continue;
    const d = editDistance(typed, w);
    if (d < bestD) { best = w; bestD = d; tie = false; }
    else if (d === bestD && w !== best) tie = true;
  }
  return best && !tie ? best : null;
}

/** Chinese words typed with a same-sounding wrong character → the math word meant. Same length on both sides. */
export const ZH_TYPOS: [string, string][] = [
  ["平放", "平方"], ["评方", "平方"], ["立放", "立方"], ["力方", "立方"],
  ["根好", "根号"], ["跟号", "根号"], ["更号", "根号"], ["根浩", "根号"],
  ["除已", "除以"], ["乘已", "乘以"], ["成以", "乘以"], ["程以", "乘以"],
  ["分树", "分数"], ["积份", "积分"], ["级限", "极限"],
];

/** Fix same-sounding typos in Chinese math words; the text keeps its length. fixed = the words that were changed. */
export function fixZhTypos(text: string): { text: string; fixed: [string, string][] } {
  const fixed: [string, string][] = [];
  let out = text;
  for (const [bad, good] of ZH_TYPOS)
    if (out.includes(bad)) { out = out.split(bad).join(good); fixed.push([bad, good]); }
  return { text: out, fixed };
}
