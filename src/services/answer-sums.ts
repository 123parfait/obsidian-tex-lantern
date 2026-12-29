// The sums of an answer (<calc>), each worked out again (core/sum-check.ts) from numbers of the texts, and from what
// other sums of the same answer came to: "27 × 18 g = 486 g", then "500 g − 486 g = 14 g", whichever comes first.
// "27" there is no number of the text: it is how many whole times 18 g goes into the 500 g the answer speaks of. That
// is worked out too, and shown. A number of the text may go in in another unit (0.5 kg as 500 g): shown as well. So may
// the way there ("3*60+5 = 185 秒"): the factors are the units' own, no numbers made up. Pure.
import type { Tag } from "../context/cite";
import { type Num, bareNumbers, numbersIn, sameNumber, turnedInto } from "../core/numbers";
import type { Quotient } from "../core/ratio";
import { checkSum } from "../core/sum-check";
import { turnsIn } from "../core/turn-sum";
import { convert, isCount, isHowMany, powers, writtenOf } from "../core/units";
import type { Texts } from "./answer-texts";

export interface Worked { shown: string[]; /** What it came to (and what that may also be called). */ derived: Num[]; /** What went in. */ used: Num[]; /** The same numbers, each with the unit it was read with. */ as: Num[]; /** Those that were read without one: how many there are, of nothing one place could be shown for. */ bare: Num[]; quotients: Quotient[]; /** The numbers of the texts it all goes back to, also through other sums. */ roots: Num[] }
/** It does not hold: right = what it really comes to. */
export interface Bad { bad: "form" | "from" | "value"; right?: { shown: string; text: string } }
export type Sums = ReadonlyMap<Tag, Worked | Bad>;

/** The number of the texts this one is, in another unit if need be; `turned` = "0.5 kg = 500 g". */
function inTexts(n: Num, texts: Texts): { num: Num; turned?: string } | undefined {
  const got = texts.find(n)?.num;
  if (got) return { num: got };
  const from = texts.find(n, turnedInto)?.num;
  return from && { num: from, turned: `${from.text}${from.per && !n.per ? "/" + from.per : ""} = ${n.text}` };
}

/** `n` = how many whole times one amount goes into another: `size` of them are what it is multiplied with. */
function wholeTimes(n: Num, sizes: readonly Num[], amounts: readonly Num[]): { shown: string; quotient: Quotient } | undefined {
  if ((n.unit && !isHowMany(n.unit)) || !Number.isInteger(n.value) || n.value < 2) return undefined;
  for (const b of sizes) for (const a of amounts) {
    const each = a.unit && b.unit && b.value > 0 ? convert(b.value, b.unit, a.unit) : null, v = each ? a.value / each : 0;
    if (Math.floor(v + 1e-9) !== n.value) continue;
    const round = Number(v.toFixed(1));
    return { shown: `${a.text} ÷ ${b.text} ${Math.abs(v - round) < 1e-9 ? "=" : "≈"} ${round}`, quotient: { exact: v, said: v, used: [a, b] } };
  }
  return undefined;
}

/**
 * Whose unit a number of a sum has that is written without one ("7.5*15.6 = 117"): the one it has in the sentence the sum
 * stands behind, or in what AI quoted for it, or in what another sum came to, or elsewhere in the answer; else only the
 * one all the texts agree on. (The first 3 of the texts may be 3 mm of something else: "2 × 2 × 5 × 3" samples were
 * read as h·h·N·mm, trial of 12-28.)
 */
function meant(n: Num, near: Near, before: readonly Num[], texts: Texts): Num | undefined {
  const got = texts.find(n)?.num, mine = (l: readonly Num[]) => { const all = l.filter(x => x.unit && !x.ratio && x.value === n.value); return all.every(x => x.unit === all[0].unit) ? all[0] : undefined; };
  if (got?.unit && !isCount(got.unit) && near.counts.includes(n.value)) return n;
  if (!got || texts.agreed(n)) return got;
  return mine(near.here) ?? before.find(x => sameNumber(n, x)) ?? mine(near.all) ?? n;
}
interface Near { here: readonly Num[]; /** Said there to be how many of something ("5 根"). */ counts: readonly number[]; all: readonly Num[] }

function one(t: Tag, texts: Texts, came: ReadonlyMap<Num, Num[]>, amounts: readonly Num[], near?: Near): Worked | Bad {
  const as = new Map<Num, Num>(), before = [...came.keys()], rootsOf = (nums: readonly Num[]) => [...new Set(nums.flatMap(n => (inTexts(n, texts) ? [n] : came.get(before.find(x => sameNumber(n, x)) ?? n) ?? [n])))];
  const times = new Map<Num, ReturnType<typeof wholeTimes>>(), own = numbersIn(t.text), sizes = own.filter(n => n.unit && inTexts(n, texts));
  const sum = checkSum(t.text, n => {
    const got = (near && !n.unit && !n.of ? meant(n, near, before, texts) : texts.find(n)?.num) ?? before.find(x => sameNumber(n, x));
    if (got && near) as.set(n, got);
    if (got) return got;
    const w = wholeTimes(n, sizes, amounts);
    if (w) times.set(n, w);
    // (as it is written here: the units of the sum are these)
    return (w || inTexts(n, texts)) && n;
  });
  if ("bad" in sum) {
    // "0.5 kg = 500 g": nothing to work out but the unit
    const [from, to] = own, only = own.length === 2 && /^\s*[=＝]\s*$/.test(t.text.slice(from.to, to.from)) && !t.text.slice(0, from.from).trim() && !t.text.slice(to.to).trim();
    if (!only) return sum;
    if (!inTexts(from, texts)) return { bad: "from" };
    return turnedInto(to, from) || sameNumber(to, from) ? { shown: [`${from.text} = ${to.text}`], derived: [to], used: [from], as: [from], bare: [], quotients: [], roots: rootsOf([from]) } : { bad: "value" };
  }
  const { result, quotient } = sum, parts = [...times.values()].flatMap(w => w ?? []), quotients = parts.map(w => w.quotient), derived = [result];
  if (quotient !== undefined) {
    quotients.push({ exact: quotient, said: sum.whole ? quotient : result.value, used: sum.used });
    if (result.unit === undefined && !sum.whole && !result.ratio) derived.push({ ...result, unit: "倍" }); // 240 g / 15 g = 16: 16 times as much
  }
  // 30 km each week is 30 km/周 too
  if (result.unit && result.over?.length === 1) derived.push({ ...result, unit: `${result.unit}/${result.over[0]}` });
  // …and 80 元/人 is 80 元 for each
  const ps = powers(result.unit ?? ""), under = [...ps].filter(([, n]) => n < 0).map(([u]) => u);
  if (under.length && under.length < ps.size) derived.push({ ...result, unit: writtenOf(new Map([...ps].filter(([, n]) => n > 0))), over: under, each: under, spans: under });
  // Between two shares: said in percentage points
  if (result.unit === "%" && !/[÷×]/.test(sum.shown)) derived.push({ ...result, unit: "百分点" });
  const turned = [...parts.flatMap(w => w.quotient.used), ...sum.used].flatMap(n => (before.some(x => sameNumber(n, x)) ? [] : inTexts(n, texts)?.turned ?? []));
  const used = sum.used.filter(n => !times.has(n));
  return { shown: [...new Set([...turned, ...parts.map(w => w.shown), sum.shown])], derived, used, as: used.map(n => as.get(n) ?? n), bare: used.filter(n => as.has(n) && !as.get(n)!.unit), quotients, roots: rootsOf([...sum.used.filter(n => !times.has(n)), ...parts.flatMap(w => w.quotient.used)]) };
}

/** A sum of bare numbers: "7.5*15.6 = 117", "(990-840)/840 = 17.9%". */
const NO_UNITS = /^[\d\s.,+\-−*×/÷()（）]+[=≈][^=≈+*×/÷]*$/;

/** One sum; one that does not hold as it is written is read again with its changes of unit taken as such (core/turn-sum.ts). */
function read(t: Tag, beside: readonly Num[], texts: Texts, before: ReadonlyMap<Num, Num[]>, amounts: readonly Num[], near: Near): Worked | Bad {
  const got = one(t, texts, before, amounts), ok = (x: Worked | Bad): x is Worked => !("bad" in x);
  if (NO_UNITS.test(t.text) && bareNumbers(t.text.split(/[=≈]/)[0]).some(n => texts.find(n) && (!texts.agreed(n) || near.counts.includes(n.value)))) {
    // Which reading is meant: the one that comes to a number of its sentence. No such number there ("一共 64 个"): the careful one
    const said = beside.filter(n => n.unit && !n.ratio), fits = (x: Worked | Bad) => ok(x) && said.some(n => x.derived.some(y => sameNumber(n, y) || turnedInto(n, y)));
    if (!fits(got)) {
      const want = Number(/=\s*(-?[\d.]+)\s*%?\s*$/.exec(t.text)?.[1]), as = said.find(n => n.value === want && !isCount(n.unit)), text = as && !/[^\d\s]\s*$/.test(t.text) ? `${t.text.trim()} ${as.unit}` : t.text;
      for (const x of [one({ ...t, text }, texts, before, amounts, near), one(t, texts, before, amounts, near)]) if (ok(x) && (fits(x) || !said.length || !ok(got))) return x;
    }
  }
  if (ok(got)) return got;
  for (const text of turnsIn(t.text, [...texts.given(), ...before.keys()], beside)) { const turned = one({ ...t, text }, texts, before, amounts); if (!("bad" in turned)) return turned; }
  return got;
}

/** Every sum of the answer. One that needs what another came to is tried again after it. */
export function workOut(pieces: readonly { src: string; tags: readonly Tag[] }[], texts: Texts): Sums {
  const beside = new Map(pieces.flatMap(p => p.tags.filter(t => t.kind === "calc").map(t => [t, numbersIn(p.src)] as const))), tags = [...beside.keys()], out = new Map<Tag, Worked | Bad>(), known = new Map<Num, Num[]>();
  if (!tags.length) return out;
  const inAnswer = pieces.flatMap(p => numbersIn(p.src)), nearOf = (t: Tag, here: readonly Num[]): Near => ({ here: [...here, ...pieces.filter(p => p.tags.includes(t)).flatMap(p => p.tags.filter(x => x.kind === "src").flatMap(x => numbersIn(x.text, { words: true })))], counts: pieces.filter(p => p.tags.includes(t)).flatMap(p => { const own = numbersIn(p.src); return bareNumbers(p.src).filter(n => n.of && !n.unit && !own.some(x => x.from < n.to && n.from < x.to)).map(n => n.value); }), all: inAnswer });
  const amounts = [...pieces.map(p => p.src), ...tags.map(t => t.text), texts.c.typed ?? ""].flatMap(s => numbersIn(s)).filter(n => n.unit && inTexts(n, texts));
  for (let left = tags, more = true; more && left.length;) {
    more = false;
    for (const t of left) {
      const got = read(t, beside.get(t)!, texts, known, amounts, nearOf(t, beside.get(t)!));
      out.set(t, got);
      if (!("bad" in got)) { for (const n of got.derived) known.set(n, got.roots); more = true; }
    }
    left = left.filter(t => "bad" in out.get(t)!);
  }
  return out;
}
