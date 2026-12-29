// Ratios ("1:16", "15:240"): a sum can only end in a number, so a ratio is right when what it says is what two numbers
// of the text come to when one is divided by the other, or when both its numbers stand in the sentence it is from.
// Which of the two is said first ("粉水比" or "水粉比") cannot be told here. Pure.
import type { Num } from "./numbers";
import { isHowMany, sameUnit } from "./units";

/** One number of the text divided by another, worked out (core/sum-check.ts). */
export interface Quotient { /** Not rounded. */ exact: number; /** As AI wrote it. */ said: number; used: readonly Num[] }

const near = (a: number, b: number) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));

/** Both numbers of a ratio among these, two different ones. alike = and of the same unit (15 g and 240 g, never 15 g and 240 s). */
function both(a: number, b: number, nums: readonly Num[], alike: boolean): boolean {
  return nums.some((x, i) => near(x.value, a) && nums.some((y, j) => i !== j && near(y.value, b) && (!alike || x.unit === y.unit || (!!x.unit && !!y.unit && sameUnit(x.unit, y.unit)))));
}

/** Does the ratio `n` come from one of these? quotes = the numbers of each sentence its part of the answer names. */
export function ratioHolds(n: Num, quotients: readonly Quotient[], quotes: readonly (readonly Num[])[]): boolean {
  if (!n.ratio) return false;
  const [a, b] = n.ratio.split(":").map(Number), written = n.text.split(/[:：]/).map(s => s.trim());
  if (!(a > 0) || !(b > 0)) return false;
  // 1:16.7 for 250 g and 15 g: rounded as finely as it is written, and at least to two digits; or as the sum rounds it
  const big = Math.max(a, b), step = 10 ** -((written[a > b ? 0 : 1].split(".")[1] ?? "").length);
  const rounded = (q: Quotient) => Math.min(a, b) === 1 && ((big >= 10 * step && Math.abs(big - Math.max(q.exact, 1 / q.exact)) <= step / 2 * (1 + 1e-9)) || (q.exact >= 1 && near(big, q.said)));
  return quotients.some(q => near(b / a, q.exact) || near(a / b, q.exact) || rounded(q) || both(a, b, q.used, false)) || quotes.some(x => both(a, b, x, true));
}

/** "0.62 倍" or "62%" for 24 ÷ 39 = 0.615…: rounded as finely as it is written, and at least to two digits. */
const foldHolds = (n: Num, quotients: readonly Quotient[]) => (n.unit === "倍" || n.unit === "%") && n.value >= 10 * n.step * (1 - 1e-9) && quotients.some(q => Math.abs(q.exact * (n.unit === "%" ? 100 : 1) - n.value) <= n.step / 2 * (1 + 1e-9));
/** Does "27 次" come from one of these: how many whole times the one goes into the other (500 g by 18 g each: 27, not 28)? */
export const timesHold = (n: Num, quotients: readonly Quotient[]): boolean => foldHolds(n, quotients) || isHowMany(n.unit) && quotients.some(q => near(n.value, q.said) || (n.value >= 1 && n.value === Math.floor(q.exact + 1e-9)));
