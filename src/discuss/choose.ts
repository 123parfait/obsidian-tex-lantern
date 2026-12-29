// Which earlier rounds go back to AI with a question (0.5.5 long discussions): every one while they are short together,
// else the first one and the newest; the ones you pinned (固定); and at most two more that are about what is asked now, looked for here in the words that
// were said (no AI, nothing is sent for it). A found round that was put right later brings the round that did it, so an
// old value never goes alone. Nothing found = nothing added: AI is told what stays behind (context/earlier.ts). Pure.
import { asksBack } from "../core/hand-changes";
import { numbersIn, sameNumber } from "../core/numbers";
import { changedIn } from "../core/old-values";
import { onlyForm } from "./only-form";
import type { KeptRound } from "./round-format";
import { standingAsks } from "./standing-asks";

/**
 * Rounds sent back to AI: all of them while they are short together (user 12-26: after 8 short questions AI no longer
 * knew what was said in the 2nd). Past RECALL_WHOLE characters the oldest ones after the first stay behind, never the
 * first and the last few. 6,000 = about 40 short rounds; it is what is read again with every question, at most some
 * 5,000 tokens in Chinese (1,500 in English), a third of what the note itself may take.
 */
export const RECALL_LAST = 5, RECALL_WHOLE = 6000;
/** One answer sent back to AI is cut to this many characters, and all of them together to this many. */
export const RECALL_ANSWER = 3000, RECALL_TOTAL = 12000;
/** At most this many are looked up for a question (not counting what put them right, and the rounds right beside them), and at most this many pinned. */
export const FOUND_ROUNDS = 2, PINS_MAX = 3;
/** Below this a round says too little of what is asked (the words, weighed by how rare they are in this discussion). */
const ENOUGH = 4;
/** How much the rounds right before and after one count for it. */
const BESIDE = 0.4;

const EMPTY = new Set("这个 那个 一个 当时 再看 多少 为什么 之前 现在 帮我 什么 一次 一下 还是 可以 我们 一点 我想 当初 我在 能不 不能 后的 那些 怎么 还有 时候 的是 最新 正后 原来 这次 the and what was were did you how much many for with that this about again please earlier before tell me".split(" "));
const RIGHTED = /更正|修正|改为|改成|改回|上调|下调|替换|撤回|废弃|不再用|不对|\b(?:changed? to|instead of|corrected|no longer)\b/i;
/** LaTeX signs off, so that $R_{\min}$ is found by R_min. */
const plain = (s: string) => s.replace(/\\([a-zA-Z]+)/g, "$1").replace(/[{}$]/g, "").toLowerCase();

/** The words of a question worth looking for, with how much each says: symbols and codes most, then words, then pairs of Chinese characters. */
function wordsOf(question: string): Map<string, number> {
  const out = new Map<string, number>();
  for (const [part] of plain(question).matchAll(/[a-z][a-z0-9]*(?:_[a-z]+(?:,[a-z]+)?)?|[\u4e00-\u9fff]+/g)) {
    if (/^[a-z]/.test(part)) { if (part.length > 1 && !EMPTY.has(part)) out.set(part, /[_\d]/.test(part) ? 6 : 1.5); continue; }
    for (let i = 1; i < part.length; i++) { const two = part.slice(i - 1, i + 1); if (!EMPTY.has(two)) out.set(two, 1); }
  }
  return out;
}

type Said = Pick<KeptRound, "request" | "answer">;

/** A long answer sent back: its start and its end (the middle is left out, and says so). */
export function clip(text: string, max: number): string {
  if (text.length <= max) return text;
  const head = Math.ceil(max * 0.6), tail = max - head;
  return text.slice(0, head) + "\n[…]\n" + text.slice(text.length - tail);
}

/**
 * The rounds that go with every question, by place, oldest first (the rounds between two of them are said to be left
 * out): the first one and the newest ones, from the newest back without a hole, so that what was corrected later is
 * never missing next to the old value. As many as RECALL_WHOLE holds, at least RECALL_LAST, all together RECALL_TOTAL.
 */
export function pickRounds(rounds: readonly Said[]): number[] {
  if (!rounds.length) return [];
  const long = rounds.map(r => r.request.length + clip(r.answer, RECALL_ANSWER).length);
  let from = rounds.length, all = long[0];
  while (from > 1 && all + long[from - 1] <= (rounds.length - from < RECALL_LAST ? RECALL_TOTAL : RECALL_WHOLE)) all += long[--from];
  if (from === rounds.length && from > 1) from--; // the newest one always goes, however long
  return [0, ...rounds.map((_r, i) => i).slice(Math.max(1, from))];
}

/** The rounds among `pool` (places in `rounds`) that are about the question: at most FOUND_ROUNDS, the best first. */
export function findRounds(rounds: readonly Said[], pool: readonly number[], question: string): number[] {
  const named = [...question.matchAll(/第\s*(\d+)\s*轮|\bround\s+(\d+)/gi)].map(m => Number(m[1] ?? m[2]) - 1).filter(i => pool.includes(i)).slice(0, FOUND_ROUNDS);
  // How rare a word is counts over the whole discussion: with a few rounds in the middle no word would be rare among them
  const all = rounds.map((r, i) => ({ i, text: plain(r.request + "\n" + r.answer.slice(0, 480)), has: [] as { word: string; w: number }[] })), docs = all.filter(d => pool.includes(d.i));
  for (const [word, w] of wordsOf(question)) {
    const hits = all.filter(d => d.text.includes(word)), worth = w * Math.log2((all.length + 2) / (hits.length + 1));
    for (const d of hits) d.has.push({ word, w: worth });
  }
  const out = [...named], seen = new Set<string>();
  while (out.length < FOUND_ROUNDS) {
    let best: (typeof docs)[number] | undefined, top = ENOUGH;
    const own = all.map(d => d.has.reduce((n, x) => n + x.w * (seen.has(x.word) ? 0.12 : 1), 0) * (RIGHTED.test(d.text) ? 1.6 : 1));
    for (const d of docs) {
      if (out.includes(d.i) || !own[d.i]) continue;
      // Where the rounds beside it are about the same, they were talking about it there
      const score = own[d.i] + BESIDE * ((own[d.i - 1] ?? 0) + (own[d.i + 1] ?? 0));
      if (score >= top) { best = d; top = score; } // (of two that say as much, the later one)
    }
    if (!best) break;
    out.push(best.i);
    for (const x of best.has) seen.add(x.word);
  }
  return out;
}

/** The rounds that later changed a value one of `from` names (places in `rounds`). */
export function puttingRight(rounds: readonly Said[], from: readonly number[]): number[] {
  const out = new Set<number>();
  const { gone, maybe } = changedIn(rounds.map(r => r.request));
  if (!gone.length && !maybe.length) return [];
  for (const i of from) {
    const nums = numbersIn(rounds[i].request + "\n" + rounds[i].answer, { words: true });
    for (const g of [...gone, ...maybe]) if (g.by > i && nums.some(n => sameNumber(n, g.old))) out.add(g.by);
  }
  return [...out];
}

export interface Chosen { /** Places of the rounds that go, oldest first. */ go: number[]; /** The ones of them that are not simply the first or the newest. */ more: number[]; /** They stand right before or after one that was looked up. */ near: number[] }

/**
 * What goes with `question`. all = a table or a drawing: every request of yours that still holds, however many, and the
 * ones done or replaced since (standing-asks.ts) only like any other round. To go back to an earlier version, all of them.
 */
export function chooseRounds(rounds: readonly (Said & Pick<KeptRound, "pin" | "taken" | "asked">)[], question = "", all = false): Chosen {
  const every = rounds.map((_, i) => i);
  if (all && asksBack(question)) return { go: every, more: [], near: [] };
  const still = all ? standingAsks(rounds) : [], usual = all ? every.filter(i => still[i] === "holds" || i === 0 || i >= rounds.length - RECALL_LAST) : pickRounds(rounds), rest = every.filter(i => !usual.includes(i));
  if (!rest.length) return { go: every, more: [], near: [] };
  const pinned = rest.filter(i => rounds[i].pin), found = question && !onlyForm(question) ? findRounds(rounds, rest.filter(i => !pinned.includes(i)), question) : [];
  // What belongs together was said one after the other (A 组 …, then B 组 …): the rounds beside a found one go too, cut short
  const beside = found.flatMap(i => [i - 1, i + 1]).filter(i => rest.includes(i)), right = puttingRight(rounds, [...usual, ...pinned, ...found, ...beside]).filter(i => !usual.includes(i));
  const more = [...new Set([...pinned, ...found, ...right])].sort((a, b) => a - b), near = [...new Set(beside)].filter(i => !more.includes(i));
  return { go: [...usual, ...more, ...near].sort((a, b) => a - b), more, near };
}
