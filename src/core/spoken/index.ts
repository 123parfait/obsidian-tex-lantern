// Math said in plain words → LaTeX, on this computer: "x的平方除以2" → \frac{x^{2}}{2}, "e的负t次方" → e^{-t},
// "二分之一", "根号下x加1", "a点乘b", "x squared plus 1", "alpha+beta". Calculus phrases ("x从0到1的积分", "i从1到n求和",
// "x趋于0时…的极限", "f对x求导") are in spoken-forms.ts. The rule that keeps it safe: the WHOLE request must be read;
// anything left over (a word it does not know) and there is no answer at all, so AI can take it. Never half of it.
import { RELATIONS, SYMBOLS } from "./data/words";
import { bigForm } from "./forms";
import { tidy } from "./text";
import { JOINERS, JOINER_KEYS, REL_KEYS, readExpr } from "./expr";
import { capitalsInSentence, namesWithSlash } from "../names";
import { ePower, special } from "./special";

export { readExpr };

/** A whole formula: calculus phrases, or sides joined by =, <, 属于, … (memo: the same piece is read once). */
export function readFormula(text: string, memo = new Map<string, string | null>()): string | null {
  const t = text.trim();
  if (!t) return null;
  if (memo.has(t)) return memo.get(t)!;
  memo.set(t, null); // a piece being read cannot contain itself
  let out = bigForm(t, s => readFormula(s, memo), readExpr) ?? readExpr(t);
  for (const w of out === null ? JOINER_KEYS : []) {
    // "a大于0且b大于0": two conditions, each read whole
    const at = t.indexOf(w);
    if (at <= 0 || (/^[a-z]/.test(w) && (t[at - 1] !== " " || t[at + w.length] !== " "))) continue;
    const left = readFormula(t.slice(0, at), memo), right = left === null ? null : readFormula(t.slice(at + w.length), memo);
    if (left !== null && right !== null && /[=<>]|\\(?:[gl]eq|neq|in|approx)/.test(left + right)) { out = left + JOINERS[w] + right; break; }
  }
  if (out === null) {
    // Split at the first relation word whose two sides both read: "x的平方加y的平方等于1", "x属于实数"
    for (let i = 1; i < t.length && out === null; i++) {
      for (const w of REL_KEYS) {
        if (!t.startsWith(w, i)) continue;
        if (/^[A-Za-z]/.test(w) && (/[A-Za-z]/.test(t[i - 1]) || /[A-Za-z]/.test(t[i + w.length] ?? ""))) continue;
        const left = bigForm(t.slice(0, i).trim(), s => readFormula(s, memo), readExpr) ?? readExpr(t.slice(0, i));
        const right = left === null ? null : readFormula(t.slice(i + w.length), memo);
        if (left !== null && right !== null) { out = `${left} ${RELATIONS[w]} ${right}`; break; }
      }
    }
  }
  memo.set(t, out);
  return out;
}

/** Words that are part of the math, so never a name in front of it ("传递函数G(s)": 函数 here is a name). */
const OPERATOR_WORDS = /的|等于|[加减乘除]|分之|从|到|趋|求和|积分|极限|导|根号|平方|立方|次方|向量|矩阵|绝对值|任意|存在|三角形|百分之|服从|属于/;

/**
 * The LaTeX for math said in plain words, or null when not all of it can be read (or it is not math: a lone letter or
 * number, an ordinary word). No $ around it. maxOps: more word operators than this and it is left to AI.
 * labels: a name in front may be dropped (not in running text, where those words stay as they are).
 */
export function spokenMath(request: string, maxOps = 3, labels = true): string | null {
  const t = tidy(request);
  if (!t || t.length > 80) return null;
  // A long chain of word operators ("π加上20除以百分之16乘以13"): which part goes with which is a guess. AI reads it.
  if ((t.match(/加上|减去|乘以|除以|百分之|分之|[加减乘]/g) ?? []).length > maxOps) return null;
  if (namesWithSlash(t) || capitalsInSentence(t)) return null;
  if (t in SYMBOLS) return SYMBOLS[t];
  const lower = t.toLowerCase();
  if (lower in SYMBOLS && /^[a-z ]+$/.test(lower)) return SYMBOLS[lower];
  const memo = new Map<string, string | null>();
  let out = special(t, x => readFormula(tidy(x), memo)) ?? readFormula(ePower(t), memo);
  // Names of quantities in front of their letters ("位移s对时间t的导数", "电压u等于…"): the letters are the math
  if (out === null && labels) {
    const bare = t.replace(/(^|对|的|和|与|，|,)([一-龥]{2,4})(?=[A-Za-zα-ωΑ-Ω](?![A-Za-z]))/g, (m, a: string, w: string) => OPERATOR_WORDS.test(w) ? m : a);
    if (bare !== t) out = readFormula(bare, memo);
  }
  // A name in front of the math ("电压u等于Um sin ωt", "学习率η", "阻抗Z等于R加jωL"): the math is what is asked for
  const named = out === null && labels ? /^([一-龥]{2,6})([A-Za-zΑ-Ωα-ω].*)$/.exec(t) : null;
  if (named && !OPERATOR_WORDS.test(named[1])) out = readFormula(named[2]);
  if (out === null) return null;
  // Nothing math about it ("x", "ab", "12"): not worth an answer
  if (/^[A-Za-z0-9 ]+$/.test(out)) return null;
  return out;
}
