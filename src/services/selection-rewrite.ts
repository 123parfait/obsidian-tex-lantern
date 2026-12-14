// Selected text + the AI key: AI fixes only the formatting of the selection (Markdown / LaTeX), shown as gray text.
// The five promises: keep the meaning (nothing added, solved, polished or translated); change only the selection;
// send only the selection plus where it sits (in a formula, a list, a table); nothing to fix → nothing shown;
// one Ctrl+Z undoes it (the editor applies it as one change). No Obsidian here, so it can be tested.

export const MAX_SELECTION = 2000;
export type Where = "text" | "math" | "list" | "table" | "quote";

/** Where the selection sits, from the line it starts on and the formula state there (the only context sent). */
export function whereOf(lineText: string, inMath: boolean): Where {
  if (inMath) return "math";
  if (/^\s*\|.*\|\s*$/.test(lineText)) return "table";
  if (/^\s*([-*+]\s|\d+[.)]\s)/.test(lineText)) return "list";
  if (/^\s*>/.test(lineText)) return "quote";
  return "text";
}

const WHERE: Record<Where, string> = {
  text: "It is ordinary text in a note.",
  math: "It is INSIDE a LaTeX formula: answer with LaTeX only, no $ signs.",
  list: "It is part of a Markdown list.",
  table: "It is part of a Markdown table: keep it a valid table row (| cells |).",
  quote: "It is inside a quote (lines start with >).",
};

export function selectionPrompt(selected: string, where: Where): string {
  return `You fix the FORMATTING of a piece of an Obsidian note (Markdown + LaTeX). ${WHERE[where]}
Rules, all of them:
1. Keep the meaning and the words. Do not add facts, do not solve or simplify math, do not explain, do not reword, do not translate.
2. Only change how it is written: plain-text math → LaTeX ($...$ inside a sentence, $$...$$ for a formula on its own line), broken Markdown → valid Markdown (a space after # for headings, list markers, table rows, closing ** or $), full-width symbols in syntax → normal ones.
3. If nothing needs fixing, answer with the text exactly as it is.
4. Answer with the fixed text only: no code fence, no quotes around it, no comments.

The text:
${selected}`;
}

/** Letters and CJK characters only: what the text says, without its markup. */
const words = (s: string) => s.replace(/\\[a-zA-Z]+/g, " ").replace(/[^\p{L}\p{N}]+/gu, "");

/**
 * The answer to show, or null: empty, unchanged (nothing to fix) or saying clearly more than the selection did
 * (new words = added knowledge or an explanation).
 */
export function readSelectionAnswer(raw: string, selected: string): string | null {
  let a = raw.replace(/^\s*```[a-zA-Z]*\n?/, "").replace(/\n?```\s*$/, "");
  // Keep the selection's own spaces around it
  const lead = /^\s*/.exec(selected)?.[0] ?? "", trail = /\s*$/.exec(selected)?.[0] ?? "";
  a = lead + a.trim() + trail;
  if (!a.trim() || a === selected) return null;
  const before = words(selected), after = words(a);
  const seen = new Map<string, number>();
  for (const c of before) seen.set(c, (seen.get(c) ?? 0) + 1);
  let extra = 0;
  for (const c of after) { const n = seen.get(c) ?? 0; if (n > 0) seen.set(c, n - 1); else extra++; }
  // Math words become symbols (平方 → ^2), so fewer words is fine; many new ones is not
  if (extra > Math.max(6, before.length * 0.3)) return null;
  if (dropsText(selected, a)) return null;
  return a;
}

// Words that turn into symbols when math is written as LaTeX (平方 → ^2, over → \frac): they may disappear.
const MATH_ZH = /平方|立方|次方|次幂|根号|开方|分之|除以|乘以|加上|减去|不等于|约等于|大于等于|小于等于|等于|大于|小于|绝对值|括号|上标|下标|分数|积分|求和|极限|趋近于|无穷|阿尔法|贝塔|伽马|德尔塔|西格玛|[乘除加减的是和与左右零一二三四五六七八九十百千两半派]/g;
const MATH_EN = /\b(squared|cubed|square|root|sqrt|over|divided|by|times|plus|minus|equals?|to|power|of|the|frac|fraction|half|third|quarter|zero|one|two|three|four|five|six|seven|eight|nine|ten|greater|less|than|alpha|beta|gamma|delta|sigma|theta|lambda|mu|pi|sum|integral|limit|infinity|sub|sup|is|and)\b/gi;
const NOT_ZH = /[不没无非未别勿]/g;
const NOT_EN = /\b(not|no|never|none|without)\b|n't/gi;
const count = (s: string, re: RegExp) => (s.match(re) ?? []).length;

/**
 * Did the answer lose some of what the selection said? Every number, every sign (changesMath) and "not / 没" must
 * all still be there, and apart
 * from math words that become symbols, hardly a letter may go missing ("##结论 实验没有通过" → "## 结论" is refused).
 */
export function dropsText(selected: string, answer: string): boolean {
  if (changesMath(selected, answer)) return true;
  const plain = (t: string) => t.replace(MATH_ZH, " ").replace(MATH_EN, " ");
  // 不等于 is math, not a "not": take the math words out before counting
  const sel = plain(selected), ans = answer.replace(MATH_ZH, " ").replace(/\\(?:neq?|not\w*)/g, " ");
  if (count(ans, NOT_ZH) < count(sel, NOT_ZH) || count(answer, NOT_EN) < count(sel, NOT_EN)) return true;
  const left = new Map<string, number>();
  for (const c of words(answer)) left.set(c, (left.get(c) ?? 0) + 1);
  let missing = 0;
  const kept = words(sel);
  for (const c of kept) { const n = left.get(c) ?? 0; if (n > 0) left.set(c, n - 1); else missing++; }
  return missing > Math.max(1, kept.length * 0.1);
}

// The same math written as words, plain text or LaTeX, brought to one set of signs so they can be counted:
// 加 / plus / + → "+", 除以 / over / \frac / / → "÷", 不等于 / \neq / != → "≠" …
const SIGNS: [RegExp, string][] = [
  [/^\s*(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s*)?/gm, " "],           // list markers and to-do boxes
  [/^\s*\|?\s*:?-{3,}.*$|^\s*(?:-{3,}|\*{3,})\s*$/gm, " "],    // table | --- | lines, horizontal rules
  [/\*\*|__/g, " "],                                                 // bold
  [/([A-Za-z]{2,})-(?=[A-Za-z]{2,})/g, "$1 "],                         // three-phase: a word, not a minus
  [/\\(?:leq?|leqslant)\b|<=|小于等于|less than or equal to/gi, "≤"],
  [/\\(?:geq?|geqslant)\b|>=|大于等于|greater than or equal to/gi, "≥"],
  [/\\(?:neq?)\b|!=|不等于|not equal to/gi, "≠"],
  [/\\(?:approx|simeq)\b|约等于/g, "≈"],
  [/\\(?:times|cdot)\b|乘以|乘|\btimes\b|\*/gi, "×"],
  [/\\(?:d|t)?frac\b|\\div\b|除以|分之|除|\bdivided by\b|\bover\b|\//gi, "÷"],
  [/\\pm\b|正负/g, "±"],
  [/等于|\bequals?\b|\bis equal to\b/gi, "="],
  [/大于|\bgreater than\b|\\gt\b/gi, ">"],
  [/小于|\bless than\b|\\lt\b/gi, "<"],
  [/加上|加|\bplus\b/gi, "+"],
  [/减去|减|\bminus\b|−/gi, "-"],
];
const signsOf = (t: string) => SIGNS.reduce((x, [re, to]) => x.replace(re, to), t);
/** Whole numbers as written: "12", "1.5" (12 must not become 21, 1.5 not 15). */
const numbers = (t: string) => t.match(/\d+(?:\.\d+)?/g) ?? [];

/**
 * Did the answer change the math? Every number of the selection must still be there whole, and the signs must
 * match: as many +, -, =, ≠, <, >, ≤, ≥, ±, ÷ as before (x+1 → x-1 is refused). × may go (2 乘 x → 2x).
 * Writing the same thing another way is fine: 平方 → ^2, 除以 2 → \frac{}{2}, 不等于 → \neq.
 */
export function changesMath(selected: string, answer: string): boolean {
  const have = new Map<string, number>();
  for (const n of numbers(answer)) have.set(n, (have.get(n) ?? 0) + 1);
  for (const n of numbers(selected)) { const k = have.get(n) ?? 0; if (!k) return true; have.set(n, k - 1); }
  const a = signsOf(selected), b = signsOf(answer);
  for (const sign of "+-=≠<>≤≥±÷") if (count(a, new RegExp("\\" + sign, "g")) !== count(b, new RegExp("\\" + sign, "g"))) return true;
  return count(b, /×/g) > count(a, /×/g);
}
