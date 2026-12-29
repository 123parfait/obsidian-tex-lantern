// What an answer only says again of this discussion: numbers you typed, or that were compared before, and words of
// yours. For an answer, or a part of one, that AI gave no source for (services/task-check.ts). Pure.
import { type Num, numbersIn, sameNumber } from "../core/numbers";
import { calledOld, replacedBy } from "../core/old-values";
import type { Mark } from "../core/source";
import { isCount } from "../core/units";
import { yourWords } from "../core/your-words";
import { type CheckWith, type Piece, isBlock, typedNumbers } from "./answer-check";

/**
 * All the numbers of an answer (not how many of something) are ones you typed in this discussion ("yours"), or that and
 * ones compared before ("before"). No number in it: words of yours, with what you typed (`said`).
 */
export function saidBefore(answer: string, c: CheckWith): Pick<Mark, "is" | "said"> | undefined {
  const all = numbersIn(answer).filter(n => !isCount(n.unit)), typed = c.typed ?? "", yours = numbersIn(typed, { words: true }), bare = typedNumbers(typed), checked = numbersIn(c.checked ?? "", { words: true });
  const mine = (n: Num) => yours.some(x => sameNumber(n, x)) || bare.some(x => sameNumber({ ...n, unit: undefined }, x));
  if (!all.length) { const said = yourWords(answer, typed); return said.length ? { is: "yours", said: said.slice(0, 2) } : undefined; }
  if (!all.every(n => mine(n) || checked.some(x => sameNumber(n, x)))) return undefined;
  // One you changed since is not simply something you said (it is marked as old)
  if (all.some(n => { const g = replacedBy(n, answer.slice(0, n.from), c.gone ?? []); return g && !calledOld(answer, g); })) return undefined;
  return { is: all.every(mine) ? "yours" : "before" };
}

/** Parts AI gave nothing for, between others it did, that only say again what you typed. */
export function yourParts(pieces: readonly Piece[], marks: readonly Mark[], c: CheckWith): Mark[] {
  let at = 0;
  return pieces.flatMap(p => {
    const from = at, to = at += p.src.length;
    if (isBlock(p.src) || marks.some(m => m.from < to && m.to > from)) return [];
    const said = yourWords(p.src, c.typed ?? "", true);
    return said.length ? [{ from, to, is: "yours", said }] : [];
  });
}
