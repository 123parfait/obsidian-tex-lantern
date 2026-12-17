// The discussion layer: the rounds of one request. Each answer that comes back is one more version (one more round
// of the discussion); you can look at an earlier one and take it, or take an answer piece by piece. The queue
// (tasks/board.ts) only says when a request runs; what the answers are is kept here. No Obsidian, no editor here.
import type { Task } from "../tasks/types";

/** At most this many versions are kept per request; the oldest goes first. */
export const MAX_VERSIONS = 10;

/** A finished answer came back: it is the newest version and the one shown. short = only its whole pieces were kept. */
export function addAnswer(t: Task, answer: string, short: boolean) {
  t.asked = "";
  t.versions.push(answer);
  if (short) t.cut = answer;
  if (t.versions.length > MAX_VERSIONS) t.versions.shift();
  t.shown = t.versions.length - 1;
}

/** AI asked back instead of answering: the question waits for your reply (the answers it had stay). */
export function addQuestion(t: Task, question: string) { t.asked = question; }

/** Show another version (step = -1 older, +1 newer). False at either end, or while it has no finished answer. */
export function step(t: Task, by: number): boolean {
  if (t.state !== "ready" || t.asked) return false;
  const to = t.shown + by;
  if (to < 0 || to >= t.versions.length) return false;
  t.shown = to;
  return true;
}

/**
 * The first piece of the shown answer went into the note: what is left is the answer now. The other versions go
 * (you chose this one by taking from it).
 */
export function took(t: Task, rest: string): boolean {
  if (t.state !== "ready" || !rest) return false;
  if (t.cut) t.cut = t.cut === t.versions[t.shown] ? rest : "";
  t.versions = [rest]; t.shown = 0;
  return true;
}

/** A piece taken before came out of the note again (undone): it is the start of the answer again. */
export function gaveBack(t: Task, piece: string): boolean {
  if (!t.versions.length) return false;
  const whole = piece + t.versions[t.shown];
  if (t.cut === t.versions[t.shown]) t.cut = whole;
  t.versions[t.shown] = whole;
  return true;
}
