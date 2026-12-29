// What a discussion sends back to AI: the rounds that go with a question (choose.ts), each cut short, all together
// capped, with their real numbers and what stays behind between them. No Obsidian and no editor here.
import { OF_NUMBER } from "../core/source";
import { RECALL_ANSWER, RECALL_TOTAL, chooseRounds, clip } from "./choose";
import { countedRounds } from "./round-count";
import type { KeptRound } from "./round-format";

/** One of them, oldest first. n = which round it is (round-count.ts); gap = how many rounds right before it stay behind; cut = the middle of its answer does; bare = it has numbers with nothing behind them; more = it was looked up or pinned; near = it stands beside one that was looked up. */
export interface Recall { n?: number; id?: string; request: string; answer: string; taken: boolean; asked?: boolean; gap?: number; cut?: boolean; bare?: boolean; pin?: boolean; more?: boolean; near?: boolean }

/** One that was looked up or pinned: its question whole, its answer to this many. */
const MORE_ANSWER = 1200, NEAR_ANSWER = 400;

/** Where an answer has words or numbers with nothing behind them: general knowledge, a number found nowhere, one that was compared with nothing. */
export const bareParts = (r: Pick<KeptRound, "marks" | "loose">): (readonly [number, number])[] => [...(r.marks ?? []).filter(m => OF_NUMBER.has(m.is) || m.is === "known" || m.is === "soft").map(m => [m.from, m.to] as const), ...(r.loose ?? [])];
const hasBare = (r: KeptRound) => !r.asked && bareParts(r).some(([a, b]) => /\d/.test(r.answer.slice(a, b)));

export interface RecallHow<R> {
  /** Rounds that do not go at all (they stand in the prompt already). */
  skip?: (r: R) => boolean;
  /** What is sent for an answer instead of just its words. */
  said?: (r: R, answer: string) => string;
  /** What is asked now: rounds about it are looked up. */
  ask?: string;
  /** About a table or a drawing: every request that still holds goes, as far as there is room. */
  all?: boolean;
}

export function recallOf<R extends KeptRound>(all: readonly R[], how: RecallHow<R> = {}): Recall[] {
  const { skip, said } = how, rounds = countedRounds(all).flatMap((r, i) => (skip?.(r) ? [] : [{ r, n: i + 1 }]));
  if (!rounds.length) return [];
  const { go, more, near } = chooseRounds(rounds.map(x => x.r), how.ask, how.all);
  const out = go.map(i => {
    const { r, n } = rounds[i], extra = more.includes(i), max = near.includes(i) ? NEAR_ANSWER : extra ? MORE_ANSWER : RECALL_ANSWER, answer = clip(r.answer, max), sent = said?.(r, answer) ?? answer;
    return { i, x: { n, ...(r.id ? { id: r.id } : {}), request: r.request, answer: sent, taken: r.taken, ...(r.asked ? { asked: true } : {}), ...(answer !== r.answer && sent.includes("[…]") ? { cut: true } : {}), ...(hasBare(r) ? { bare: true } : {}), ...(r.pin ? { pin: true } : {}), ...(extra ? { more: true } : {}), ...(near.includes(i) ? { near: true } : {}) } };
  });
  const size = () => out.reduce((n, { x }) => n + x.request.length + x.answer.length, 0);
  // Too long all together: the ones beside a found one go first, then the older ones of the newest, then what was looked up, then what you pinned; the first one is cut shorter
  while (size() > RECALL_TOTAL && out.length > 2) {
    const least = (is: (x: Recall) => boolean) => out.findIndex(({ x }, k) => k > 0 && k < out.length - 1 && is(x));
    const k = [least(x => !!x.near), least(x => !x.more), least(x => !x.pin), least(() => true)].find(at => at > 0);
    if (k === undefined) break;
    out.splice(k, 1);
  }
  const first = out[0].x, room = size() > RECALL_TOTAL ? clip(first.answer, Math.max(200, RECALL_TOTAL - size() + first.answer.length)) : first.answer;
  if (room !== first.answer) out[0].x = { ...first, answer: room, cut: true }; // (long questions alone cut nothing)
  // What stays behind is said where it is missing, so that AI does not take it for never said
  return out.map(({ i, x }, k) => { const gap = k ? i - out[k - 1].i - 1 : 0; return gap > 0 ? { ...x, gap } : x; });
}
