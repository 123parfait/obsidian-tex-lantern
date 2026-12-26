// The changes of a review, one by one: what each replaces, what it puts in, and what you decided about it.
import { changesOf } from "../core/diff";

export type Decision = 0 | 1 | 2; // not yet, taken, kept as it was
export interface Hunk { from: number; to: number; old: string; insert: string; why: string[]; d: Decision; seen: boolean; stale?: boolean }

/** The hunks of `neu` over `old` that starts at `from` in the note. */
export function hunksOf(from: number, old: string, neu: string): { hunks: Hunk[]; whole: boolean } {
  const c = changesOf(old, neu);
  return { whole: c.whole, hunks: c.changes.map(x => ({ from: from + x.from, to: from + x.to, old: x.old, insert: x.insert, why: x.why, d: 0, seen: false })) };
}
