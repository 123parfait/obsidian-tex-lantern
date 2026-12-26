// Calculus said in plain words (used by spoken.ts): integrals, sums and products, limits, derivatives, ∇.
// Each form is a list of fixed words and holes; a hole only counts when the text in it reads as math on its own,
// so "x从0到1的积分" splits as [x][从][0][到][1][的积分] and nothing is guessed.

type Read = (text: string) => string | null;
/** Fixed words ("" = may be left out), or a hole: e = expression, f = formula, v = one letter, o = may be empty, b = integrand. */
type Slot = string[] | { e: "e" | "f" | "v" | "o" | "b"; name: string };
type Parts = Record<string, string>;
interface Form { slots: Slot[]; out: (p: Parts) => string; needs?: string[][] }

const e = (name: string): Slot => ({ e: "e", name });
const v = (name: string): Slot => ({ e: "v", name });
const o = (name: string): Slot => ({ e: "o", name });
const b = (name: string): Slot => ({ e: "b", name });

const FROM = ["从", "在", ""], TO = ["到", "至"], DE = ["的", ""], SEP = ["，", ",", ""];
const TENDS = ["趋于", "趋向于", "趋向", "趋近于", "趋近", "->", "→"];
const EN_TENDS = ["goes to", "tends to", "approaches", "->", "to"];
const INT = ["定积分", "积分"], SUM = ["求和", "累加"], PROD = ["连乘", "求积"];
const THE = ["the", ""];

const integral = (p: Parts) => `\\int_{${p.a}}^{${p.b}} ${p.body} \\,\\mathrm{d}${p.dv}`;
const indefinite = (p: Parts) => `\\int ${p.body} \\,\\mathrm{d}${p.dv}`;
const big = (op: string) => (p: Parts) => `${op}_{${p.v}=${p.a}}^{${p.b}} ${p.body ?? ""}`.trim();
const limit = (p: Parts) => `\\lim_{${p.v} \\to ${p.a}} ${p.body ?? ""}`.trim();
/** One symbol (y, f(x), \theta) goes on top of the fraction; anything longer goes after it. */
const single = (f: string) => /^(?:[A-Za-z](?:_\{?\w+\}?)?|\\[A-Za-z]+)(?:\([^()]*\))?$/.test(f);
const deriv = (d: "d" | "\\partial", n = 1) => (p: Parts) => {
  const f = p.f ?? "", pow = n > 1 ? `^{${n}}` : "", sp = d === "d" ? "" : " ";
  const bottom = `${d}${sp}${p.v}${pow}`;
  if (!f) return `\\frac{${d}${pow}}{${bottom}}`;
  return single(f) ? `\\frac{${d}${pow}${sp}${f}}{${bottom}}` : `\\frac{${d}${pow}}{${bottom}}\\left(${f}\\right)`;
};
const prime = (p: Parts) => single(p.f) ? `${p.f}'` : `\\left(${p.f}\\right)'`;

const FORMS: Form[] = [
  // ∫: "x从0到1的积分", "0到1积分x dx", "积分从0到1，x dx", "x的积分", "积分x", English
  { slots: [b("body"), FROM, e("a"), TO, e("b"), ["上", "之间", ""], DE, INT], out: integral },
  { slots: [["从", ""], e("a"), TO, e("b"), DE, INT, SEP, b("body")], out: integral },
  { slots: [INT, ["从", ""], e("a"), TO, e("b"), SEP, b("body")], out: integral },
  { slots: [["从", ""], e("a"), TO, e("b"), DE, INT], out: p => `\\int_{${p.a}}^{${p.b}} §` }, // "从0到1积分": the rest is typed next
  { slots: [b("body"), ["的不定积分", "的积分"]], out: indefinite },
  { slots: [["不定积分", "积分"], b("body")], out: indefinite },
  { slots: [THE, ["definite", ""], ["integral of"], b("body"), ["from"], e("a"), ["to"], e("b")], out: integral },
  { slots: [THE, ["integral from"], e("a"), ["to"], e("b"), ["of", ""], b("body")], out: integral },
  { slots: [THE, ["indefinite", ""], ["integral of"], b("body")], out: indefinite },
  // ∑ / ∏: "i从1到n求和a_i", "求和i从1到n a_i", "a_i对i从1到n求和", English
  ...([["\\sum", SUM, "sum"], ["\\prod", PROD, "product"]] as const).flatMap(([op, zh, en]): Form[] => [
    { slots: [["对", ""], v("v"), ["从", "=", "等于"], e("a"), TO, e("b"), DE, [...zh], o("body")], out: big(op) },
    { slots: [[...zh], SEP, ["对", ""], v("v"), ["从", "=", "等于"], e("a"), TO, e("b"), ["，", ",", "的", ""], o("body")], out: big(op) },
    { slots: [e("body"), SEP, ["对", ""], v("v"), ["从", "=", "等于"], e("a"), TO, e("b"), DE, [...zh]], out: big(op) },
    { slots: [THE, [en], ["of", ""], e("body"), ["from"], v("v"), ["=", "equals"], e("a"), ["to"], e("b")], out: big(op) },
    { slots: [THE, [en], ["from", "for"], v("v"), ["=", "equals"], e("a"), ["to"], e("b"), ["of", ""], o("body")], out: big(op) },
  ]),
  // lim: "x趋于0时sinx除以x的极限", "当x趋于0时，f的极限", "f在x趋于0时的极限", English
  { slots: [["当", ""], v("v"), TENDS, e("a"), ["时", "的时候", ""], SEP, o("body"), DE, ["极限"]], out: limit },
  { slots: [e("body"), ["在", "当"], v("v"), TENDS, e("a"), ["时", "的时候", ""], DE, ["极限"]], out: limit },
  { slots: [["极限", "求极限"], SEP, ["当", ""], v("v"), TENDS, e("a"), ["时", ""], SEP, o("body")], out: limit },
  { slots: [["lim"], v("v"), TENDS, e("a"), ["时", "的时候", ""], SEP, o("body")], out: limit }, // "limx趋于0 sinx/x"
  { slots: [THE, ["limit", "lim"], ["of"], e("body"), ["as", "when"], v("v"), EN_TENDS, e("a")], out: limit },
  { slots: [THE, ["limit as", "limit when", "lim"], v("v"), EN_TENDS, e("a"), ["of", ",", ""], o("body")], out: limit },
  // d/dx: "y对x求导", "f对x的偏导", "y对x的二阶导数", "对x求导", "f的导数", English
  ...([["二阶", 2], ["", 1]] as const).flatMap(([order, n]): Form[] => [
    { slots: [e("f"), ["对"], v("v"), ["求", "的"], [order], ["偏导数", "偏导"]], out: deriv("\\partial", n) },
    { slots: [e("f"), ["对"], v("v"), ["求", "的"], [order], ["导数", "导"]], out: deriv("d", n) },
    { slots: [["对"], v("v"), ["求"], [order], ["偏导数", "偏导"], o("f")], out: deriv("\\partial", n) },
    { slots: [["对"], v("v"), ["求"], [order], ["导数", "导"], o("f")], out: deriv("d", n) },
  ]),
  { slots: [e("f"), ["的导数", "的导函数", "求导"]], out: prime },
  { slots: [e("f"), ["的二阶导数", "的二阶导"]], out: p => single(p.f) ? `${p.f}''` : `\\left(${p.f}\\right)''` },
  { slots: [THE, ["partial derivative of"], e("f"), ["with respect to", "wrt", "by"], v("v")], out: deriv("\\partial") },
  { slots: [THE, ["second derivative of"], e("f"), ["with respect to", "wrt", "by"], v("v")], out: deriv("d", 2) },
  { slots: [THE, ["derivative of"], e("f"), ["with respect to", "wrt", "by"], v("v")], out: deriv("d") },
  { slots: [THE, ["derivative of"], e("f")], out: p => single(p.f) ? `${p.f}'` : `\\frac{d}{dx}\\left(${p.f}\\right)` },
  { slots: [["d/d"], v("v"), o("f")], out: deriv("d") },
  { slots: [["对"], v("v"), ["从"], e("a"), TO, e("b"), DE, INT, o("body")], out: p => `\\int_{${p.a}}^{${p.b}} ${p.body || "§"} \\,\\mathrm{d}${p.v}` },
  { slots: [["对"], v("v"), ["积分", "求积分"]], out: p => `\\int § \\,\\mathrm{d}${p.v}` },
  { slots: [["偏"], e("f"), ["偏"], v("v")], out: deriv("\\partial") },
  { slots: [e("a"), ["和", "与"], e("b"), ["的交集", "的交"]], out: p => `${p.a} \\cap ${p.b}` },
  { slots: [e("a"), ["和", "与"], e("b"), ["的并集", "的并"]], out: p => `${p.a} \\cup ${p.b}` },
  { slots: [e("a"), ["交"], e("b")], out: p => `${p.a} \\cap ${p.b}` },
  { slots: [e("a"), ["并"], e("b")], out: p => `${p.a} \\cup ${p.b}` },
  // ∇
  { slots: [["梯度", "gradient of", "grad"], e("f")], out: p => `\\nabla ${p.f}` },
  { slots: [e("f"), ["的梯度"]], out: p => `\\nabla ${p.f}` },
  { slots: [["散度", "divergence of", "div"], e("f")], out: p => `\\nabla \\cdot ${p.f}` },
  { slots: [e("f"), ["的散度"]], out: p => `\\nabla \\cdot ${p.f}` },
  { slots: [["旋度", "curl of", "curl"], e("f")], out: p => `\\nabla \\times ${p.f}` },
  { slots: [e("f"), ["的旋度"]], out: p => `\\nabla \\times ${p.f}` },
  { slots: [["拉普拉斯算子", "laplacian of"], e("f")], out: p => `\\nabla^2 ${p.f}` },
];
for (const f of FORMS) {
  for (const s of f.slots) if (Array.isArray(s)) s.sort((x, y) => y.length - x.length);
  // The fixed words that cannot be left out: a text without one of them is not this form (checked before trying it)
  f.needs = f.slots.filter((s): s is string[] => Array.isArray(s) && !s.includes(""));
}

/** The variable an integral is taken over: "x dx" → x, "e^(-st)dt" → t; else x, or the only letter used. */
function integrand(text: string, readExpr: Read): { body: string; dv: string } | null {
  const m = /^(.*?)\s*(?:\\,)?\s*d\s*([A-Za-z])$/.exec(text);
  if (m && m[1].trim()) {
    const body = readExpr(m[1]);
    if (body !== null) return { body, dv: m[2] };
  }
  const body = readExpr(text);
  if (body === null) return null;
  const letters = new Set((body.replace(/\\[A-Za-z]+/g, " ").match(/[A-Za-z]/g) ?? []));
  const dv = letters.has("x") || letters.size !== 1 ? "x" : [...letters][0];
  return { body, dv };
}

const isWordEnd = (s: string, i: number, w: string) => !/[A-Za-z]$/.test(w) || !/[A-Za-z]/.test(s[i + w.length] ?? "");

/** Try to read the slots from position i to the end. */
function fill(slots: Slot[], s: string, i: number, parts: Parts, read: { f: Read; e: Read }): boolean {
  while (s[i] === " ") i++;
  if (!slots.length) return i >= s.length;
  const [slot, ...rest] = slots;
  if (Array.isArray(slot)) {
    for (const w of slot) {
      if (w && (!s.startsWith(w, i) || !isWordEnd(s, i, w))) continue;
      if (fill(rest, s, i + w.length, parts, read)) return true;
    }
    return false;
  }
  if (slot.e === "o") { parts[slot.name] = ""; if (fill(rest, s, i, parts, read)) return true; }
  for (let end = i + 1; end <= s.length; end++) {
    const piece = s.slice(i, end).trim();
    if (!piece || (end < s.length && /[A-Za-z]/.test(s[end]) && /[A-Za-z]$/.test(piece))) continue; // never cut a word
    let got: string | null = null;
    if (slot.e === "v") got = /^(?:[A-Za-z]|\\[a-z]+)$/.test(piece) ? piece : null;
    else if (slot.e === "b") {
      const it = integrand(piece, read.e);
      if (it) { parts.dv = it.dv; got = it.body; }
    } else got = slot.e === "f" ? read.f(piece) : read.e(piece);
    if (got === null) continue;
    parts[slot.name] = got;
    if (fill(rest, s, end, parts, read)) return true;
  }
  return false;
}

/** A calculus phrase as LaTeX, or null. readFormula reads pieces that may hold relations, readExpr plain expressions. */
export function bigForm(text: string, readFormula: Read, readExpr: Read): string | null {
  // Pieces are read again and again while the holes are tried at every length: read each one once
  const seen = new Map<string, string | null>();
  const e: Read = t => { if (!seen.has(t)) seen.set(t, readExpr(t)); return seen.get(t)!; };
  for (const f of FORMS) {
    if (!f.needs!.every(ws => ws.some(w => text.includes(w)))) continue; // a word it must have is not there
    const parts: Parts = {};
    if (fill(f.slots, text, 0, parts, { f: readFormula, e })) return f.out(parts);
  }
  return null;
}
