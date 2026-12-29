// A formula read as a curve (0.5.5 灯笺: 公式带曲线), all on this computer: LaTeX → a function of one letter → points.
// Reads what notes hold: numbers, + - * /, \frac, powers, roots, sin … ln, |x|, e and π, "2x" without a sign. Anything
// it does not know (sums, integrals, matrices, several lines) is null: no curve is better than a wrong one.

type Env = Record<string, number>;
type Fn = (env: Env) => number;

export interface Plot {
  /** What is drawn and over what, as shown on the axes ("T", "t"). */
  name: string; x: string;
  /** Letters that still need a number before it can be drawn. */
  missing: string[];
  at(x: number): number;
}

const GREEK: Record<string, string> = {
  alpha: "α", beta: "β", gamma: "γ", delta: "δ", epsilon: "ε", varepsilon: "ε", zeta: "ζ", eta: "η", theta: "θ", vartheta: "θ", kappa: "κ", lambda: "λ", mu: "μ", nu: "ν",
  xi: "ξ", rho: "ρ", sigma: "σ", tau: "τ", phi: "φ", varphi: "φ", chi: "χ", psi: "ψ", omega: "ω", Gamma: "Γ", Delta: "Δ", Theta: "Θ", Lambda: "Λ", Phi: "Φ", Psi: "Ψ", Omega: "Ω",
};
const FNS: Record<string, (v: number) => number> = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan, cot: v => 1 / Math.tan(v), sec: v => 1 / Math.cos(v), csc: v => 1 / Math.sin(v),
  arcsin: Math.asin, arccos: Math.acos, arctan: Math.atan, sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
  ln: Math.log, log: Math.log10, lg: Math.log10, exp: Math.exp,
};
const SPACE = /^(?:\\[,;:! ]|\\(?:quad|qquad|displaystyle|limits|bigl?|bigr?|Bigl?|Bigr?|left|right)(?![A-Za-z])|~|\s)+/;
class Unknown extends Error {}

class Reader {
  i = 0;
  vars = new Set<string>();
  constructor(readonly s: string) {}
  rest() { this.i += SPACE.exec(this.s.slice(this.i))?.[0].length ?? 0; return this.s.slice(this.i); }
  take(re: RegExp): string | null {
    const m = re.exec(this.rest());
    if (!m || m.index) return null;
    this.i += m[0].length;
    return m[0];
  }
  need(re: RegExp) { if (this.take(re) === null) throw new Unknown(); }

  sum(): Fn {
    let a = this.product();
    for (;;) {
      const op = this.take(/^[+-]/);
      if (!op) return a;
      const l = a, r = this.product();
      a = op === "+" ? e => l(e) + r(e) : e => l(e) - r(e);
    }
  }
  /** `bare`: what stands after "\sin" without brackets: it ends where the next function starts. */
  product(bare = false): Fn {
    const minus = this.take(/^[+-]/) === "-";
    let a = this.power();
    for (;;) {
      const op = this.take(/^(?:\*|\/|\\(?:cdot|times|div|ast)(?![A-Za-z]))/), l = a;
      if (op) { const r = this.power(true), over = op === "/" || op === "\\div"; a = over ? e => l(e) / r(e) : e => l(e) * r(e); continue; }
      const t = this.rest(); // "2x", "3(t+1)", "70 e^{…}"
      if (!t || /^[+\-)\]}|=,]|^\\(?:rvert|\})/.test(t) || (bare && this.isFn(t))) return minus ? e => -a(e) : a;
      const r = this.power();
      a = e => l(e) * r(e);
    }
  }
  isFn(t: string) { const m = /^\\([A-Za-z]+)/.exec(t); return !!m && m[1] in FNS; }
  power(sign = false): Fn {
    if (sign && this.take(/^-/)) { const v = this.power(); return e => -v(e); }
    const base = this.atom();
    if (!this.take(/^\^/)) return base;
    const n = this.arg();
    return e => Math.pow(base(e), n(e));
  }
  /** What a ^ or \frac takes: a {group}, or one sign as TeX does. */
  arg(): Fn {
    if (this.take(/^\{/)) { const v = this.sum(); this.need(/^\}/); return v; }
    const d = this.take(/^\d/);
    if (d) return () => Number(d);
    return this.atom();
  }
  atom(): Fn {
    const num = this.take(/^(?:\d+(?:\{,\}\d{3})*(?:\.\d+)?|\.\d+)/);
    if (num) {
      if (/^\.(?!\d)/.test(this.s.slice(this.i))) throw new Unknown(); // "0." is a number still being written
      const v = Number(num.replace(/\{,\}/g, ""));
      if (!v && num.includes(".")) throw new Unknown(); // so is "0.0"
      return this.take(/^\\%/) ? () => v / 100 : () => v;
    }
    for (const [open, close] of [[/^\(/, /^\)/], [/^\[/, /^\]/], [/^\{/, /^\}/], [/^\\\{/, /^\\\}/]]) if (this.take(open)) { const v = this.sum(); this.need(close); return v; }
    if (this.take(/^(?:\||\\lvert(?![A-Za-z]))/)) { const v = this.sum(); this.need(/^(?:\||\\rvert(?![A-Za-z]))/); return e => Math.abs(v(e)); }
    if (this.take(/^\\[dt]?frac(?![A-Za-z])/)) { const a = this.arg(), b = this.arg(); return e => a(e) / b(e); }
    if (this.take(/^\\sqrt(?![A-Za-z])/)) return this.root();
    if (this.take(/^\\pi(?![A-Za-z])/)) return () => Math.PI;
    if (this.take(/^\\(?:mathrm|text|operatorname)\{e\}/) || this.take(/^e(?!_)/)) return () => Math.E;
    const f = this.rest();
    if (this.isFn(f) || /^\\(?:operatorname|mathrm)\{/.test(f)) return this.call();
    const n = this.name();
    if (n === null) throw new Unknown();
    this.vars.add(n);
    return e => e[n] ?? NaN;
  }
  root(): Fn {
    const k = this.take(/^\[/) ? this.sum() : null;
    if (k) this.need(/^\]/);
    const v = this.arg();
    if (!k) return e => Math.sqrt(v(e));
    return e => { const n = k(e), x = v(e); return x < 0 && n % 2 === 1 ? -Math.pow(-x, 1 / n) : Math.pow(x, 1 / n); };
  }
  call(): Fn {
    const word = /^\\(?:(?:operatorname|mathrm)\{([A-Za-z]+)\}|([A-Za-z]+))$/.exec(this.take(/^\\(?:(?:operatorname|mathrm)\{[A-Za-z]+\}|[A-Za-z]+)/) ?? "");
    const name = word?.[1] ?? word?.[2] ?? "";
    if (!(name in FNS)) throw new Unknown();
    let f = FNS[name];
    if (name === "log" && this.take(/^_/)) { const b = this.arg(); return this.applied(b, (v, base) => Math.log(v) / Math.log(base)); }
    if (this.take(/^\^/)) { // \sin^2 x; \sin^{-1} x is the inverse
      const n = this.arg(), g = f, inv = ({ sin: Math.asin, cos: Math.acos, tan: Math.atan } as Record<string, (v: number) => number>)[name];
      return this.applied(n, (v, k) => (k === -1 && inv ? inv(v) : Math.pow(g(v), k)));
    }
    f = FNS[name];
    return this.applied(() => 0, v => f(v));
  }
  private applied(other: Fn, f: (v: number, other: number) => number): Fn {
    const v = /^(?:\(|\{|\[)/.test(this.rest()) ? this.atom() : this.product(true);
    return e => f(v(e), other(e));
  }
  /** A letter with its index: x, T_0, \theta, T_{env}. */
  name(): string | null {
    const m = this.take(/^(?:[A-Za-z]|\\[A-Za-z]+)/);
    if (!m) return null;
    const base = m[0] === "\\" ? GREEK[m.slice(1)] : m;
    if (!base) return null;
    const sub = this.take(/^_(?:\{(?:\\(?:mathrm|text)\{[^{}\\]*\}|[^{}\\]*)\}|[A-Za-z0-9])/);
    const prime = this.take(/^'+/) ?? "";
    return base + (sub ? "_" + sub.slice(1).replace(/\\(?:mathrm|text)|[{}\s]/g, "") : "") + prime;
  }
}

function whole<T>(s: string, read: (r: Reader) => T): { v: T; vars: Set<string> } | null {
  const r = new Reader(s);
  try { const v = read(r); return r.rest() ? null : { v, vars: r.vars }; }
  catch (e) { if (e instanceof Unknown) return null; throw e; }
}

/** The sides of the formula between its own "=" signs (not the ones inside brackets). */
function sides(tex: string): string[] {
  const out = [""];
  let deep = 0;
  for (const c of tex) { if (c === "{" || c === "(") deep++; else if (c === "}" || c === ")") deep--; if (c === "=" && !deep) out.push(""); else out[out.length - 1] += c; }
  return out;
}

/** The letters people put along the bottom, the surest first. */
const FREE = ["x", "t", "θ", "z", "s", "r", "f", "ω"];

/** The curve a formula stands for; null = it is not one (or holds something unknown here). */
export function readPlot(tex: string): Plot | null {
  const src = tex.trim().replace(/[.,;，。；\s]+$/, "").replace(/,(?:\\[,; ]|\\q?quad|\s)+.*$/s, "");
  if (!src || src.length > 400 || /\\\\|&|\\begin|\\tag|[<>≤≥]|\\(?:le|ge|leq|geq|ne|approx|sim|to|infty|pm)(?![A-Za-z])/.test(src)) return null;
  const all = sides(src);
  let name = "y", of: string | null = null, k = 0;
  for (; k < all.length - 1 && k < 2; k++) { // "y =", "f(x) =", "y = f(x) ="
    const head = whole(all[k], r => { const n = r.name(), arg = r.take(/^\(/) ? r.name() : null; if (!n || (arg !== null && r.take(/^\)/) === null)) throw new Unknown(); return { n, arg }; });
    if (!head) { if (!k) return null; break; }
    if (k && !head.v.arg) break; // y = x: the x is what is drawn
    if (!k) name = head.v.n;
    of = head.v.arg ?? of;
  }
  const body = whole(all[k], r => r.sum());
  if (!body?.vars.size) return null;
  const vars = [...body.vars], x = of ?? FREE.find(v => body.vars.has(v)) ?? vars[0];
  if (!body.vars.has(x)) return null;
  return { name, x, missing: vars.filter(v => v !== x), at: v => body.v({ [x]: v }) };
}

export interface Curve { from: number; to: number; ys: number[] }
const NICE = [1, 2, 5, 10, 20, 30, 60, 100, 200, 500, 1000, 2000, 5000, 10000];

const sample = (p: Plot, from: number, to: number, n: number) => Array.from({ length: n }, (_, i) => p.at(from + ((to - from) * i) / (n - 1)));
const spanOf = (ys: number[]) => Math.max(...ys) - Math.min(...ys);
/** One end shoots away and flattens the rest (e^x far out, tan at its poles). */
function spiky(ys: number[]): boolean {
  const s = [...ys].sort((a, b) => a - b), mid = s[s.length >> 1], off = ys.map(y => Math.abs(y - mid)).sort((a, b) => a - b);
  return off[Math.floor(off.length * 0.75)] < spanOf(ys) * 0.06;
}
/** It has come to rest at the end of `ys`: the last tenth hardly changes, and further on (`later`) it stays there. */
const settled = (ys: number[], later: number[]) => spanOf(ys.slice(Math.floor(ys.length * 0.9))) < spanOf(ys) * 0.03 && later.every(y => Math.abs(y - ys[ys.length - 1]) < spanOf(ys) * 0.15);

/** Where to draw it when nobody said: time from 0 on, the rest around 0; where it is defined, and not where it explodes. */
export function rangeFor(p: Plot): [number, number] | null {
  const ok = (a: number, b: number) => { const ys = sample(p, a, b, 201); return ys.every(Number.isFinite) ? ys : null; };
  const flat = (ys: number[]) => !(spanOf(ys) > 1e-12);
  const right = () => {
    for (const R of NICE) { const ys = ok(0, R); if (ys && !flat(ys) && !spiky(ys) && settled(ys, sample(p, R, 3 * R, 61))) return [0, R] as [number, number]; }
    return null;
  };
  if (p.x === "t") {
    const r = right();
    if (r) return r;
    for (const R of [10, 5, 2, 1]) { const ys = ok(0, R); if (ys && !spiky(ys)) return [0, R]; }
  }
  for (const R of [10, 5, 2, 1]) { const ys = ok(-R, R); if (ys && !spiky(ys)) return [-R, R]; }
  // not defined everywhere (ln x, √x, 1/x): the right side of 0
  for (const a of [0, 0.1, 0.5, 1]) for (const R of [10, 5, 2]) { const ys = ok(a, R); if (ys && !spiky(ys)) return [a, R]; }
  return [[-1, 1], [0, 1]].find(([a, b]) => ok(a, b)) as [number, number] | undefined ?? null;
}

/** The numbers as they are written: three digits are more than the eye sees in the drawing. */
export function rounded(ys: number[]): number[] {
  const span = spanOf(ys) || Math.abs(ys[0]) || 1, d = Math.min(12, Math.max(0, 3 - Math.floor(Math.log10(span))));
  return ys.map(y => Number(y.toFixed(d)) + 0);
}

/** The points of the curve; `n` = as many as a chart already has. null = it cannot be drawn there. */
export function curveOf(p: Plot, from: number, to: number, n?: number): Curve | null {
  if (p.missing.length || !(to > from)) return null;
  const at = (k: number) => { const ys = sample(p, from, to, k); return ys.every(y => Number.isFinite(y) && Math.abs(y) < 1e12) ? ys : null; };
  if (n) { const ys = n > 1 ? at(n) : null; return ys && { from, to, ys: rounded(ys) }; }
  const fine = at(161);
  if (!fine) return null;
  // as few points as still look round
  for (const step of [8, 4, 2]) {
    const miss = fine.some((y, i) => { const a = i - (i % step), b = Math.min(160, a + step), l = a === b ? 0 : (i - a) / (b - a); return Math.abs(y - (fine[a] * (1 - l) + fine[b] * l)) > spanOf(fine) * 0.006; });
    if (!miss) return { from, to, ys: rounded(fine.filter((_, i) => i % step === 0)) };
  }
  return { from, to, ys: rounded(fine) };
}
