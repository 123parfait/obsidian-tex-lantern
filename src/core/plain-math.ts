// Math typed as plain text, before any $ — "3平方+2平方", "x平方+y平方=z平方", "a/b", "根号2", "6 除以 3",
// "sqrt3", "frac12", "sin(x)", "pi r^2" — found as one whole expression at the end of the line and turned into a formula.
// Only short, sure cases are done here. Long or messy ones ("三十除以12，除以16乘以300=200") are left to AI: without
// AI there is no hint at all, never one that turns only the last part into a formula.
import { fixZhTypos, nearestWord } from "./fuzzy";
import { capitalsInSentence, namesWithSlash } from "./names";

const GREEK = "alpha|beta|gamma|delta|epsilon|varepsilon|theta|lambda|mu|pi|rho|sigma|tau|phi|varphi|omega|eta|xi|psi";
const FUNCS = "sin|cos|tan|cot|log|ln|exp";
const ARG = String.raw`(?:\d+(?:\.\d+)?|[A-Za-z]|\([^()]*\))`;
// Command names written without the backslash, only where they are clearly math (followed by a number or brackets)
const CMDLIKE = String.raw`(?:sqrt\s*${ARG}|frac\d\d|(?:${FUNCS})\s*(?:\([^()]*\)|[A-Za-z0-9]+))`;
// "f(x)" is one thing; else letters and digits, or brackets
const SIMPLE = String.raw`(?:[A-Za-z]\([^()=<>]*\)|[A-Za-z0-9.π]+|\([^()]*\))`;
const OPERAND = `(?:${CMDLIKE}|${SIMPLE})`;
const POST = "(?:的?平方|的?立方|开根号| ?squared| ?cubed)";
const PRE = "(?:开根号|根号)";
const OP_WORDS = "大于等于|小于等于|不等于|大于|小于|等于|除以|乘以|加上|减去|加|减";
const OP = String.raw`(?:\s*(?:<=|>=|!=|[+\-*/=<>^_]|${OP_WORDS})\s*)`;
// "pi r^2": a Greek letter name may stand right before the next part, with a space
const TERM = `(?:(?:${GREEK})\\s+)?(?:${PRE})?${OPERAND}(?:${POST})*`;
const EXPR = new RegExp(`(${TERM}(?:${OP}${TERM})*)$`);

const strip = (x: string) => x.startsWith("(") && x.endsWith(")") ? x.slice(1, -1) : x;

const NUMERALS = "零一二两三四五六七八九十百千万";
// Command names with one letter wrong or two letters swapped ("sqrr3", "frca12"): the length stays the same
const CMD_NAMES = ["sqrt", "frac"];
function fixCmdTypos(text: string): { text: string; fixed: [string, string][] } {
  const fixed: [string, string][] = [];
  const out = text.replace(/(^|[^A-Za-z\\])([a-z]{4})(?=\s*[\d(])/g, (all, b: string, w: string) => {
    const good = nearestWord(w, CMD_NAMES);
    if (!good || good.length !== w.length) return all;
    fixed.push([w, good]);
    return b + good;
  });
  return { text: out, fixed };
}

/**
 * Full-width digits, letters and math signs read as their plain twins (３平方＋４平方 = 3平方+4平方), × as * and ÷ as /
 * (user review, 0.5.0: "3平方＋4平方" was wrapped only from 4平方). One character for one: positions stay the same.
 * Full-width commas and full stops stay: they end a phrase in Chinese.
 */
export function halfWidth(text: string): string {
  return text.replace(/[０-９Ａ-Ｚａ-ｚ＋－＊／＝＾（）＜＞．×÷]/g, c => c === "×" ? "*" : c === "÷" ? "/" : String.fromCharCode(c.charCodeAt(0) - 0xfee0));
}

/** Typos fixed before reading plain-text math; the text keeps its length, so positions stay the same. */
export function fixTypos(text: string): { text: string; fixed: [string, string][] } {
  const zh = fixZhTypos(halfWidth(text)), en = fixCmdTypos(zh.text);
  return { text: en.text, fixed: [...zh.fixed, ...en.fixed] };
}

/**
 * The math expression at the end of `before` as a formula, or null. start = where it begins in `before`.
 * fixed = typos it read past ("平放" → "平方"), so the hint can show the right way to write them.
 */
export function plainMath(raw: string): { start: number; tex: string; square: "" | "2" | "3"; fixed: [string, string][] } | null {
  const { text: before, fixed } = fixTypos(raw.slice(-200));
  const offset = raw.length - before.length;
  const m = before.match(EXPR);
  if (!m || m.index === undefined) return null;
  const src = m[1];
  const start = m.index;
  const pre = before.slice(0, start);
  if (/[A-Za-z0-9.π]$/.test(pre)) return null;
  if (partOfLonger(pre)) return null;
  const words = new RegExp(`${POST}|${PRE}|${OP_WORDS}`).test(src) || new RegExp(`^${CMDLIKE}$|${CMDLIKE}`).test(src) && /sqrt|frac\d|\(|\d/.test(src);
  const symbols = /[+*/=^_<>]/.test(src);
  const minus = /\d\s*-\s*\d|\s-\s/.test(src);
  if (!words && !symbols && !minus) return null;                       // a lone number or word
  if (/:\/\/|www\./.test(before)) return null;                          // web addresses
  if (FILE_PATH.test((pre.match(/\S*$/)?.[0] ?? "") + src)) return null;  // file paths: D:\notes\draft.md, ~/notes/a.md
  if (/^[A-Za-z]{2,}_[A-Za-z]{2,}$/.test(src)) return null;             // snake_case names
  if (namesWithSlash(src) || (src.length === 3 && capitalsInSentence(before))) return null; // and/or, TCP/IP, "检查 I/O"
  if (/^\d+[/-]\d+[/-]\d+$/.test(src)) return null;                     // dates 2026-12-13, 12/13/2026
  if (/^\d+(-\d+)+$/.test(src) && (/^\d{3,}-0/.test(src) || PHONE.test(pre))) return null; // phone numbers 138-0000-0000
  if (/^\d+(\.\d+)?\s*\/\s*\d+$/.test(src) && SCORE.test(pre)) return null;   // scores: 得分 70/100, rated 4/5
  if (!words && !symbols && /^[A-Za-z]+-\d+$/.test(src)) return null;   // names like COVID-19
  const only = src.match(new RegExp(`^(${OPERAND})(的?平方|的?立方| ?squared| ?cubed)$`));
  const used = fixed.filter(([, good]) => src.includes(good));
  return { start: start + offset, tex: toTex(src), square: only ? (/平方|squared/.test(only[2]) ? "2" : "3") : "", fixed: used };
}

/**
 * The same, and the equations right before it that belong to it: "设x=3，y=4" is x=3 and y=4, each a formula of its own
 * with the comma between them left as text (null = nothing before it).
 */
export function mathChain(raw: string, last: { start: number; tex: string }): { start: number; tex: string } | null {
  let { start, tex } = last;
  for (let n = 0; n < 4 && /=/.test(tex); n++) {
    const sep = /(?:\s*[，,、；]\s*|\s*和\s*)$/.exec(raw.slice(0, start)), pre = sep ? raw.slice(0, sep.index) : "", m = sep ? plainMath(pre) : null;
    if (!sep || !m || !/=/.test(m.tex) || m.fixed.length) break;
    tex = m.tex + "$" + sep[0] + "$" + tex; start = m.start;
  }
  return start === last.start ? null : { start, tex };
}

/** A file path: drive letter, folders split by \ or /, or a file name ending. */
const FILE_PATH = /^[A-Za-z]:[\\/]|^\\\\|^(~|\.{1,2})?\/[\w.-]+\/|\.(md|txt|pdf|png|jpe?g|gif|svg|js|ts|py|json|csv|docx?|xlsx?|pptx?|html?|zip|exe)$/i;

/** The text ends inside a file path ("见 D:\\notes\\log"): nothing there is math. */
export const inFilePath = (before: string): boolean => FILE_PATH.test(before.match(/\S*$/)?.[0] ?? "");

/** Words before a number that make 138-0000 a phone or ID number, not a subtraction. */
const PHONE = /(电话|手机|号码|热线|编号|学号|工号|tel|phone|fax|no\.?)\s*(是|为|[:：])?\s*$/i;

/** Words before a/b that make it a score or rating, not a fraction. */
const SCORE = /(得分|分数|成绩|评分|打分|考了|考到|拿了|满分|总分|评价|星级|score[sd]?|grade[sd]?|rat(ed|ing)|marks?|points?)\s*(是|为|了|[:：])?\s*$/i;

/** The text before the found expression is itself part of the math ("三十除以12，除以|16乘以300"): not a whole expression. */
export function partOfLonger(pre: string): boolean {
  const p = pre.trimEnd();
  if (/[+\-*/=^×÷]$/.test(p) || p.endsWith("百分之") || new RegExp(`[${NUMERALS}]$`).test(p)) return true;
  const rest = p.replace(new RegExp(`(?:${OP_WORDS})$`), "");
  // "三的三次方加上|2的平方": an operator word after a number, or after a power said in words, joins them
  return rest !== p && (new RegExp(`[0-9${NUMERALS})）π][，,、\\s]*$`).test(rest) || /(?:平方|立方|次方|次幂)$/.test(rest));
}

// ── Messy math: long plain-text math that the rules above cannot read as a whole (AI may) ──

const WORD_OPS = String.raw`除以|乘以|加上|减去|等于|大于|小于|百分之|分之|立方根|平方根|开根号|开方|根号|的?平方|的?立方|chuyi|chengyi|jiashang|jianqu|dengyu|pingfang|lifang|genhao|baifenzhi`;
const SYMBOL_OPS = String.raw`[+\-*/=^×÷]`;

/**
 * Plain-text math that is too long or messy for the rules ("三十除以12，除以16乘以300=200",
 * "30chuyi20chengyi20de pingfang ,30jiashang20", "π加上20除以百分之16乘以13立方根"), or null.
 * start = where it begins in `text`. In a formula (inMath) the whole text counts and only word operators count
 * (symbols are normal there). Ordinary sentences with a number or two are not messy math.
 */
export function messyMath(raw: string, inMath: boolean): { start: number; text: string } | null {
  const text = fixTypos(raw).text;
  let from = 0;
  if (!inMath) {
    const cut = Math.max(...["。", "！", "？", "；", ";", "!", "?", "\n", "：", ":"].map(c => text.lastIndexOf(c)));
    const clauseStart = cut + 1;
    const clause = text.slice(clauseStart);
    const sig = clause.search(new RegExp(`[0-9π]|[${NUMERALS}]+(?=${WORD_OPS}|点|[0-9])|百分之|根号`));
    if (sig < 0) return null;
    from = clauseStart + sig;
  }
  const span = text.slice(from).trimEnd();
  if (span.length < 6) return null;
  const ops = (span.match(new RegExp(inMath ? WORD_OPS : `${WORD_OPS}|${SYMBOL_OPS}`, "g")) ?? []).length;
  const wordOps = (span.match(new RegExp(WORD_OPS, "g")) ?? []).length;
  if (ops < 2 || !wordOps && !/[，,]/.test(span)) return null;
  // Ordinary words left over (not numbers, operators, letters or punctuation) → a sentence, not math
  const left = span.replace(new RegExp(WORD_OPS, "g"), " ").replace(new RegExp(`[${NUMERALS}]`, "g"), " ").replace(/[A-Za-z0-9.π+\-*/=^×÷()（）\s,，、%\\{}]/g, " ");
  if (/[^\s的]{2}/.test(left) || /[^\s]/.test(left.replace(/[的]/g, " ").replace(/[一-龥]/g, "")) ) return null;
  return { start: from, text: raw.slice(from).trimEnd() };
}

/** The whole text of a formula read as plain-text math ("3平方+4平方"), or null when it cannot be read as a whole. */
export function wholeMath(content: string): string | null {
  const { text } = fixTypos(content.trim());
  if (!text || text.includes("\\")) return null;
  const m = text.match(new RegExp(`^${TERM}(?:${OP}${TERM})*$`));
  return m ? toTex(text) : null;
}

const LEADING = new RegExp(`^(${TERM}(?:${OP}${TERM})*)`);

/**
 * A $ was just typed in front of existing text ("$|sqrt3 是结果"): the math right after the cursor, to be wrapped
 * as a whole (the closing $ goes after it, not next to the cursor). len = how many characters it covers.
 */
export function leadingMath(after: string): { len: number; tex: string } | null {
  const m = after.match(LEADING);
  if (!m || !m[1].trim()) return null;
  const src = m[1].replace(/\s+$/, "");
  if (/^[A-Za-z]{2,}$/.test(src) && !new RegExp(`^(?:${GREEK})$`).test(src)) return null; // a plain English word
  return { len: src.length, tex: toTex(src) };
}

/** Plain-text math → TeX. */
function toTex(src: string): string {
  let t = src
    .replace(/大于等于/g, " \\geq ").replace(/小于等于/g, " \\leq ").replace(/不等于/g, " \\neq ")
    .replace(/大于/g, " > ").replace(/小于/g, " < ").replace(/等于/g, " = ")
    .replace(/除以/g, " \\div ").replace(/乘以/g, " \\times ").replace(/加上|加/g, " + ").replace(/减去|减/g, " - ")
    .replace(/<=/g, " \\leq ").replace(/>=/g, " \\geq ").replace(/!=/g, " \\neq ").replace(/\*/g, " \\times ");
  t = t.replace(new RegExp(`sqrt\\s*(${ARG})`, "g"), (_a, x: string) => `\\sqrt{${strip(x)}}`);
  t = t.replace(/frac(\d)(\d)/g, "\\frac{$1}{$2}");
  t = t.replace(new RegExp(`(^|[^A-Za-z\\\\])(${FUNCS})(?![A-Za-z])\\s*`, "g"), (_a, b: string, f: string) => `${b}\\${f} `);
  t = t.replace(new RegExp(`(^|[^A-Za-z\\\\])(${GREEK})(?![A-Za-z])`, "g"), (_a, b: string, g: string) => `${b}\\${g} `).replace(/π/g, "\\pi ");
  t = t.replace(new RegExp(`${PRE}(${OPERAND})`, "g"), (_a, x: string) => `\\sqrt{${strip(x)}}`);
  t = t.replace(new RegExp(`(${OPERAND})开根号`, "g"), (_a, x: string) => `\\sqrt{${strip(x)}}`);
  t = t.replace(/的?平方| ?squared/g, "^{2}").replace(/的?立方| ?cubed/g, "^{3}");
  t = t.replace(/\^(\w{2,})/g, "^{$1}").replace(/_(\w{2,})/g, "_{$1}");
  // tidy: no space between a command and a bracket or + - = (\sin(x), \alpha+\beta)
  t = t.replace(/\s+/g, " ").replace(/ ([)}^_])/g, "$1").replace(/(\\[a-zA-Z]+) (?=[(+\-=,)<>])/g, "$1").trim();
  return t;
}
