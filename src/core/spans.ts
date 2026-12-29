// Of what time, or of how many, a number of a sum is: "每天跑 5 km，每周跑 6 天" is 5 km/d × 6 d/周, 30 km each 周. The
// days cancel like any unit; what is left under the line is what the result is said of. An answer that says it of
// something else ("每天跑 30 km") is wrong, however right the sum is. Pure.
import type { Num } from "./numbers";
import { convert, isCounter, powers, sameUnit, writtenOf } from "./units";

export const isTime = (u: string) => convert(1, u, "s") !== null || convert(1, u, "个月") !== null;
/** A unit something can be said "of each" of. */
export const isSpan = (u: string) => isTime(u) || isCounter(u);
const kin = (a: string, b: string) => a === b || convert(1, a, b) !== null;

/** What a number with this unit goes by, said in the unit itself: "60 km/h" → h, "10 元/kg" → kg, and "3 h" → h (2 kW for 3 h). */
export const goesBy = (unit: string): string[] => (isSpan(unit) ? [unit] : [...powers(unit)].filter(([, n]) => n < 0).map(([form]) => form));

/** 27 次 × 18 g is 486 g: how many times it was taken says nothing about what it is. 27 次 alone stays that. */
export function ofMany(unit: string): string {
  const ps = powers(unit), kept = new Map([...ps].filter(([form, n]) => n < 0 || !isCounter(form)));
  return kept.size && kept.size < ps.size ? writtenOf(kept) : unit;
}

/** The numbers of a sum with what they count, where another one is said of that: "每袋 500 g" and "3 袋", "一袋" and "3 袋". */
export function counted(nums: readonly Num[]): Num[] {
  const others = (n: Num, is: (x: Num) => boolean) => nums.some(x => x !== n && is(x));
  return nums.map(n => {
    const of = !n.unit && n.of && others(n, x => !!x.each?.includes(n.of!) || !!x.ones?.includes(n.of!)) ? n.of : undefined, ones = (n.ones ?? []).filter(e => others(n, x => x.of === e || x.unit === e));
    return of || ones.length ? { ...n, ...(of ? { unit: of } : {}), ...(ones.length ? { each: [...new Set([...(n.each ?? []), ...ones])] } : {}) } : n;
  });
}

/** One number is so much each day (or time, person), and another one is days: they belong together, "each day" cannot be left out. */
export const belong = (nums: readonly Num[]): boolean => nums.some(a => a.each?.some(e => nums.some(b => b !== a && b.unit !== undefined && kin(b.unit, e))));

/**
 * `unit` of a result, said as `to`: the times and counts of `left` that stay under the line are what it is said of, and
 * how many times it was multiplied by has no unit (2 次 × 15 g). undefined = it is not that kind of thing.
 */
export function fitted(unit: string, to: string, left: ReadonlySet<string>): { unit: string; over: string[] } | undefined {
  const fits = (u: string) => u === to || sameUnit(u, to) || convert(1, u, to) !== null;
  if (to && fits(unit)) return { unit, over: [] };
  const over: string[] = [], kept = new Map<string, number>(), wanted = powers(to);
  for (const [form, n] of powers(unit)) {
    if (n === -1 && left.has(form) && !wanted.has(form)) over.push(form);
    else if (!(n > 0 && isCounter(form) && !wanted.has(form))) kept.set(form, n);
  }
  const u = writtenOf(kept);
  if (!to) return u ? { unit: u, over } : { unit, over: [] };
  return u && fits(u) ? { unit: u, over } : undefined;
}

/** May the answer say `n` for what a sum came to (`y`)? "no" = it says it of another time; "unsure" = of one the sum has nothing of. */
export function saidOf(n: Num, y: Num): "yes" | "no" | "unsure" {
  const { over, spans } = y;
  if (!over) return "yes";
  if (n.ones?.some(e => spans?.includes(e) && !over.includes(e))) return "no";
  // "268 元 / 5 L = 53.6 元": right where the answer says 每升
  if (over.some(o => !isSpan(o) && !n.each?.includes(o) && !powers(n.unit ?? "").has(o))) return "no";
  const whole = (e: string) => !over.length && !!y.long?.some(x => Math.abs((convert(x.value, x.unit!, e) ?? 0) - 1) < 1e-9);
  const odd = (n.each ?? []).filter(e => !over.includes(e) && !whole(e));
  // It is so much a week, or it took ten minutes: "each year", "each second" cannot be. For 5 days "each week" may be
  const past = (e: string) => isTime(e) && !!y.long?.some(x => (convert(x.value, x.unit!, e) ?? 0) > 1 + 1e-9), told = over.some(o => n.each?.includes(o) || powers(n.unit ?? "").has(o));
  if (odd.some(e => spans?.includes(e) || past(e) || over.some(o => kin(o, e) || (isTime(o) && isTime(e))) || (over.length > 0 && !told))) return "no";
  // "每杯 15 g，喝 2 次": are two times two cups? Said of each cup, it may be either
  const mixed = !!y.many?.length && over.some(e => isCounter(e) && (n.each?.includes(e) || powers(n.unit ?? "").has(e)));
  return odd.length || mixed ? "unsure" : "yes";
}
