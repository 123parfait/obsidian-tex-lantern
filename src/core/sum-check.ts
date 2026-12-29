// Numbers that were worked out (a mean, a difference, a share): AI only says how ("(19.8 + 20.1 + 20.4) / 3 = 20.1 %"),
// the plugin works it out again and shows that. It counts only when every number that goes in is one the text has, the
// units fit, and the result is what AI wrote, rounded as finely as it wrote it. Plus, minus, times, divided by and
// brackets, nothing else; read here, never run as code. Pure.
import { amountsIn } from "./compound";
import type { Num } from "./numbers";
import { ratioHolds } from "./ratio";
import { belong, counted, fitted, goesBy, isSpan, ofMany } from "./spans";
import { HOW_MANY, UNIT, combined, convert, isCounter, isHowMany, powers, sameUnit, unitOf, withEach } from "./units";

/** What it came to: how it is shown, the result, and the numbers that went in. bad = why it does not count. */
export type SumResult = { shown: string; result: Num; used: Num[]; /** One number of the text divided by another, not rounded: what a ratio and "16 倍" may come from. */ quotient?: number; /** "500 g / 18 g = 27": how many whole ones, said without what is left over. */ whole?: true } | { bad: "form" | "from" | "value"; /** What it really comes to. */ right?: { shown: string; text: string } };

type Token = { op: string } | { num: Num };
interface Value { v: number; unit: string; /** Multiplied by a bare 100: a share already said in percent. */ hundred?: boolean; /** A number of the text goes in. */ real?: boolean; /** One such divided by another, and nothing done to it after. */ quotient?: boolean; /** How much more, not how much. */ more?: boolean }
class Bad extends Error { constructor(readonly why: "form" | "from" | "value") { super(why); } }

const TOKEN = new RegExp(`\\s*(?:([-+*/()=])|(\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?|\\d+(?:\\.\\d+)?)\\s*(?:(${UNIT})|个?(\\p{Script=Han}{1,2})(?=\\s*(?:[-+*/()=]|$)))?)`, "uy");
const group = (s: string) => (/[-+*/]/.test(s.trim()) ? `(${s})` : s);
/** The sum as it is read: LaTeX and other ways to write the signs made plain. */
export const plainSum = (s: string) => s.replace(/\\left|\\right|\$/g, "").replace(/\\cdot/g, "·").replace(/\\times|[×✕]|[·⋅](?=\s*[-\d.(（{\\])/g, "*").replace(/\\div|÷/g, "/").replace(/\\%/g, "%")
  .replace(/\\[td]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, (_: string, a: string, b: string) => `${group(a)}/${group(b)}`).replace(/\\(?:text|mathrm)\s*\{([^{}]*)\}/g, "$1").replace(/\\[,;:! ]/g, " ")
  .replace(/[−–—]/g, "-").replace(/[（{[]/g, "(").replace(/[）}\]]/g, ")").replace(/[＝≈≒]/g, "=").replace(/＋/g, "+").replace(/，/g, ",");

function tokens(s: string): Token[] {
  const out: Token[] = [];
  s = s.trim();
  const parts = new Map(amountsIn(s).map(a => [a.from, a])); // 2 分 30 秒: one number
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < s.length) {
    const from = TOKEN.lastIndex, a = parts.get(from + /^\s*/.exec(s.slice(from))![0].length);
    if (a) { out.push({ num: { ...a, text: s.slice(a.from, a.to) } }); TOKEN.lastIndex = a.to; continue; }
    const m = TOKEN.exec(s);
    if (!m || out.length > 200) throw new Bad("form");
    if (m[1]) { out.push({ op: m[1] }); continue; }
    const digits = m[2].replace(/,/g, "");
    out.push({ num: { from, to: TOKEN.lastIndex, text: m[0].trim(), value: Number(digits), step: 10 ** -(digits.split(".")[1]?.length ?? 0), ...(m[3] ? { unit: unitOf(m[3]) } : m[4] ? { of: m[4] } : {}) } });
  }
  return out;
}

const share = (a: Value): Value => (a.unit === "%" ? { v: a.v / 100, unit: "" } : a);
/** "2 倍" of something is that thing, twice. */
const fold = (a: Value): Value => (a.unit === "倍" ? { ...a, unit: "" } : a);
/** 2 ℃/min for 10 min is 20 ℃ warmer, half a difference is one; half of a sum of two (their mean) is not. */
const moreOf = (a: Value, b: Value) => (a.more || b.more || /[/·]/.test(a.unit + b.unit) ? { more: true } : {});
function times(a: Value, b: Value): Value {
  const real = a.real || b.real;
  if (a.unit !== b.unit) { a = fold(a); b = fold(b); }
  if (a.unit && b.unit) { a = share(a); b = share(b); } // 250 g × 20 %
  const none = !a.unit && !b.unit, { unit, factor } = combined(a.unit, b.unit, 1);
  return { v: a.v * b.v * factor, unit, real, ...moreOf(a, b), ...(none && (a.v === 100 || b.v === 100) ? { hundred: true } : {}) };
}
function over(a: Value, b: Value): Value {
  if (!b.v) throw new Bad("value");
  if (a.unit !== b.unit) { a = fold(a); b = fold(b); }
  return { ...divided(a, b), ...moreOf(a, b), real: a.real || b.real, ...(a.real && b.real ? { quotient: true } : {}) };
}
function divided(a: Value, b: Value): Value {
  if (a.unit && b.unit && !sameUnit(a.unit, b.unit)) {
    const same = convert(b.v, b.unit, a.unit);
    if (same !== null) return { v: a.v / same, unit: "" };
    a = share(a); b = share(b);
  } else if (a.unit && b.unit) return { v: a.v / b.v, unit: "" };
  const { unit, factor } = combined(a.unit, b.unit, -1);
  return { v: a.v / b.v * factor, unit, ...(a.hundred ? { hundred: true } : {}) };
}
const hundred = (a: Value): Value => (!a.unit && a.v === 100 ? { ...a, unit: "%" } : a);
function plus(a: Value, b: Value, sign: number): Value {
  const real = a.real || b.real;
  if (a.unit !== b.unit) { a = { ...a, unit: ofMany(a.unit) }; b = { ...b, unit: ofMany(b.unit) }; }
  // 1 + 6 %, and 100 − 60 where the text says 60 %
  if ((a.unit === "%" && !b.unit && !b.real) || (b.unit === "%" && !a.unit && !a.real)) { a = share(hundred(a)); b = share(hundred(b)); }
  if (a.unit && b.unit && !sameUnit(a.unit, b.unit)) { const v = convert(b.v, b.unit, a.unit); if (v === null) throw new Bad("value"); b = { v, unit: a.unit }; }
  // A 1 or a 100 of no text is no amount: 200 元 + 1 is not 201 元
  if ((a.unit && !b.unit && !b.real) || (b.unit && !a.unit && !a.real)) throw new Bad("value");
  return { v: a.v + sign * b.v, unit: a.unit || b.unit, real, ...((sign < 0 ? a.more === b.more : a.more && b.more) ? { more: true } : {}) };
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
  // ("℃" where the sum or the texts write it so)
  let sign = said.includes("℃");
  const got = check(said, n => { const x = find(n); sign ||= !!x?.text.includes("℃"); return x; }), as = (s: string) => (sign ? s.replace(/°C/g, "℃") : s);
  if ("bad" in got) return got.right ? { ...got, right: { shown: as(got.right.shown), text: as(got.right.text) } } : got;
  return { ...got, shown: as(got.shown) };
}
function check(said: string, find: (n: Num) => Num | undefined): SumResult {
  const s = plainSum(said), first = read(s, find), less = s.replace(MANY, "$1");
  // "27 次 × 18 g/次": how many of something says nothing about units
  return "bad" in first && less !== s ? better(read(less, find), first) : first;
}
const MANY = new RegExp(`([\\p{L}%\\d])\\s*(?:/\\s*)?(?:${HOW_MANY})(?![\\p{L}])`, "gu"), RATIO_END = /^(.*)=\s*(\d+(?:\.\d+)?)\s*[:：∶]\s*(\d+(?:\.\d+)?)\s*$/;

/** "15 g : 240 g = 1:16", "15 / 240 = 1:16": what stands before the first "=" comes to that ratio. */
function readRatio(m: RegExpExecArray, find: (n: Num) => Num | undefined): SumResult {
  const left = tokens(m[1].split("=")[0].replace(/[:：∶]/g, "/")), text = `${m[2]}:${m[3]}`, from = new Map(left.flatMap(t => ("num" in t ? [[t.num, find(t.num)] as const] : [])));
  const nums = [...from.keys()], used = nums.filter(n => from.get(n));
  if (used.length < nums.length || used.length < 2) throw new Bad("from");
  const got = new Reader(left, n => ({ v: n.value, unit: n.unit ?? from.get(n)?.unit ?? "", real: true })).all(), result: Num = { from: 0, to: text.length, text, value: Number(m[2]), step: 1, ratio: `${Number(m[2])}:${Number(m[3])}` };
  if (!got.quotient || !ratioHolds(result, [{ exact: got.v, said: NaN, used: [] }], [])) throw new Bad("value");
  const shown = left.map(t => ("num" in t ? t.num.text : t.op === "/" ? " : " : SIGNS[t.op])).join("");
  return { shown: `${shown} = ${text}`, result, used, quotient: got.v };
}

function read(said: string, find: (n: Num) => Num | undefined): SumResult {
  try {
    const ratio = RATIO_END.exec(said);
    if (ratio) return readRatio(ratio, find);
    const all = tokens(said), eq = all.map((t, i) => ("op" in t && t.op === "=" ? i : -1)).filter(i => i >= 0), left = all.slice(0, eq[0] ?? 0);
    const right = all.slice((eq[eq.length - 1] ?? 0) + 1), less = right.length === 2 && "op" in right[0] && right[0].op === "-", last = right[right.length - 1];
    if (!eq.length || !last || !("num" in last) || right.length !== (less ? 2 : 1) || !left.some(t => "op" in t)) throw new Bad("form");
    const nums = left.flatMap(t => ("num" in t ? [t.num] : [])), want: Num = less ? { ...last.num, value: -last.num.value, text: "−" + last.num.text } : last.num;
    const from = new Map(nums.map(n => [n, find(n)] as const)), itself = (n: Num) => (n.unit === undefined || n.unit === "%") && [1, 100, nums.length - 1].includes(n.value);
    // "/ 3" is how many there are, also where the text has a 3 of its own ("三次"): that reading first, then the other
    const bare = new Map(nums.map(n => [n, itself(n) ? undefined : from.get(n)] as const)), first = worked(left, want, bare);
    return "bad" in first && nums.some(n => itself(n) && from.get(n)) ? better(worked(left, want, from), first) : first;
  } catch (e) {
    if (e instanceof Bad) return { bad: e.why };
    throw e;
  }
}
const better = (a: SumResult, b: SumResult) => ("bad" in a ? b : a);

const isOp = (t: Token | undefined, op: string) => !!t && "op" in t && t.op === op;

type From = ReadonlyMap<Num, Num | undefined>;
/**
 * One reading: `from` says which number of the text each one is (undefined = it stands for itself). With what the text
 * says each number is of ("每分钟 6 L"), and without. Without only where that cannot matter: nothing is multiplied by
 * such minutes, or it is a share.
 */
function worked(left: Token[], want: Num, from: From): SumResult {
  const its = [...from].filter((e): e is [Num, Num] => !!e[1]), texts = counted(its.map(([n, x]) => ({ ...x, ...(n.unit ? { unit: n.unit } : {}), ...(n.of ? { of: n.of } : {}) })));
  its.forEach(([n], i) => { from = new Map(from).set(n, texts[i]); });
  if (!texts.some(x => x.each)) return one(left, want, from, false);
  const plain = one(left, want, from, false), share = !("bad" in plain) && !plain.unit;
  if (share && !want.unit) return plain;
  const each = one(left, want, from, true);
  if (!("bad" in each)) return each;
  // "一袋 500 g，每次 18 g": what is left of the 500 g after 27 次. Bags are nothing the sum goes by (times always are)
  const loose = new Set(texts.flatMap(x => x.each ?? []).filter(e => isCounter(e) && !texts.some(x => x.unit === e)));
  if (loose.size) { const rest = one(left, want, from, true, loose); if (!("bad" in rest)) return rest; }
  return share || !belong(texts) || !left.some(t => isOp(t, "*") || isOp(t, "/")) ? plain : each;
}

function one(left: Token[], want: Num, from: From, each: boolean, loose?: ReadonlySet<string>): SumResult & { /** What it is in, before it is said as AI said it. */ unit?: string } {
  const nums = [...from.keys()], used = nums.filter(n => from.get(n)), to = want.unit ?? "", percent = /^(?:%|百分点)$/.test(to);
  const under = (n: Num) => left.some((t, i) => "num" in t && t.num === n && isOp(left[i - 1], "/"));
  // "15*20/100 = 3 g" where the text has 20 %: the 100 is that sign. A 100 by itself makes a share a percentage or takes
  // that back, nothing else; how many numbers went in is what they are divided by (a mean)
  const hundredth = nums.some(n => n.value === 100 && !from.get(n) && under(n)) && used.some(n => !n.unit && from.get(n)!.unit === "%");
  const itself = (n: Num) => (n.unit === "%" && n.value === 100) || (n.unit === undefined && (n.value === 1 || (n.value === used.length && under(n)) || (n.value === 100 && (percent || !to || (hundredth && under(n))))));
  if (!used.length || nums.some(n => !from.get(n) && !itself(n))) return { bad: "from" };
  const unit = (n: Num) => { const x = from.get(n), u = n.unit ?? (hundredth && x?.unit === "%" ? "" : x?.unit ?? ""); return each ? withEach(u, (x?.each ?? []).filter(e => !loose?.has(e))) : u; };
  let got: Value;
  try { got = new Reader(left, n => ({ v: n.value, unit: unit(n), real: !!from.get(n) })).all(); } catch (e) { if (e instanceof Bad) return { bad: e.why }; throw e; }
  if (got.unit && !percent && !to && nums.some(n => n.value === 100 && !from.get(n))) return { bad: "from" };
  // "= 45 片": how many there are, no 45 g
  if (want.of && [...powers(got.unit)].some(([form, n]) => n > 0 && !isCounter(form))) return { bad: "value" };
  // What AI left out: "(90 ℃ − 68 ℃) / 10 = 2.2 ℃" where the text says 10 分钟 is so much each minute
  // (268 元 for 5 L: so many 元 each L. The answer has to say so, core/spans.ts)
  const by = !each && want.unit && left.filter(t => "op" in t).length === 1 && got.quotient && used.length === 2 ? used.map(unit).filter(u => u && !/[/·]/.test(u) && powers(got.unit).get(u) === -1) : [];
  const out = new Set(used.flatMap(n => { const x = from.get(n)!; return [...(each ? x.each ?? [] : []), ...(x.unit && isSpan(x.unit) && (!n.unit || isCounter(x.unit)) ? [x.unit] : [])]; }).concat(by));
  // 27 人 of 332 份: a share of how many there are, whatever they are called
  if (percent && got.unit && left.some(t => isOp(t, "/")) && used.length > 1 && [...powers(got.unit)].every(([u]) => isCounter(u))) got = { ...got, unit: "", ...(nums.some(n => n.value === 100) ? { hundred: true } : {}) };
  const fit = got.unit && !percent ? fitted(got.unit, to, out) : undefined, raw = got.unit;
  if (fit) got = { ...got, unit: fit.unit };
  // "60 km/h", "3000 元/月" for so long, and 2 kW for 3 小时: what they go by is in the sum too, and gone from the result
  const says = powers(to || (fit?.unit ?? "")), goal = to || (fit?.unit ?? ""), gone = fit ? used.flatMap(n => goesBy(n.unit ?? from.get(n)!.unit ?? "")).filter(u => !says.has(u) && !(isSpan(u) && convert(1, u, goal) !== null)) : []; // (3 min/km for 8 km: the km are gone, the minutes are what it is)
  const over = fit && (fit.over.length || (each && raw !== "") || raw !== fit.unit || gone.length) ? [...new Set([...fit.over, ...(each ? [] : used.flatMap(n => from.get(n)!.each ?? []))])] : undefined; // (100 W for 5 小时 each day: the 500 Wh too)
  const points = to === "百分点" && got.unit === "%"; // 20.4 % − 19.8 % is 0.6 percentage points
  const v = to === got.unit || !to || points ? got.v : got.unit ? convert(got.v, got.unit, to, got.more) ?? (sameUnit(got.unit, to) ? got.v : NaN) : to === "%" ? got.v * (got.hundred ? 1 : 100) : (to === "倍" || isHowMany(to)) && got.quotient ? got.v : used.some(unit) ? NaN : got.v;
  const near = Math.abs(v - want.value) <= want.step / 2 * (1 + 1e-9), exact = Math.abs(v - want.value) <= 1e-9 * Math.max(1, Math.abs(v));
  // 500 g by 18 g each is 27.8: said as 27 (or 28) whole ones, it is shown what it comes to
  const whole = !exact && !!got.quotient && !got.unit && (!to || isHowMany(to)) && want.step === 1 && v >= 1 && Math.abs(v - want.value) < 1;
  const text = (n: Num, u: string) => n.text + (n.unit || n.of || !u ? "" : (u === "%" ? "" : " ") + u), end = to || got.unit;
  const shown = left.map((t, i) => ("num" in t ? text(t.num, from.get(t.num)?.unit ?? "") : t.op === "-" && (i === 0 || (left[i - 1] as { op?: string }).op === "(") ? "−" : SIGNS[t.op])).join("");
  if (!near && !whole) { const right = Number.isFinite(v) ? `${Number(v.toFixed(Math.max(0, Math.round(-Math.log10(want.step))) + (Number.isInteger(v) ? 0 : 1)))}${/^[%‰]$/.test(end) || !end ? "" : " "}${end}` : ""; return { bad: "value", ...(right ? { right: { shown: `${shown} = ${right}`, text: right } } : {}) }; }
  return { shown: `${shown} ${whole ? `≈ ${Number(v.toFixed(1))} →` : exact ? "=" : "≈"} ${text(want, end)}${over?.length ? "/" + over.join("·") : ""}`, result: { ...want, ...(end ? { unit: end } : {}), ...(got.more ? { more: true } : {}), ...(over ? { over: [...over, ...(loose ?? [])], each: over, spans: [...out, ...gone], many: [...powers(raw)].filter(([u, n]) => n > 0 && isCounter(u)).map(([u]) => u), long: used.map(n => from.get(n)!).filter(x => x.unit && isSpan(x.unit)) } : {}) }, used, unit: raw, ...(got.quotient ? { quotient: got.v } : {}), ...(whole ? { whole } : {}) };
}
