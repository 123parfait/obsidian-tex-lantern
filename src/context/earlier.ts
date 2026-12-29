// The earlier rounds of a discussion, as they go back to AI, and what is said about those that stay behind (prompts.ts).

/** One earlier round of the discussion a request belongs to (discuss/talks.ts). */
export interface Earlier { /** Which round of the discussion it is. */ n?: number; pin?: boolean; request: string; answer: string; taken: boolean; asked?: boolean; gap?: number; cut?: boolean; bare?: boolean }

/** Said only when something of the discussion stays behind (user, 12-26): AI must not take it for never said, nor fill it in. */
export function leftOut(earlier: readonly Earlier[]): string {
  const gap = earlier.some(r => r.gap), cut = earlier.some(r => r.cut);
  if (!gap && !cut) return "";
  return ` This is not the whole discussion: ${[gap ? "rounds in the middle are left out (it says where and how many)" : "", cut ? "[…] stands where the middle of a long answer is left out" : ""].filter(Boolean).join(", and ")}. You do not know what was said there. When the request needs something from the discussion that you do not find below, never say that it was not discussed or that the user did not tell you, and never fill it in: say in one short sentence that some earlier rounds of this discussion were not sent to you this time and that it is not in the ones you have, and answer the rest. If nothing can be answered without it, reply with only <ask>one short question that says so and asks for it</ask>. Never use <need> for it: <need> is only for the user's other notes, and what was said in this discussion is not found there.`;
}

/** Said only when an earlier answer has numbers with nothing behind them (user, 12-26: what AI said itself is no basis). */
export const ownNumbers = (earlier: readonly Earlier[]) => (earlier.some(r => r.bare) ? " Numbers you gave below as general knowledge or without a source are no source now either: when you use one again, mark it as general knowledge again, never as a fact about the user's material." : "");

/** Your own words from rounds that stay behind, that may be about the request or hold for all of it (discuss/own-lines.ts; "" = none). */
export const ownWords = (lines: readonly { n: number; said: string }[]) => (lines.length ? `From the rounds left out, only what the user said themselves (your answers to it are not here). Use what the request needs, keep to what they asked for from then on, and leave the rest alone:\n${lines.map(l => `[${l.n}] ${l.said}`).join("\n")}` : "");

interface Changed { was: string; now: string; round: number; /** What it is of, where the same number also stands for something else. */ of?: string; /** It was worked out from this one. */ calc?: string }
/** Values you changed later in the discussion ("" = none): the old ones may stand in the rounds that go along. maybe = given twice, differently, without saying that the first one was wrong. */
export function changedValues(list: readonly Changed[], maybe: readonly Changed[] = []): string {
  const plain = list.filter(v => !v.calc), sums = list.filter(v => v.calc);
  return [
    plain.length ? `Values the user changed during this discussion: ${plain.map(v => `${v.was}${v.of ? ` (for ${v.of} only)` : ""} is now ${v.now} (said in round ${v.round})`).join("; ")}. Always use the new ones. Name an old one only when you are asked about it, and say in the same sentence that it is the old one.` : "",
    sums.length ? `Worked out earlier from a value that was changed since: ${sums.map(v => `${v.was} (from ${v.calc}, now ${v.now})`).join("; ")}. Never use these results again: work them out anew from the new values.` : "",
    maybe.length ? `Given twice, differently, and the user did not say which one holds: ${maybe.map(v => `${v.was}, and later ${v.now} (round ${v.round})`).join("; ")}. When you use one of them, say in one short sentence that both were given.` : "",
  ].filter(Boolean).join("\n");
}
