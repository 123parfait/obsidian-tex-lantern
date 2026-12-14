// Well-known formulas by name (the list is in data/formulas.ts): found in the text right before you type $
// ("由勾股定理可得 $" → a^2+b^2=c^2), or asked for by name on a ";;" line (";;帕克变换").
import { FORMULAS } from "./data/formulas";
export { FORMULAS };

/** Proper names that are safe to spot in running text even as one English word. */
const PROPER = new Set(["pythagoras", "pythagorean", "maxwell", "faraday", "bayes", "softmax", "mse", "stirling", "bernoulli", "nyquist", "shannon", "clarke", "kcl", "kvl", "dft"]);

/**
 * May this name be spotted in running text? Short Chinese names ("动能", "功率") and plain English words
 * ("attention", "park", "slip") are everyday words there; they are only used when asked for by name.
 */
function inText(name: string): boolean {
  if (/^[a-z]/.test(name)) return /[\s'’-]/.test(name) || PROPER.has(name);
  return name.length >= 3;
}

/** Where the last whole-word English name n sits in s, or -1 ("mse" is not inside "himself"). */
function lastWord(s: string, n: string): number {
  for (let at = s.lastIndexOf(n); at >= 0; at = at > 0 ? s.lastIndexOf(n, at - 1) : -1) {
    if (!/[a-z]/.test(s[at - 1] ?? "") && !/[a-z]/.test(s[at + n.length] ?? "")) return at;
  }
  return -1;
}

/** The words since the last formula or paragraph: a name already used for an earlier formula is not this one. */
function sinceLastFormula(textBefore: string): string {
  const para = textBefore.lastIndexOf("\n\n");
  return textBefore.slice(Math.max(textBefore.lastIndexOf("$") + 1, para < 0 ? 0 : para + 2));
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/**
 * Short names ("动能", "功率") are everyday words in running text, but some places make them a formula's name: the
 * line is only the name ("动能 $"), words that lead to a formula follow it ("动能公式为", "动能可得"), or words that use
 * one come before it ("由动能", "根据功率"). Those count.
 */
function clearlyNamed(recent: string): (name: string) => boolean {
  const t = recent.trim().toLowerCase();
  return name => {
    if (name.length < 2) return false;
    if (t === name) return true;
    const n = esc(name);
    return new RegExp(`(由|根据|利用|按照|代入|用)${n}`).test(t)
      || new RegExp(`${n}(的)?((公式|定义式|表达式|计算公式)\\s*(为|是)?|(为|是|可得|得到|得|等于))\\s*[：:]?$`).test(t);
  };
}

/**
 * Formulas whose name appears in the text before $, best first (at most 3): the name that ends nearest the $,
 * and of two that end at the same place the longer one ("三相交流电的有功功率" before "有功功率").
 */
export function formulasNamedIn(textBefore: string): { name: string; tex: string }[] {
  const recent = sinceLastFormula(textBefore);
  const tail = recent.slice(-200).toLowerCase();
  const clear = clearlyNamed(recent.slice(-60));
  const hits: { name: string; tex: string; end: number; len: number }[] = [];
  for (const [names, tex] of FORMULAS) {
    let end = -1, len = 0, bestName = "";
    for (const n of names) {
      if (!inText(n) && !clear(n)) continue;
      const at = /^[a-z]/.test(n) ? lastWord(tail, n) : tail.lastIndexOf(n);
      if (at < 0) continue;
      const e = at + n.length;
      if (e > end || (e === end && n.length > len)) { end = e; len = n.length; bestName = n; }
    }
    if (end >= 0) hits.push({ name: bestName, tex, end, len });
  }
  return hits.sort((a, b) => b.end - a.end || b.len - a.len).slice(0, 3).map(({ name, tex }) => ({ name, tex }));
}

// Words around a name in a request that change nothing: "写一个帕克变换的公式", "give me the park transform"
const ASK_LEAD_ZH = /^(请|帮我|给我|麻烦)?(写|写出|写一下|来|来个|来一个|插入|列出|给出)?(一个|一下|个)?/;
const ASK_LEAD_EN = /^(please\s+)?(write|give me|insert|show)?\s*(the|a|an)?\s+/i;
const ASK_TAIL = /(的)?(公式|方程组?|表达式|定义式|式子)$|\s*(formula|equations?|expression)$/i;

/** The formula a ";;" request names, or null. The name has to be the whole request (give or take the words above). */
export function formulaByName(request: string): { name: string; tex: string; display: boolean } | null {
  const raw = request.trim().toLowerCase().replace(/\s+/g, " ");
  const bare = raw.replace(ASK_LEAD_ZH, "").replace(ASK_LEAD_EN, "").trim();
  const forms = [...new Set([raw, bare, bare.replace(ASK_TAIL, "").trim(), raw.replace(ASK_TAIL, "").trim()])].filter(Boolean);
  const nospace = (s: string) => /[一-鿿]/.test(s) ? s.replace(/\s+/g, "") : s;
  for (const [names, tex] of FORMULAS) {
    for (const n of names) {
      if (forms.some(f => f === n || nospace(f) === nospace(n))) {
        return { name: names[0], tex, display: tex.includes("\n") || tex.includes("\\begin{") };
      }
    }
  }
  return null;
}
