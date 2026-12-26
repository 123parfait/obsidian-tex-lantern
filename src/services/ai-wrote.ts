// What AI itself wrote into a note proves nothing until you mark it 已核对 (user 12-24: answers rest on the real
// material). Otherwise a guess you put into a note would come back the next day as 「和原文一致」. The records of what AI
// wrote in (traces.ts) say where it stands; with 「记录 AI 写入的内容」 off nothing is known, and nothing is said.
import { type Anchor, findAnchor } from "../core/anchor";

export type Part = readonly [from: number, to: number];
/** What is needed of a kept record (discuss/adopt-format.ts). */
export interface Wrote { parts: readonly Anchor[]; checked?: number }

/** Where AI's words stand in a note as it is now: only what is found for sure, and nothing you marked 已核对. */
export function aiParts(text: string, kept: readonly Wrote[]): Part[] {
  const out: Part[] = [];
  for (const p of kept.filter(k => k.checked === undefined).flatMap(k => k.parts)) { const f = findAnchor(text, p); if (f.found === "exact" && f.to > f.from) out.push([f.from, f.to]); }
  return out;
}

/** Did AI write what stands at [from, to)? Half of it, or a number in it, is enough. */
export function byAiAt(text: string, from: number, to: number, parts: readonly Part[]): boolean {
  const over = parts.map(([a, b]) => text.slice(Math.max(a, from), Math.min(b, to))).join("");
  return over.length * 2 >= to - from || /\d/.test(over);
}

/** Do these words stand in the note only where AI wrote them? */
export function onlyByAi(text: string, words: string, parts: readonly Part[]): boolean {
  if (!parts.length || !words) return false;
  let any = false;
  for (let i = text.indexOf(words); i >= 0; i = text.indexOf(words, i + 1)) {
    if (!byAiAt(text, i, i + words.length, parts)) return false; // here it is your own
    any = true;
  }
  return any;
}

/** A note without those parts: what is asked and stands only in them is still looked for in your other notes. */
export function withoutAi(text: string, parts: readonly Part[]): string {
  return [...parts].sort((a, b) => b[0] - a[0]).reduce((t, [a, b]) => t.slice(0, a) + "\n" + t.slice(b), text);
}
