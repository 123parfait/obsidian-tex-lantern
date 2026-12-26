// Numbers that were worked out (a mean, a difference, a share): AI only says how ("(19.8 + 20.1 + 20.4) / 3 = 20.1 %"),
// the plugin works it out again and shows that. It counts only when every number that goes in is one the text has, the
// units fit, and the result is what AI wrote, rounded as finely as it wrote it. Plus, minus, times, divided by and
// brackets, nothing else; read here, never run as code. Pure.
import type { Num } from "./numbers";
import { UNIT, convert, sameUnit, unitOf } from "./units";

/** What it came to: how it is shown, the result, and the numbers that went in. bad = why it does not count. */
export type SumResult = { shown: string; result: Num; used: Num[] } | { bad: "form" | "from" | "value" };

type Token = { op: string } | { num: Num };
interface Value { v: number; unit: string; /** Multiplied by a bare 100: a share already said in percent. */ hundred?: boolean; /** The text gives it a unit AI left out ("/ 10" for 10 分钟): it may multiply or divide, never be added. */ lost?: boolean }
class Bad extends Error { constructor(readonly why: "form" | "from" | "value") { super(why); } }

const TOKEN = new RegExp(`\\s*(?:([-+*/()=])|(\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?|\\d+(?:\\.\\d+)?)\\s*(${UNIT})?)`, "uy");
const group = (s: string) => (/[-+*/]/.test(s.trim()) ? `(${s})` : s);
const plain = (s: string) => s.replace(/\\left|\\right|\$/g, "").replace(/\\(?:times|cdot)|[×·⋅✕]/g, "*").replace(/\\div|÷/g, "/").replace(/\\%/g, "%")
  .replace(/\\[td]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, (_: string, a: string, b: string) => `${group(a)}/${group(b)}`).replace(/\\(?:text|mathrm)\s*\{([^{}]*)\}/g, "$1").replace(/\\[,;:! ]/g, " ")
  .replace(/[−–—]/g, "-").replace(/[（{[]/g, "(").replace(/[）}\]]/g, ")").replace(/[＝≈≒]/g, "=").replace(/＋/g, "+").replace(/，/g, ",");

function tokens(s: string): Token[] {
  const out: Token[] = [];
  s = s.trim();
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < s.length) {
    const from = TOKEN.lastIndex, m = TOKEN.exec(s);
    if (!m || out.length > 200) throw new Bad("form");
    if (m[1]) { out.push({ op: m[1] }); continue; }
    const digits = m[2].replace(/,/g, "");
    out.push({ num: { from, to: TOKEN.lastIndex, text: m[0].trim(), value: Number(digits), step: 10 ** -(digits.split(".")[1]?.length ?? 0), ...(m[3] ? { unit: unitOf(m[3]) } : {}) } });
  }
  return out;
}

const share = (a: Value): Value => (a.unit === "%" ? { v: a.v / 100, unit: "" } : a);
function times(a: Value, b: Value): Value {
  if (a.unit && b.unit) { a = share(a); b = share(b); } // 250 g × 20 %
  const unit = a.unit && b.unit ? `${a.unit}·${b.unit}` : a.unit || b.unit;
  return { v: a.v * b.v, unit, ...(!unit && (a.lost || b.lost) ? { lost: true } : {}), ...(!unit && (a.v === 100 || b.v === 100) ? { hundred: true } : {}) };
}
function over(a: Value, b: Value): Value {
  if (!b.v) throw new Bad("value");
  if (a.unit && b.unit && !sameUnit(a.unit, b.unit)) {
    const same = convert(b.v, b.unit, a.unit);
    if (same !== null) return { v: a.v / same, unit: "" };
    a = share(a); b = share(b);
  } else if (a.unit && b.unit) return { v: a.v / b.v, unit: "" };
  return { v: a.v / b.v, unit: b.unit ? `${a.unit || "1"}/${b.unit}` : a.unit, ...(!a.unit && !b.unit && (a.lost || b.lost) ? { lost: true } : {}), ...(a.hundred ? { hundred: true } : {}) };
}
function plus(a: Value, b: Value, sign: number): Value {
  if (a.lost || b.lost) throw new Bad("value");
  if (a.unit && b.unit && !sameUnit(a.unit, b.unit)) { const v = convert(b.v, b.unit, a.unit); if (v === null) throw new Bad("value"); b = { v, unit: a.unit }; }
  return { v: a.v + sign * b.v, unit: a.unit || b.unit };
}

/** Works it out: brackets, then × ÷, then + −, from left to right. */
class Reader {
  private i = 0;
  constructor(private t: Token[], private value: (n: Num) => Value) {}
  private op(...ops: string[]) { const x = this.t[this.i]; if (x && "op" in x && ops.includes(x.op)) { this.i++; return x.op; } return ""; }
  all(): Value { const v = this.sum(); if (this.i < this.t.length) throw new Bad("form"); return v; }
  private sum(): Value { let a = this.product(); for (let o = this.op("+", "-"); o; o = this.op("+", "-")) a = plus(a, this.product(), o === "+" ? 1 : -1); return a; }
  private product(): Value { let a = this.one(); for (let o = this.op("*", "/"); o; o = this.op("*", "/")) a = o === "*" ? times(a, this.one()) : over(a, this.one()); return a; }
  private one(): Value {
    if (this.op("-")) { const v = this.one(); return { ...v, v: -v.v }; }
    if (this.op("(")) { const v = this.sum(); if (!this.op(")")) throw new Bad("form"); return v; }
    const x = this.t[this.i++];
    if (!x || !("num" in x)) throw new Bad("form");
    return this.value(x.num);
  }
}

const SIGNS: Record<string, string> = { "+": " + ", "-": " − ", "*": " × ", "/": " ÷ ", "(": "(", ")": ")" };

/**
 * Work out what AI says a number comes from. `find` = the same number in the text that was sent (or in what you asked),
 * undefined = it is not there. Bare numbers may stand for themselves only as 1, 100, or how many numbers went in.
 */
export function checkSum(said: string, find: (n: Num) => Num | undefined): SumResult {
  try {
    const all = tokens(plain(said)), eq = all.map((t, i) => ("op" in t && t.op === "=" ? i : -1)).filter(i => i >= 0), left = all.slice(0, eq[0] ?? 0);
    const right = all.slice((eq[eq.length - 1] ?? 0) + 1), less = right.length === 2 && "op" in right[0] && right[0].op === "-", last = right[right.length - 1];
    if (!eq.length || !last || !("num" in last) || right.length !== (less ? 2 : 1) || !left.some(t => "op" in t)) throw new Bad("form");
    const nums = left.flatMap(t => ("num" in t ? [t.num] : [])), want: Num = less ? { ...last.num, value: -last.num.value, text: "−" + last.num.text } : last.num;
    const from = new Map(nums.map(n => [n, find(n)] as const)), itself = (n: Num) => n.unit === undefined && [1, 100, nums.length - 1].includes(n.value);
    // "/ 3" is how many there are, also where the text has a 3 of its own ("三次"): that reading first, then the other
    const bare = new Map(nums.map(n => [n, itself(n) ? undefined : from.get(n)] as const)), first = worked(left, want, bare);
    const second = "bad" in first && nums.some(n => itself(n) && from.get(n)) ? better(worked(left, want, from), first) : first;
    // "(90 ℃ − 68 ℃) / 10 = 2.2 ℃" where the text says 10 分钟: every number is right, AI only left "per minute" out
    return "bad" in second && want.unit && nums.some(n => n.unit === undefined && from.get(n)?.unit) ? better(worked(left, want, from, true), second) : second;
  } catch (e) {
    if (e instanceof Bad) return { bad: e.why };
    throw e;
  }
}
const better = (a: SumResult, b: SumResult) => ("bad" in a ? b : a);

/** One reading: `from` says which number of the text each one is (undefined = it stands for itself). asSaid: with the units AI wrote only, and those must give the unit of its result. */
function worked(left: Token[], want: Num, from: ReadonlyMap<Num, Num | undefined>, asSaid = false): SumResult {
  const nums = [...from.keys()], used = nums.filter(n => from.get(n)), counts = [1, 100, used.length];
  if (!used.length || nums.some(n => !from.get(n) && (n.unit !== undefined || !counts.includes(n.value)))) return { bad: "from" };
  const unit = (n: Num) => n.unit ?? (asSaid ? undefined : from.get(n)?.unit) ?? "", lost = (n: Num) => asSaid && n.unit === undefined && !!from.get(n)?.unit, to = want.unit ?? "";
  let got: Value;
  try { got = new Reader(left, n => ({ v: n.value, unit: unit(n), ...(lost(n) ? { lost: true } : {}) })).all(); } catch (e) { if (e instanceof Bad) return { bad: e.why }; throw e; }
  if (asSaid && got.unit !== to) return { bad: "value" };
  const points = to === "百分点" && got.unit === "%"; // 20.4 % − 19.8 % is 0.6 percentage points
  const v = to === got.unit || !to || points ? got.v : got.unit ? convert(got.v, got.unit, to) ?? (sameUnit(got.unit, to) ? got.v : NaN) : to === "%" ? got.v * (got.hundred ? 1 : 100) : used.some(unit) ? NaN : got.v;
  if (!(Math.abs(v - want.value) <= want.step / 2 * (1 + 1e-9))) return { bad: "value" };
  const text = (n: Num, u: string) => n.text + (n.unit || !u ? "" : (u === "%" ? "" : " ") + u);
  const shown = left.map((t, i) => ("num" in t ? text(t.num, unit(t.num)) : t.op === "-" && (i === 0 || (left[i - 1] as { op?: string }).op === "(") ? "−" : SIGNS[t.op])).join("");
  const end = to || got.unit, exact = Math.abs(v - want.value) <= 1e-9 * Math.max(1, Math.abs(v));
  return { shown: `${shown} ${exact ? "=" : "≈"} ${text(want, end)}`, result: { ...want, ...(end ? { unit: end } : {}) }, used };
}
