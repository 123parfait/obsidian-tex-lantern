// The discussion layer: the rounds of one request. Each answer that comes back is one more version (one more round
// of the discussion); you can look at an earlier one and take it. The queue
// (tasks/board.ts) only says when a request runs; what the answers are is kept here. No Obsidian, no editor here.
import type { Task } from "../tasks/types";

/** At most this many versions are kept per request; the oldest goes first. */
export const MAX_VERSIONS = 10;

/** A finished answer came back: it is the newest version and the one shown. short = only its whole pieces were kept. */
export function addAnswer(t: Task, answer: string, short: boolean) {
  t.asked = "";
  t.looked = false;
  t.versions.push(answer);
  if (short) t.cut = answer;
  if (t.versions.length > MAX_VERSIONS) t.versions.shift();
  t.shown = t.versions.length - 1;
}

/** AI asked back instead of answering: the question waits for your reply (the answers it had stay). */
export function addQuestion(t: Task, question: string) { t.asked = question; t.looked = false; }

/** Show another version (step = -1 older, +1 newer). False at either end, or while it has no finished answer. */
export function step(t: Task, by: number): boolean {
  if (t.state !== "ready" || t.asked) return false;
  const to = t.shown + by;
  if (to < 0 || to >= t.versions.length) return false;
  t.shown = to;
  return true;
}
