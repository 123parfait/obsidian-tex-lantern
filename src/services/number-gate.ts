// Right before AI's rewrite takes the place of your own text as one piece: a table, a rewrite put in from its
// discussion, 替换选中文字. (Other rewrites are reviewed change by change, editor/review.ts.) Are numbers or units in
// it that you did not ask to change, they are named first, and nothing goes in before you say so (user 12-26).
import { type NumberChanges, numberChanges } from "../core/number-changes";
import { type Compared, badNumbers, checkMe, otherNumbers } from "../discuss/to-note";

export interface NumbersAsk extends NumberChanges { /** Found in nothing AI read: they go in with 〔待查〕 after them. */ unsure: string[]; /** 照样写进去. */ anyway(): void; /** Left as it is. */ back(): void }

export class NumberGate {
  private agreed = "";
  constructor(private ask: () => ((a: NumbersAsk) => void) | undefined) {}

  /**
   * May `neu` (as it goes in) take the place of `old`? r = the answer it is from, text = only this part of it. false = you
   * are asked; `again` runs the same way in once more if you say yes.
   */
  pass(w: { old: string; neu: string; asked: string; r?: Compared; text?: string }, again: () => void, back: () => void): boolean {
    const { old, neu, asked, r, text } = w, show = this.ask(), key = old + "\u0000" + neu, got = show && this.agreed !== key ? numberChanges(old, neu, asked) : null;
    if (!show || !got) return true;
    const unsure = r && neu.includes(checkMe()) ? [...new Set([...badNumbers(r), ...otherNumbers(r)].filter(b => !b.mark.use).map(b => b.text).filter(b => !text || text.includes(b)))] : [];
    show({ ...got, came: got.came.filter(n => !unsure.includes(n)), unsure, back, anyway: () => { this.agreed = key; try { again(); } finally { this.agreed = ""; } } });
    return false;
  }
}
