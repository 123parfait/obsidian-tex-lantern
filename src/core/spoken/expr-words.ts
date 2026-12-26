// The words and small helpers of readExpr (expr.ts): operators, stop words, joiners, brackets.
import { ATOMS, FUNCS, GREEK, RELATIONS } from "./data/words";
export { ATOMS, FUNCS, GREEK, RELATIONS };

export const byLength = (o: Record<string, string>) => Object.keys(o).sort((a, b) => b.length - a.length);
export const JOINER_KEYS = ["并且", "而且", "同时", "或者", "且", "或", "and", "or"];
export const GREEK_KEYS = byLength(GREEK), ATOM_KEYS = byLength(ATOMS), FUNC_KEYS = byLength(FUNCS);
export const REL_KEYS = byLength(RELATIONS);
/** "sinx", "lnx": a function name with a one-letter argument right after it. */
export const FUNC_GLUED = new RegExp(`^(${FUNC_KEYS.filter(k => /^[a-z]+$/.test(k)).join("|")})(?=[A-Za-z](?![A-Za-z]))`);
export const unwrap = (t: string) => /^\((.*)\)$/.test(t) && balanced(t.slice(1, -1)) ? t.slice(1, -1) : t;
export const balanced = (t: string) => { let d = 0; for (const c of t) { if (c === "(") d++; if (c === ")" && --d < 0) return false; } return d === 0; };
export const join = (a: string, b: string) => (/\\[A-Za-z]+$/.test(a) && /^[A-Za-z0-9]/.test(b)) || (/\d$/.test(a) && /^\d/.test(b)) ? a + " " + b : a + b;
export const group = (t: string) => t.length === 1 ? t : `{${t}}`;
/** x^{n}; a fraction or anything with an operator in it gets brackets first: \left(\frac{1}{n}\right)^{n}. */
export const pow = (x: string, n: string) => {
  if (/^\(.*\)$/.test(x) && balanced(x.slice(1, -1))) return /\\frac/.test(x) ? `\\left(${x.slice(1, -1)}\\right)^{${n}}` : `${x}^{${n}}`;
  return /^\\frac|^\\sqrt\[|[ +-]/.test(x) ? `\\left(${x}\\right)^{${n}}` : `${x}^{${n}}`;
};

export const SUM_OPS: Record<string, string> = { 加上: "+", 加: "+", "+": "+", plus: "+", 减去: "-", 减: "-", "-": "-", minus: "-", 正负: "\\pm", "±": "\\pm", "plus or minus": "\\pm" };
export const MUL_OPS: Record<string, string> = { 并上: "\\cup", 交上: "\\cap", 乘以: "*", 乘: "*", "*": "*", times: "*", "multiplied by": "*", 点乘: "\\cdot", 点积: "\\cdot", dot: "\\cdot", 叉乘: "\\times", 叉积: "\\times", cross: "\\times" };
export const DIV_OPS = ["除以", "/", "divided by", "over"];
/** Words that end a run of parts side by side. */
/** "a叉乘b的模": the size of b, or of a×b? In words it usually means all of it, but that is a guess: no answer. */
export const sizeOfLast = (src: string) => /的(?:模|绝对值|长度|大小)$/.test(src.trim());
export const STOPS = [")", "]", "|", "次方", "次幂", "次", "的", "分之", "从", "到", "时", "当", "在", "对", "趋于", "和", "与", "from", "to", "as", "of", "with"];
/** Between two conditions: "a大于0且b大于0" → a > 0, b > 0. */
export const JOINERS: Record<string, string> = { 并且: ", \\quad ", 而且: ", \\quad ", 且: ", \\quad ", 同时: ", \\quad ", and: ", \\quad ", 或者: " \\quad \\text{或} \\quad ", 或: " \\quad \\text{或} \\quad ", or: " \\quad \\text{or} \\quad " };

