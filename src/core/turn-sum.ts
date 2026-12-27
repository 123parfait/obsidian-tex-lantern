// A sum in which AI spelled out how a unit is changed: "3*60+5 = 185 秒" for 3 分 05 秒, "15 g * 1000 mg/g = 15000 mg",
// "(18-15)*1000 = 3000 mg". The 60 and the 1000 stand in no text and are no numbers of it: they are what the units say.
// Here such a sum is written as what it means ("3 分 05 秒 = 185 秒", "(18-15) = 3000 mg"), and core/sum-check.ts works
// that out, units and all: a wrong factor (15*100 = 1500 mg) is not one, so that sum stays as it is and does not hold.
// No list of factors: core/units.ts knows how units turn into each other. Pure.
import type { Num } from "./numbers";
import { plainSum } from "./sum-check";
import { NEARBY, UNIT, convert } from "./units";

interface Item { from: number; to: number; op?: string; v?: number; /** Its unit as it is written. */ unit?: string }
const SIGN = `(?:${UNIT}|${NEARBY})`, ITEM = new RegExp(`\\s*(?:([-+*/()=])|(\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?|\\d+(?:\\.\\d+)?)(?:\\s*(${SIGN}(?:\\s*/\\s*${SIGN})?))?)`, "uy");
/** Longer sums than this are not looked at. */
const MOST = 60;

function itemsOf(s: string): Item[] | null {
  const out: Item[] = [];
  ITEM.lastIndex = 0;
  while (ITEM.lastIndex < s.length) {
    const at = ITEM.lastIndex, from = at + /^\s*/.exec(s.slice(at))![0].length, m = ITEM.exec(s);
    if (!m || out.length >= MOST) return null;
    out.push({ from, to: ITEM.lastIndex, ...(m[1] ? { op: m[1] } : { v: Number(m[2].replace(/,/g, "")), ...(m[3] ? { unit: m[3] } : {}) }) });
  }
  return out;
}

/** "(3*60)+5" is "3*60+5": brackets around a product that change nothing (after a "/" they do). */
const unwrap = (s: string) => s.replace(/(^|[-+*(])(\s*)\(([^-+()=]*)\)(?=\s*(?:[-+*/)=]|$))/g, "$1$2$3");

const near = (a: number, b: number) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
const is = (x: Item | undefined, ops: string) => !!x?.op && ops.includes(x.op);

/** What a row "3 * 60 + 5" comes to without its units (null = not such a row). */
function valueOf(row: readonly Item[]): number | null {
  let sum = 0, part = row[0].v, sign = 1;
  if (part === undefined) return null;
  for (let i = 1; i < row.length; i += 2) {
    const o = row[i].op, v = row[i + 1]?.v;
    if (v === undefined || !o || !"+-*/".includes(o)) return null;
    if (o === "*") part *= v; else if (o === "/") part /= v; else { sum += sign * part; sign = o === "+" ? 1 : -1; part = v; }
  }
  return sum + sign * part;
}

/** May this row be taken out as one amount: is it worked out by itself where it stands? */
function byItself(all: readonly Item[], i: number, j: number): boolean {
  const added = all.slice(i, j + 1).some(x => is(x, "+-")), before = all[i - 1], after = all[j + 1];
  return added ? (!before || is(before, "(+")) && is(after, ")+-=") : !is(before, "*/");
}

/** Does a row that begins with `v` begin with this amount: with its first figure ("3 分 05 秒" → 3; one in words has none), or with all of it (185)? */
const leads = (x: Said, v: number) => x.first === null || x.first === v || near(x.value, v);

/** An amount of the texts, worked out once for the whole sum: its first figure, and what it is in the units around. */
interface Said { text: string; value: number; first: number | null; as: number[] }
function saidOf(x: Num, units: readonly string[]): Said {
  const m = /\d[\d,，]*(?:\.\d+)?/.exec(x.text);
  return { text: x.text, value: x.value, first: m && Number(m[0].replace(/[,，]/g, "")), as: [x.value, ...units.map(u => convert(x.value, x.unit!, u)).filter((v): v is number => v !== null)] };
}

/** The amount of the texts that this row only says in another unit. */
function amountOf(row: readonly Item[], amounts: readonly Said[]): Said | undefined {
  if (!row.some(x => is(x, "*/"))) return undefined;
  const v = valueOf(row);
  return v === null ? undefined : amounts.find(x => leads(x, row[0].v!) && x.as.some(t => near(t, v)));
}

/**
 * The sum with its changes of unit written as such; none = there are none in it. Where AI wrote no unit there is a second
 * way to read it, without one ("210/(2*60+30) = 1.4 g" a second: 210/150). `amounts` = the numbers it may
 * rest on, `beside` = those of the sentence it belongs to (they say what unit "= 185" is).
 */
export function turnsIn(said: string, amounts: readonly Num[], beside: readonly Num[]): string[] {
  const s = unwrap(plainSum(said).trim()), all = itemsOf(s), eq = all?.findIndex(x => x.op === "=") ?? -1, last = all?.[all.length - 1];
  if (!all || eq < 1 || last?.v === undefined) return [];
  const given = amounts.filter(x => x.unit && !x.ratio), end = last.unit ? undefined : beside.find(x => x.unit && x.value === last.v)?.unit;
  const units = [...new Set([...all.flatMap(x => (x.unit ? [x.unit] : [])), ...beside.flatMap(x => (x.unit ? [x.unit] : []))].flatMap(u => [u, ...u.split(/\s*[/·⋅]\s*/)]))];
  const known = [...new Map(given.map(x => [`${x.text} ${x.value} ${x.unit}`, x])).values()].map(x => saidOf(x, units));
  const cuts: { from: number; to: number; put: string; bare?: string }[] = [];
  for (let i = 0; i < eq; i++) {
    // "(18-15)*1000": the 1000 goes, the units say it
    if (is(all[i], "*/") && is(all[i - 1], ")") && all[i + 1]?.v !== undefined && i + 1 < eq) {
      const k = is(all[i], "*") ? all[i + 1].v! : 1 / all[i + 1].v!, inside = given.filter(x => all.slice(0, i).some(y => y.v === x.value));
      if (inside.some(x => units.some(u => u !== x.unit && near(convert(1, x.unit!, u) ?? NaN, k)))) cuts.push({ from: all[i].from, to: all[i + 1].to, put: "" });
      continue;
    }
    if (all[i].v === undefined) continue;
    for (let j = eq - 1; j > i; j--) {
      const row = all.slice(i, j + 1), x = all[j].v !== undefined && byItself(all, i, j) ? amountOf(row, known) : undefined;
      if (!x) continue;
      cuts.push({ from: all[i].from, to: all[j].to, put: x.text, ...(row.some(y => y.unit) ? {} : { bare: String(x.value) }) });
      i = j;
      break;
    }
  }
  if (!cuts.length) return [];
  const written = (bare: boolean) => {
    let out = "", at = 0;
    for (const c of cuts) { out += s.slice(at, c.from) + (bare ? c.bare ?? c.put : c.put); at = c.to; }
    return out + s.slice(at) + (end ? ` ${end}` : "");
  };
  return [...new Set([written(false), written(true)])];
}
