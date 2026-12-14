// Reading one expression said in plain words (used by spoken.ts): sums of products of powers, with word operators,
// functions, Greek letters, fractions in Chinese order, roots, marks over letters. Fails (null) on any word it does not know.
import { ATOMS, FUNCS, GREEK, RELATIONS } from "./data/words";
import { Reader, cnNumber } from "./text";

const byLength = (o: Record<string, string>) => Object.keys(o).sort((a, b) => b.length - a.length);
export const JOINER_KEYS = ["并且", "而且", "同时", "或者", "且", "或", "and", "or"];
const GREEK_KEYS = byLength(GREEK), ATOM_KEYS = byLength(ATOMS), FUNC_KEYS = byLength(FUNCS);
export const REL_KEYS = byLength(RELATIONS);
/** "sinx", "lnx": a function name with a one-letter argument right after it. */
const FUNC_GLUED = new RegExp(`^(${FUNC_KEYS.filter(k => /^[a-z]+$/.test(k)).join("|")})(?=[A-Za-z](?![A-Za-z]))`);
const unwrap = (t: string) => /^\((.*)\)$/.test(t) && balanced(t.slice(1, -1)) ? t.slice(1, -1) : t;
const balanced = (t: string) => { let d = 0; for (const c of t) { if (c === "(") d++; if (c === ")" && --d < 0) return false; } return d === 0; };
const join = (a: string, b: string) => (/\\[A-Za-z]+$/.test(a) && /^[A-Za-z0-9]/.test(b)) || (/\d$/.test(a) && /^\d/.test(b)) ? a + " " + b : a + b;
const group = (t: string) => t.length === 1 ? t : `{${t}}`;
/** x^{n}; a fraction or anything with an operator in it gets brackets first: \left(\frac{1}{n}\right)^{n}. */
const pow = (x: string, n: string) => {
  if (/^\(.*\)$/.test(x) && balanced(x.slice(1, -1))) return /\\frac/.test(x) ? `\\left(${x.slice(1, -1)}\\right)^{${n}}` : `${x}^{${n}}`;
  return /^\\frac|^\\sqrt\[|[ +-]/.test(x) ? `\\left(${x}\\right)^{${n}}` : `${x}^{${n}}`;
};

const SUM_OPS: Record<string, string> = { 加上: "+", 加: "+", "+": "+", plus: "+", 减去: "-", 减: "-", "-": "-", minus: "-", 正负: "\\pm", "±": "\\pm", "plus or minus": "\\pm" };
const MUL_OPS: Record<string, string> = { 并上: "\\cup", 交上: "\\cap", 乘以: "*", 乘: "*", "*": "*", times: "*", "multiplied by": "*", 点乘: "\\cdot", 点积: "\\cdot", dot: "\\cdot", 叉乘: "\\times", 叉积: "\\times", cross: "\\times" };
const DIV_OPS = ["除以", "/", "divided by", "over"];
/** Words that end a run of parts side by side. */
/** "a叉乘b的模": the size of b, or of a×b? In words it usually means all of it, but that is a guess: no answer. */
const sizeOfLast = (src: string) => /的(?:模|绝对值|长度|大小)$/.test(src.trim());
const STOPS = [")", "]", "|", "次方", "次幂", "次", "的", "分之", "从", "到", "时", "当", "在", "对", "趋于", "和", "与", "from", "to", "as", "of", "with"];
/** Between two conditions: "a大于0且b大于0" → a > 0, b > 0. */
export const JOINERS: Record<string, string> = { 并且: ", \\quad ", 而且: ", \\quad ", 且: ", \\quad ", 同时: ", \\quad ", and: ", \\quad ", 或者: " \\quad \\text{或} \\quad ", 或: " \\quad \\text{或} \\quad ", or: " \\quad \\text{or} \\quad " };

/** Expressions: sums of products of powers, with plain-word operators. */
class Expr extends Reader {
  sum(): string | null {
    let left = this.product();
    if (left === null) return null;
    for (;;) {
      const op = this.eat(...Object.keys(SUM_OPS));
      if (op === null) return left;
      const from = this.i;
      const right = this.product();
      if (right === null || sizeOfLast(this.s.slice(from, this.i))) return null;
      // "x减1的平方": (x-1)² or x-1²? Not sure: no answer, AI can ask the text around it. After a power said the same
      // way ("3的三次方加上2的平方", "x的平方加1的平方") the two are parallel: each power is its own
      // Only the usual case is unsure: a letter, then a small number squared or cubed ("50减去三的十次方" is clear)
      if (/^\d\^(?:\{[23]\}|[23])$/.test(right) && /[A-Za-z]$/.test(left)) return null;
      left = `${left} ${SUM_OPS[op]} ${right}`;
    }
  }

  product(): string | null {
    // done = everything up to the last × or ·; parts = the term being built, side by side ("L", "di").
    // 除以 divides the whole term ("2x除以3"), a slash only the last part ("L di/dt" → L\frac{di}{dt})
    let done = "";
    const first = this.unary();
    if (first === null) return null;
    let parts = [first];
    const cur = () => parts.reduce(join);
    for (;;) {
      const at = this.i;
      const div = this.eat(...DIV_OPS);
      if (div) {
        // "1除以ωC" = 1/(ωC): in words the divisor is the whole term after it; "1/2x" keeps the slash to the next part
        const right = div === "除以" ? this.term() : this.unary();
        if (right === null) return null;
        const top = div === "/" ? parts.pop()! : cur();
        if (div !== "/") parts = [];
        const neg = /^-[^ ]+$/.test(top); // -t/τ → -\frac{t}{τ}
        parts.push(`${neg ? "-" : ""}\\frac{${unwrap(neg ? top.slice(1) : top)}}{${unwrap(right)}}`);
        continue;
      }
      if (this.eat("choose")) {
        const right = this.unary();
        if (right === null) return null;
        parts = [`\\binom{${cur()}}{${right}}`];
        continue;
      }
      const op = this.eat(...Object.keys(MUL_OPS));
      if (op) {
        const from = this.i;
        const right = this.unary();
        if (right === null || sizeOfLast(this.s.slice(from, this.i))) return null;
        const left = cur();
        const sym = MUL_OPS[op] !== "*" ? MUL_OPS[op] : /\d$/.test(left) && /^\d/.test(right) ? "\\times" : "\\cdot";
        done += `${left} ${sym} `;
        parts = [right];
        continue;
      }
      // Side by side: "2x", "a b", "2 sin x"
      if (this.done() || this.peekWord([...Object.keys(SUM_OPS), ...REL_KEYS, ...JOINER_KEYS, ...STOPS])) { this.i = at; return done + cur(); }
      const right = this.unary();
      if (right === null) { this.i = at; return done + cur(); }
      if (/\d$/.test(parts[parts.length - 1]) && /^\d/.test(right)) return null; // "2 3": not sure what is meant
      parts.push(right);
    }
  }


  /** Parts side by side with no operator between them: "ωC", "2πf". */
  term(): string | null {
    let t = this.unary();
    if (t === null) return null;
    for (;;) {
      const at = this.i;
      if (this.done() || this.peekWord([...Object.keys(SUM_OPS), ...Object.keys(MUL_OPS), ...DIV_OPS, ...REL_KEYS, ...JOINER_KEYS, ...STOPS])) return t;
      const next = this.unary();
      if (next === null || (/\d$/.test(t) && /^\d/.test(next))) { this.i = at; return t; }
      t = join(t, next);
    }
  }

  unary(): string | null {
    if (this.eat("负", "-", "minus", "negative")) { const u = this.unary(); return u === null ? null : "-" + u; }
    if (this.eat("正负", "±", "plus or minus")) { const u = this.unary(); return u === null ? null : "\\pm " + u; }
    if (this.eat("根号下")) { const u = this.sum(); return u === null ? null : `\\sqrt{${unwrap(u)}}`; }
    if (this.eat("三次根号", "立方根", "cube root of", "the cube root of", "cbrt")) { const u = this.unary(); return u === null ? null : `\\sqrt[3]{${unwrap(u)}}`; }
    if (this.eat("根号", "开根号", "sqrt", "square root of", "the square root of", "root of")) {
      const u = this.unary();
      // "根号x平方加y平方": the root of all of it, or of x² only? Not sure: no answer (根号下… says it clearly)
      // A number is clear though: "根号二加一" is √2 + 1, and "根号二的立方" is the same number either way
      if (u === null || (!u.startsWith("(") && !/^\d+(?:\.\d+)?(?:\^(?:\{[^{}]*\}|\w))?$/.test(u) && this.peekWord(Object.keys(SUM_OPS)))) return null;
      return `\\sqrt{${unwrap(u)}}`;
    }
    if (this.eat("the square of", "square of")) { const u = this.unary(); return u === null ? null : pow(u, "2"); }
    if (this.eat("absolute value of", "the absolute value of")) { const u = this.unary(); return u === null ? null : `\\left|${unwrap(u)}\\right|`; }
    if (this.eat("natural log of", "the natural log of", "natural logarithm of")) { const u = this.unary(); return u === null ? null : `\\ln ${u}`; }
    if (this.eat("log base")) { const b = this.primary(); const u = b !== null && this.eat("of") ? this.unary() : null; return u === null ? null : `\\log_${group(b!)} ${u}`; }
    if (this.eat("average of", "the average of", "mean of", "the mean of")) { const u = this.primary(); return u === null ? null : `\\bar{${u}}`; }
    if (this.eat("三角形", "triangle")) { const u = /^\s*([A-Z]{3})(?![A-Za-z])/.exec(this.s.slice(this.i)); if (!u) return null; this.i += u[0].length; return `\\triangle ${u[1]}`; }
    if (this.eat("角", "angle")) { const u = /^\s*([A-Z]{1,3}|\d+)(?![A-Za-z])/.exec(this.s.slice(this.i)); if (!u) return null; this.i += u[0].length; return this.postfix(`\\angle ${u[1]}`); }
    if (this.eat("对任意", "对于任意", "任意", "for all")) { const u = this.unary(); return u === null ? null : "\\forall " + u; }
    if (this.eat("存在", "there exists")) { const u = this.unary(); return u === null ? null : "\\exists " + u; }
    if (this.eat("矩阵", "函数")) { const u = this.primary(); return u === null || !/^[A-Za-z]/.test(u) ? null : this.postfix(u); } // "矩阵A的转置"
    if (this.eat("求和", "sum of")) { const u = this.term(); return u === null ? null : "\\sum " + u; }
    if (this.eat("绝对值", "abs")) { const u = this.unary(); return u === null ? null : `\\left|${unwrap(u)}\\right|`; }
    if (this.eat("向量", "vector")) { const u = this.primary(); return u === null ? null : this.postfix(`\\vec{${u}}`); }
    const top = this.fraction();
    if (top === null) return null;
    return this.postfix(top);
  }

  /** "A分之B" (Chinese order: the bottom first) → B/A; "百分之5" → 5\%. */
  fraction(): string | null {
    if (this.eat("百分之")) { const n = this.primary(); return n === null ? null : n + "\\%"; }
    const at = this.i;
    const bottom = this.primary();
    if (bottom === null) return null;
    if (!this.eat("分之")) { this.i = at; const p = this.primary(); return p; }
    const top = this.primary();
    return top === null ? null : `\\frac{${unwrap(top)}}{${unwrap(bottom)}}`;
  }
  private unaryNoFraction(): string | null {
    if (this.eat("负", "-")) { const u = this.unaryNoFraction(); return u === null ? null : "-" + u; }
    const p = this.primary();
    return p === null ? null : this.postfix(p);
  }

  postfix(base: string): string | null {
    let x = base;
    for (;;) {
      const at = this.i;
      if (this.eat("的平方", "平方", "squared")) { x = pow(x, "2"); continue; }
      if (this.eat("的立方", "立方", "cubed")) { x = pow(x, "3"); continue; }
      if (this.peekWord(["方程", "方差", "方向", "方法", "方阵", "方框"]) === null && this.eat("方")) { x = pow(x, "2"); continue; } // "a方加b方"
      if (this.eat("的行列式")) { x = `\\det ${x}`; continue; }
      if (this.eat("值")) continue; // "p值"
      if (this.eat("的平方根", "开根号", "开方")) { x = `\\sqrt{${unwrap(x)}}`; continue; }
      if (this.eat("的立方根", "的三次方根")) { x = `\\sqrt[3]{${unwrap(x)}}`; continue; }
      if (this.eat("的倒数")) { x = `\\frac{1}{${unwrap(x)}}`; continue; }
      if (this.eat("的绝对值", "的模", "的长度", "的大小")) { x = `\\left|${unwrap(x)}\\right|`; continue; }
      if (this.eat("的转置", "转置", "transpose")) { x = `${x}^{T}`; continue; }
      if (this.eat("的逆矩阵", "的逆", "inverse")) { x = `${x}^{-1}`; continue; }
      if (this.eat("的共轭", "共轭")) { x = `\\overline{${x}}`; continue; }
      if (this.eat("的阶乘", "阶乘", "!", "factorial")) { x = `${x}!`; continue; }
      if (this.eat("拔", "bar")) { x = `\\bar{${x}}`; continue; }
      if (this.s.slice(this.i).trim() === "dot") { this.i = this.s.length; x = `\\dot{${x}}`; continue; }
      if (this.eat("帽", "hat")) { x = `\\hat{${x}}`; continue; }
      if (this.eat("两撇", "双撇", "''")) { x = `${x}''`; continue; }
      if (this.eat("撇", "prime", "'")) { x = `${x}'`; continue; }
      if (this.eat("两点")) { x = `\\ddot{${x}}`; continue; }
      if (this.peekWord(["点乘", "点积"]) === null && this.eat("点")) { x = `\\dot{${x}}`; continue; }
      if (this.eat("波浪", "tilde")) { x = `\\tilde{${x}}`; continue; }
      if (this.eat("向量")) { x = `\\vec{${x}}`; continue; }
      if (this.eat("度", "°", "degrees")) { x = `${x}^{\\circ}`; continue; }
      if (this.eat("下标", "_", "sub")) { const s = this.script(); if (s === null) return null; x = `${x}_${group(s)}`; continue; }
      if (this.eat("上标", "^", "to the power of", "to the")) { const s = this.script(); if (s === null) return null; x = /^\\frac/.test(x) ? pow(x, s) : `${x}^${group(s)}`; continue; }
      // "的 n 次方" / "的负 x 次方": anything up to 次方
      if (this.eat("的")) {
        const e = this.sum();
        if (e !== null && this.eat("次方", "次幂", "次")) { x = pow(x, unwrap(e)); continue; }
      }
      this.i = at;
      return x;
    }
  }

  /** What goes in a sub- or superscript: a number, a letter or two, a bracket, or -something. */
  script(): string | null {
    this.sp();
    if (this.eat("{")) { const e = this.sum(); return e !== null && this.eat("}") ? e : null; }
    if (this.eat("负", "-", "minus", "negative")) { const p = this.script(); return p === null ? null : "-" + p; }
    const m = /^(?:\d+(?:\.\d+)?|[A-Za-z]{1,2}(?![A-Za-z]))/.exec(this.s.slice(this.i));
    if (m) { this.i += m[0].length; return m[0]; }
    const p = this.primary();
    return p === null ? null : unwrap(p);
  }

  primary(): string | null {
    this.sp();
    const rest = this.s.slice(this.i);
    let m: RegExpExecArray | null;
    if ((m = /^\d+(?:\.\d+)?/.exec(rest))) { this.i += m[0].length; return m[0]; }
    if ((m = /^[零一二两三四五六七八九十百千万]+/.exec(rest))) { this.i += m[0].length; return String(cnNumber(m[0])); }
    // LaTeX typed directly: \frac{a}{b}, \alpha
    if ((m = /^\\[A-Za-z]+(?:\{[^{}]*\})*/.exec(rest))) { this.i += m[0].length; return m[0]; }
    if (this.eat("(", "（")) { const e = this.sum(); return e !== null && this.eat(")", "）") ? `(${e})` : null; }
    if (this.eat("[")) { const e = this.sum(); return e !== null && this.eat("]") ? `[${e}]` : null; }
    if (this.eat("|")) { const e = this.sum(); return e !== null && this.eat("|") ? `\\left|${e}\\right|` : null; }
    const atom = this.peekWord(ATOM_KEYS);
    if (atom) { this.i += atom.length; return ATOMS[atom]; }
    const f = this.peekWord(FUNC_KEYS) ?? FUNC_GLUED.exec(rest)?.[1];
    if (f) return this.func(f);
    if (this.eat("以")) return this.logBase();
    const g = this.peekWord(GREEK_KEYS);
    if (g) {
      this.i += g.length;
      const d = /^\d+/.exec(this.s.slice(this.i)); // ε0 → \varepsilon_0
      if (d) { this.i += d[0].length; return `${GREEK[g]}_${group(d[0])}`; }
      return this.call(GREEK[g]);
    }
    // A letter (with digits after it as its index: x1 → x_1), or two or three letters side by side (ab, xyz)
    if ((m = /^([A-Za-z])(\d+)/.exec(rest)) || (m = /^([A-Za-z])(?![A-Za-z])/.exec(rest))) { this.i += m[0].length; return this.call(m[2] ? `${m[1]}_${group(m[2])}` : m[1]); }
    // U_m, R_s, T_e: a capital with one of the usual index letters after it is a name with its index (Rt stays R·t)
    if ((m = /^([A-Z])([mdqsepnrc])(?![A-Za-z])/.exec(rest)) && !(m[0] in FUNCS)) { this.i += 2; return this.call(`${m[1]}_${m[2]}`); }
    if ((m = /^[A-Za-z]{2,3}(?![A-Za-z])/.exec(rest)) && !/^(?:of|to|as|by|and|the|for|is|in|from|with|over|sub|dot|bar|hat)$/.test(m[0])) { this.i += m[0].length; return m[0]; }
    return null;
  }

  /** f(x), g(t+1): a letter followed by brackets. */
  private call(name: string): string {
    const at = this.i;
    if (/^[A-Za-z]$|^[A-Za-z]_/.test(name) && this.s[this.i] === "(") {
      this.i++;
      const e = this.sum();
      if (e !== null && this.eat(")")) return `${name}(${e})`;
    }
    this.i = at;
    return name;
  }

  /** sin x, sin(2x), sin平方x → \sin^2 x, log_2 x, log2 x. */
  private func(word: string): string | null {
    this.i += word.length;
    const tex = FUNCS[word];
    let head = tex;
    if (tex === "\\log" && this.eat("以")) { const b = this.primary(); const x = b !== null && this.eat("为底") ? this.unaryNoFraction() : null; return x === null ? null : `\\log_${group(b!)} ${x}`; }
    if (tex === "\\log" && /^_?\d/.test(this.s.slice(this.i))) { const m = /^_?(\d+)/.exec(this.s.slice(this.i))!; this.i += m[0].length; head = `\\log_${group(m[1])}`; }
    if (this.eat("的平方", "平方", "^2", "squared")) head += "^2";
    this.sp();
    if (this.s[this.i] === "(") { const p = this.primary(); return p === null ? null : head + p; }
    const arg = this.argument();
    if (arg === null) return null;
    const squared = this.eat("的平方") ? "^2" : "";
    return `${head}${squared} ${arg}`;
  }

  /** What a function takes without brackets: "x", "2x", "ωt", "\theta". */
  private argument(): string | null {
    let a = this.primary();
    if (a === null) return null;
    for (;;) {
      const at = this.i;
      if (this.done() || this.peekWord(["的平方", "的"])) return a;
      const g = this.peekWord(GREEK_KEYS);
      const m = /^[A-Za-z](?![A-Za-z])/.exec(this.s.slice(this.i));
      if (!g && !m) return a;
      const p = this.primary();
      if (p === null) { this.i = at; return a; }
      a = join(a, p);
    }
  }

  /** "以2为底x的对数" → \log_2 x. */
  private logBase(): string | null {
    const b = this.primary();
    if (b === null || !this.eat("为底")) return null;
    const x = this.unaryNoFraction();
    return x !== null && this.eat("的对数") ? `\\log_${group(b)} ${x}` : null;
  }
}

/** One expression covering the whole text, or null. */
export function readExpr(text: string): string | null {
  const r = new Expr(text);
  const e = r.sum();
  return e !== null && r.done() ? e : null;
}
