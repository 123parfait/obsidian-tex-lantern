// Which values of a discussion do not hold any more (0.5.5, user 12-26): the ones you replaced (core/old-values.ts), and
// results the plugin worked out from one of those: they have to be worked out again. Only where the sum that is kept
// with the answer shows it; a result AI simply stated is not guessed about. No editor here.
import { type Num, numbersIn, sameNumber } from "../core/numbers";
import { type Replaced, changedIn } from "../core/old-values";
import type { KeptRound } from "./round-format";

type Said = Pick<KeptRound, "request" | "marks">;
/** "120 g × 2 = 240 g": the numbers that went in, and the result. */
function sumOf(shown: string): { used: Num[]; result: Num } | null {
  const eq = shown.lastIndexOf("="), result = eq < 0 ? undefined : numbersIn(shown.slice(eq + 1), { words: true })[0];
  return result ? { used: numbersIn(shown.slice(0, eq), { words: true }), result } : null;
}

/** After these rounds and what is asked now. */
export function changedValuesOf(rounds: readonly Said[], asked: string): { gone: Replaced[]; maybe: Replaced[] } {
  const { gone, maybe } = changedIn([...rounds.map(r => r.request), asked]), out = [...gone];
  rounds.forEach((r, i) => {
    for (const s of (r.marks ?? []).flatMap(m => m.sums ?? []).map(sumOf)) {
      if (!s) continue;
      // Worked out anew since, or said by you afterwards: it holds
      const old = out.findIndex(g => g.calc && g.by <= i && sameNumber(g.old, s.result));
      if (old >= 0) out.splice(old, 1);
      const from = out.find(g => g.by > i && !g.only && s.used.some(n => sameNumber(n, g.old)));
      const again = from && [...rounds.map(x => x.request), asked].slice(from.by).some(t => numbersIn(t, { words: true }).some(n => sameNumber(n, s.result)));
      if (from && !again && !out.some(g => sameNumber(g.old, s.result))) out.push({ old: s.result, now: from.now, nowNum: from.nowNum, by: from.by, of: { runs: [], labels: [] }, calc: from.calc ?? from.old.text });
    }
  });
  return { gone: out, maybe };
}
