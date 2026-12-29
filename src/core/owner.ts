// The numbers of a text with the words that say what each is of, and which numbers are of one kind. Whose number it is
// (the one of another group, one side of a comparison) is a question of meaning: AI judges that, not rules here (user 12-29).
import { type Num, numbersIn } from "./numbers";
import { convert, sameUnit } from "./units";

export const oneKind = (a: Num, b: Num) => (a.ratio || b.ratio ? !!a.ratio && !!b.ratio : a.unit === b.unit || (!!a.unit && !!b.unit && (sameUnit(a.unit, b.unit) || convert(1, a.unit, b.unit) !== null)));

const bare = (s: string) => s.replace(/\*\*|==|~~|`/g, "").replace(/\s+/g, " ").trim();
/** Without marks of emphasis; no space where Chinese meets letters or digits ("第 2 组" is "第2组"). */
const plain = (s: string) => bare(s).replace(/(\p{Script=Han}) (?=[\p{L}\d])/gu, "$1").replace(/([A-Za-z\d]) (?=\p{Script=Han})/gu, "$1");
/** A number of a text with the words that say what it is of: those of its sentence so far, and only those right before it. The other numbers in them are "#". */
export interface Said { num: Num; whole: string; near: string; /** Its sentence. */ from: number; to: number }
export function saidNumbers(t: string, skip: readonly [number, number][] = []): Said[] {
  const nums = numbersIn(t).filter(n => !skip.some(([a, b]) => n.from >= a && n.to <= b)), out: Said[] = [], ends = /[。！？!?；;\n]|\.(?=\s|$)/g, cuts = [0, ...[...t.matchAll(ends)].map(m => m.index + 1), t.length];
  let c = 0;
  for (const num of nums) {
    while (c + 2 < cuts.length && cuts[c + 1] <= num.from) c++;
    const from = cuts[c], to = Math.max(cuts[c + 1], num.to);
    let whole = "", at = from;
    for (const x of nums) if (x.from >= from && x.to <= num.from) { whole += t.slice(at, x.from) + "#"; at = x.to; }
    whole = plain((whole + t.slice(at, num.from)).replace(/^\s*(?:[-*+>]|\d+[.)、])\s+/, ""));
    out.push({ num, whole, near: whole.split(/[，,、]|#/).filter(s => /[\p{L}\p{N}]/u.test(s)).pop()?.trim() ?? "", from, to: t[to - 1] === "\n" ? to - 1 : to });
  }
  return out;
}
