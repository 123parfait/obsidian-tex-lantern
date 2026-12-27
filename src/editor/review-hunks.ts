// What a rewrite changes in the text you selected (user 12-27): change by change, a number always whole with its unit
// ("18 g" → "18 mg", never "g" → "mg"), and which of them you did not ask for. Nothing is drawn or written here.
import { changesOf } from "../core/diff";
import { type NumberChanges, numberChanges, numbersOf, unitSlip } from "../core/number-changes";

/** `from`, `to` count from the start of the selected text. `odd` = numbers in it that you did not ask to change. */
export interface Hunk { from: number; to: number; old: string; insert: string; odd?: NumberChanges }
/** whole = most of it is new: one change for all of it. slip = only units were changed, the numbers were not worked out anew. */
export interface Rewrite { old: string; hunks: Hunk[]; whole: boolean; slip: boolean }

/** The sentence [from, to) stands in, or the row of a table. */
function around(text: string, from: number, to: number): [number, number] {
  let a = from, b = to;
  while (a > 0 && !/[。；;!?！？\n]/.test(text[a - 1])) a--;
  while (b < text.length && !/[。；;!?！？\n]/.test(text[b])) b++;
  return [a, b];
}

/** Each change with the numbers it touches made whole; changes in one number are one. */
function wholeNumbers(old: string, parts: readonly Hunk[]): Hunk[] {
  const nums = numbersOf(old), out: { from: number; to: number; parts: Hunk[] }[] = [];
  for (const h of parts) {
    const on = nums.filter(n => n.from < h.to && n.to > h.from), from = Math.min(h.from, ...on.map(n => n.from)), to = Math.max(h.to, ...on.map(n => n.to)), last = out[out.length - 1];
    if (last && from < last.to) { last.to = Math.max(last.to, to); last.parts.push(h); } else out.push({ from, to, parts: [h] });
  }
  return out.map(g => {
    let insert = "", at = g.from;
    for (const h of g.parts) { insert += old.slice(at, h.from) + h.insert; at = h.to; }
    return { from: g.from, to: g.to, old: old.slice(g.from, g.to), insert: insert + old.slice(at, g.to) };
  });
}

/**
 * `asked` = what you typed: numbers and units it names are wanted. `nowhere` = the numbers of the answer that stand in
 * nothing AI read; a number that was added and is not one of them has its source, and is not odd (left out: not known).
 */
export function rewriteOf(old: string, neu: string, asked = "", nowhere?: readonly string[]): Rewrite {
  const c = changesOf(old, neu), plain = c.changes.map(x => ({ from: x.from, to: x.to, old: x.old, insert: x.insert }));
  const hunks: Hunk[] = c.whole ? plain : wholeNumbers(old, plain), all = numberChanges(old, neu, asked);
  if (all) {
    const added = (n: NumberChanges, h: Hunk) => !!nowhere && !n.gone.length && !n.moved && !numbersOf(h.old).length && !n.came.some(x => nowhere.some(y => y.includes(x) || x.includes(y)));
    for (const h of hunks) {
      const [a, b] = c.whole ? [0, old.length] : around(old, h.from, h.to), odd = numberChanges(old.slice(a, b), old.slice(a, h.from) + h.insert + old.slice(h.to, b), asked);
      if (odd && !added(odd, h)) h.odd = odd;
    }
  }
  const was = numbersOf(old), odd = hunks.flatMap(h => h.odd?.came ?? []);
  return { old, hunks, whole: c.whole, slip: numbersOf(neu).some(n => !!unitSlip(n, was) && !odd.includes(n.text.trim())) };
}

/** The text with the changes in it, but for those you put back (`off`), and where they stand in it. */
export function withChanges(r: Rewrite, off: readonly number[]): { text: string; parts: [number, number][]; before: string } {
  let text = "", at = 0;
  const parts: [number, number][] = [], before: string[] = [];
  r.hunks.forEach((h, i) => {
    if (off.includes(i)) return;
    text += r.old.slice(at, h.from);
    if (h.insert) parts.push([text.length, text.length + h.insert.length]);
    if (h.old) before.push(h.old);
    text += h.insert;
    at = h.to;
  });
  return { text: text + r.old.slice(at), parts, before: before.join(" … ") };
}
