// Whole requests with a fixed shape that the expression reader does not cover (used by index.ts before it):
// choose / arrange ("C n k", "n选k", "从n个里选k个", "A n m"), conditional probability ("A发生的条件下B的概率"),
// "1到n的和", "y是x的函数", "x属于0到1", "存在x使得…", "对任意x都有…", and math already typed in symbols
// ("P(A|B)", "f:A→B"). Each piece inside is read in full like everything else (read), or there is no answer.

type Read = (text: string) => string | null;
const N = "([A-Za-z0-9]{1,3})";
const both = (a: string | null, b: string | null, f: (a: string, b: string) => string) => a !== null && b !== null ? f(a, b) : null;

/** A number with a unit that is hard to type. */
const UNITS: Record<string, string> = { 摄氏度: "^\\circ\\mathrm{C}", 华氏度: "^\\circ\\mathrm{F}", 微米: "\\,\\mu\\mathrm{m}", 微秒: "\\,\\mu\\mathrm{s}", 微升: "\\,\\mu\\mathrm{L}", 微克: "\\,\\mu\\mathrm{g}", 微法: "\\,\\mu\\mathrm{F}", 毫安: "\\,\\mathrm{mA}", 欧姆: "\\,\\Omega", 千欧: "\\,\\mathrm{k}\\Omega" };

const RULES: [RegExp, (m: RegExpExecArray, read: Read) => string | null][] = [
  [new RegExp(`^(?:组合数\\s*C?|C)(?:\\s*_\\s*|\\s+)\\{?${N}\\}?(?:\\s*\\^\\s*|\\s+)\\{?${N}\\}?$`), m => `\\binom{${m[1]}}{${m[2]}}`],
  [new RegExp(`^(-?\\d+(?:\\.\\d+)?)\\s*(${Object.keys(UNITS).join("|")})$`), m => m[1] + UNITS[m[2]]],
  [new RegExp(`^${N}\\s*选\\s*${N}$`), m => `\\binom{${m[1]}}{${m[2]}}`],
  [new RegExp(`^从\\s*${N}\\s*个(?:里|中|当中)?(?:选|取|挑)出?\\s*${N}\\s*个$`), m => `\\binom{${m[1]}}{${m[2]}}`],
  [new RegExp(`^(?:排列数\\s*A?|A)(?:\\s*_\\s*|\\s+)\\{?${N}\\}?(?:\\s*\\^\\s*|\\s+)\\{?${N}\\}?$`), m => `A_{${m[1]}}^{${m[2]}}`],
  [/^(?:在)?(.+?)(?:发生)?的条件下[，,]?\s*(.+?)(?:发生)?的概率$/, (m, r) => both(r(m[2]), r(m[1]), (b, a) => `P(${b} \\mid ${a})`)],
  [/^已知(.+?)(?:发生)?[，,]\s*(.+?)(?:发生)?的概率$/, (m, r) => both(r(m[2]), r(m[1]), (b, a) => `P(${b} \\mid ${a})`)],
  [new RegExp(`^${N}到${N}的(?:和|总和|累加)$`), m => { const v = /i/.test(m[1] + m[2]) ? "k" : "i"; return `\\sum_{${v}=${m[1]}}^{${m[2]}} ${v}`; }],
  [/^([A-Za-z])是([A-Za-z])的函数$/, m => `${m[1]} = f(${m[2]})`],
  [/^(.+?)属于(.+?)到(.+)$/, (m, r) => { const x = r(m[1]), a = r(m[2]), b = r(m[3]); return x !== null && a !== null && b !== null ? `${x} \\in [${a}, ${b}]` : null; }],
  [/^存在(.+?)[，,]?\s*(?:使得|使|满足)(.+)$/, (m, r) => both(r(m[1]), r(m[2]), (x, p) => `\\exists ${x},\\ ${p}`)],
  [/^对(?:于)?(?:任意|所有|每个|每一个)(.+?)[，,]?\s*(?:都有|有|都满足|满足)(.+)$/, (m, r) => both(r(m[1]), r(m[2]), (x, p) => `\\forall ${x},\\ ${p}`)],
];

/** Math already typed in symbols: P(A|B) → P(A \mid B), f:A→B → f\colon A \to B, x->0 → x \to 0. */
function typed(t: string): string | null {
  if (!/^[A-Za-z0-9\s()|^_+\-*/=<>,.[\]{}\\:→]+$/.test(t) || !/[A-Za-z]/.test(t) || !/[()|^_=<>:→]|->/.test(t)) return null;
  const out = t.trim()
    .replace(/\(([^()|]+)\|([^()|]+)\)/g, (_, a: string, b: string) => `(${a.trim()} \\mid ${b.trim()})`)
    .replace(/^([A-Za-z])\s*:\s*/, "$1\\colon ")
    .replace(/\s*(?:→|->)\s*/g, " \\to ");
  return out === t.trim() ? null : out; // nothing to change: the expression reader has it
}

export function special(t: string, read: Read): string | null {
  for (const [re, f] of RULES) {
    const m = re.exec(t);
    if (m) { const out = f(m, read); if (out !== null) return out; }
  }
  return typed(t);
}

/** "e的iπ" said without 次方: e to that power (only e, where "的" before a power is the usual way to say it). */
export const ePower = (t: string) => /e的.*(次方|次幂|平方|立方)/.test(t) ? t
  : t.replace(/(^|[加减乘除于是])e的([A-Za-z0-9πα-ω负]+?)(?=加|减|乘|除|等于|$)/g, "$1e的$2次方");
