// The numbers of an inference (services/review-judge.ts). AI says that its facts are right; what the plugin can tell is
// whether its numbers come from anywhere. In a real run (12-28) 12 of 88 right inferences were said to have a number
// found nowhere: it stood in a table, whose head has the unit, or it was a difference of two numbers. Both count now.
import { factsOf } from "../core/facts";
import type { Stated } from "../tasks/review-items";

const DIGITS = /\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?/g;
const valuesOf = (t: string) => [...t.matchAll(DIGITS)].map(m => Number(m[0].replace(/,/g, "")));
/** Lines with several numbers are rows of a table: a number there has its unit in the head. */
const inRows = (texts: readonly string[]) => new Set(texts.flatMap(t => t.split("\n")).map(valuesOf).filter(v => v.length >= 3).flat());

/** Does it come from two of these numbers: their difference, sum, middle or ratio, or by how many per cent they differ? */
function workedOut(value: number, step: number, from: readonly number[], percent: boolean): boolean {
  const is = (x: number) => Math.abs(Math.abs(x) - value) <= step / 2 + 1e-9, list = [...new Set(from)].slice(0, 40);
  return list.some((a, i) => list.some((b, j) => i !== j && (is(a - b) || is(a + b) || is((a + b) / 2) || (b !== 0 && (is(a / b) || (percent && (is(100 * a / b) || is(100 * (a - b) / b))))))));
}

/**
 * The numbers an inference names that come from nowhere, neither from the material nor from what you said: nobody can
 * say then that its facts are right, whatever AI says. `passages` = what AI named for each one, by its number.
 * (All statements at once: the numbers of a whole paper are read for it.)
 */
export function absentIn(list: readonly Stated[], texts: readonly string[], passages: ReadonlyMap<number, string>): Map<number, string[]> {
  const out = new Map<number, string[]>(), some = list.filter(s => /\d/.test(s.text)), starts: number[] = [];
  if (!some.length) return out;
  let say = "", rows: Set<number> | undefined, all: Set<number> | undefined;
  for (const s of some) { starts.push(say.length); say += s.text.replace(/^\s*\d{1,9}[.)]\s/, m => " ".repeat(m.length)) + "\n"; }
  for (const f of factsOf(say, texts)) {
    if (!f.missing.length) continue;
    const st = some[starts.filter(x => x <= f.from).length - 1], near = passages.get(st.k) ?? "";
    const left = f.missing.filter(word => {
      const m = /^\s*[-−–]?\s*(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)(.*)$/su.exec(word);
      if (!m) return true;
      const digits = m[1].replace(/,/g, ""), value = Number(digits), step = 10 ** -(digits.split(".")[1]?.length ?? 0), own = valuesOf(st.text);
      own.splice(own.indexOf(value), 1);
      if (valuesOf(near).includes(value) || (rows ??= inRows(texts)).has(value) || (!m[2].trim() && (all ??= new Set(texts.flatMap(valuesOf))).has(value))) return false;
      return !workedOut(value, step, [...own, ...valuesOf(near)], /%|％|百分/.test(m[2]));
    });
    if (left.length) out.set(st.k, [...out.get(st.k) ?? [], ...left]);
  }
  return out;
}
