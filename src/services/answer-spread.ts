// "85.97 ± 0.57" with <calc>(86.6 + 85.5 + 85.8) / 3 = 85.97</calc>: a sum of AI's cannot say how far values spread
// (there is no root in one), but the values are in the sum of the mean, so the plugin works it out itself. Which way it
// was meant (of a sample, of all there are, of the mean) is not said: any of the three is right. Pure.
import { type Num, numbersIn, sameNumber } from "../core/numbers";
import { plainSum } from "../core/sum-check";
import type { Sums } from "./answer-sums";

interface Mean { mean: number; step: number; of: number[] }
/** "(a + b + c) / 3": the values a mean was taken of. */
function meanOf(sum: string): Mean | undefined {
  const m = /^\s*\(([^()]+)\)\s*\/\s*(\d+)\s*=\s*(\d+(?:\.\d+)?)/.exec(plainSum(sum)), of = m ? m[1].split("+").map(x => /^\s*(\d+(?:\.\d+)?)/.exec(x.replace(/,(?=\d{3})/g, ""))?.[1]).map(Number) : [];
  return m && of.length > 1 && of.length === Number(m[2]) && of.every(Number.isFinite) ? { mean: Number(m[3]), step: 10 ** -(m[3].split(".")[1]?.length ?? 0), of } : undefined;
}
/** The means of an answer whose sums hold. */
export const meansOf = (sums: Sums): Mean[] => [...sums].flatMap(([t, got]) => ("bad" in got ? [] : meanOf(t.text) ?? []));

const SPREAD = /标准(?:偏)?差|\b(?:SD|std|standard deviation)\b/i;
/** "86.77±0.35" stands in the texts: what comes after this mean there, for "86.77±0.57". */
function besideIt(mean: Num, texts: readonly string[]): { shown: string; num: Num }[] {
  return texts.flatMap(t => { const nums = numbersIn(t); return nums.flatMap((x, i) => { const m = nums[i - 1]; return x.spread && m && sameNumber({ ...mean, unit: undefined }, { ...m, unit: undefined }) ? [{ shown: t.slice(m.from, x.to), num: x }] : []; }); });
}
/**
 * Is `n` how far the values of a mean spread, and does it hold? undefined = nothing can be told: it is after no "±" (or
 * 标准差) of a mean that was worked out here or stands in the texts. there = the number itself stands in them.
 */
export function spreadHolds(src: string, n: Num, means: readonly Mean[], texts: readonly string[], there: boolean): { is: true } | { is: false; shown: string; right: string; /** It stands so in the texts, nothing was worked out. */ there?: true } | undefined {
  if (!n.spread && (there || !SPREAD.test(src.slice(Math.max(0, n.from - 24), n.from)))) return undefined;
  const before = n.spread ? numbersIn(src).filter(x => x.to <= n.from).pop() : undefined, beside = before ? besideIt(before, texts) : [];
  if (beside.some(x => x.num.value === n.value)) return { is: true };
  if (beside.length === 1) return { is: false, shown: beside[0].shown, right: beside[0].num.text, there: true };
  if (there || !means.length) return undefined;
  const own = before ? means.filter(m => sameNumber({ ...before, unit: undefined }, { ...before, unit: undefined, value: m.mean })) : [];
  const ways = (own.length ? own : means).map(m => {
    const mid = m.of.reduce((a, b) => a + b, 0) / m.of.length, off = m.of.reduce((a, b) => a + (b - mid) ** 2, 0), sd = Math.sqrt(off / (m.of.length - 1));
    return { m, sd, any: [sd, Math.sqrt(off / m.of.length), sd / Math.sqrt(m.of.length)] };
  });
  if (!ways.length) return undefined;
  if (ways.some(w => w.any.some(v => Math.abs(v - n.value) <= n.step / 2 + 1e-9))) return { is: true };
  if (n.spread && !own.length) return undefined; // (the mean before it is wrong: that is what is said)
  if (ways.length > 1 && ways.some(w => w.sd !== ways[0].sd)) return undefined;
  const right = ways[0].sd.toFixed(Math.max(0, Math.round(-Math.log10(n.step)))) + (/\s*[^\d.,\s]+$/.exec(n.text)?.[0] ?? "");
  return { is: false, shown: `SD(${ways[0].m.of.join(", ")}) = ${right}`, right };
}
