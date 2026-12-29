// 「复核」 (0.5.5, user 12-28): a second look by AI that you ask for with a click, never by itself. AI reads the whole
// material again and says of each statement whether it is shown there, said otherwise, or not settled. What it may
// not do: change anything, or vouch with words of its own. The passage shown is the material's own text, found again
// by the plugin (in a trial 7 of 121 passages AI copied were shortened or joined); one that cannot be found gives no ✓.
// What is kept of a review is kept with the answer it was made for, and holds while that answer is the same.
// Pure: no Obsidian, no editor.
import { noteSum } from "./anchor";
import { numbersIn, sameNumber } from "./numbers";
import { saysEnough } from "./quote-check";
import type { Source } from "./source";

/**
 * "yes" = the material shows it; "no" = the material seems to say otherwise: worth a look, no judgment (exam 12-28: of
 * these on right sentences most were not the answer's fault); "two" = the material says it in two ways, and the
 * statement goes with one; "there" = the statement says it was not in what was read, and the material has it; "open" =
 * the material does not settle it; "guess" = AI's own step beyond the material, and the facts it rests on are right (user
 * 12-28: no fault, but said; a wrong fact inside it is still "no").
 */
export type Verdict = "yes" | "no" | "two" | "there" | "open" | "guess";
export const VERDICTS: readonly Verdict[] = ["yes", "no", "two", "there", "open", "guess"];

/** What the second look says of one statement. */
export interface Judged {
  is: Verdict;
  /** The passage that decides, as it stands in the material (none = AI named none, or the one it named is not there). */
  src?: Source;
  /** On "two": the other place, which says it differently. */
  other?: Source;
  /** AI named a passage that was not found word for word: nothing of it is shown, and it gives no ✓. */
  unplaced?: true;
  /** An inference that names these numbers, which stand nowhere in the material: it is "open" then, whatever AI said. */
  absent?: string[];
  /** Why, in a few words (AI's own, shown as that). */
  why?: string;
  /** On "no": the statement as the material has it (AI's suggestion; never taken by itself). */
  fix?: string;
  /** What you did with it: "fix" = the suggestion goes into the note in its place, "keep" = the answer stays as it is. */
  did?: "fix" | "keep";
}

/** …of a part of an answer: [from, to). */
export interface ReviewItem extends Judged { from: number; to: number }

/** A document that was looked through. */
export interface ReviewRead { path: string; name: string; /** Its pages that went ("1–7"; none = a note). */ pages?: string; /** Of so many. */ count?: number; /** Something else once it changed (a PDF). */ stamp?: string }

export interface Review<I extends Judged = ReviewItem> {
  /** The fingerprint of the text it was made for: another text, and it says nothing any more. */
  of: string;
  at: number;
  /** The model that looked. */
  model: string;
  items: I[];
  read: ReviewRead[];
  /** What was not looked through, by name (AI is off there, too long, not readable). */
  skipped?: string[];
  /** Statements that were not looked at (more than go into one request). */
  more?: number;
}

export const reviewKey = (text: string) => noteSum(text);
/** A kept review of this very text (undefined = none, or of a text that was changed since). */
export const reviewOf = <I extends Judged>(text: string, r: Review<I> | undefined): Review<I> | undefined => (r && r.of === reviewKey(text) ? r : undefined);

export interface Span { from: number; to: number; page?: number; pageEnd?: number }

/** Where AI cut its words short or joined two places. */
const CUT = /\s*(?:\[\s*(?:…|\.{3})\s*\]|…+|\.{3,})\s*/;

/**
 * Where the words AI named stand. As given; or, when it shortened them or joined two places with "…", every part of
 * them has to stand there, and the place is the first part (through the last one, when they stand close together).
 * `page` = the page AI named: among several places the one on it.
 */
export function placeWords(find: (words: string) => readonly Span[], words: string, page?: number): Span | null {
  const best = (l: readonly Span[]) => l.find(x => page !== undefined && x.page === page) ?? l[0];
  const whole = best(find(words));
  if (whole) return whole;
  const parts = words.split(CUT).map(p => p.trim()).filter(Boolean);
  if (parts.length < 2 || !parts.every(p => saysEnough(p))) return null;
  const at = parts.map(p => best(find(p)));
  if (at.some(x => !x)) return null;
  const first = at[0], last = at[at.length - 1], near = last.from >= first.to && last.to - first.from <= NEAR;
  return near ? { from: first.from, to: last.to, ...(first.page ? { page: first.page } : {}), ...(last.page && last.page !== first.page ? { pageEnd: last.page } : {}) } : first;
}
const NEAR = 400;

/** The ends of a sentence: 。！？ and . ! ? before a space (not the point of "Fig. 2" or "3.5"). */
export const sentenceEnds = (t: string, i: number) => "。！？".includes(t[i]) || ("!?".includes(t[i]) && /\s/.test(t[i + 1] ?? " ")) || (t[i] === "." && /\s/.test(t[i + 1] ?? " ") && !/\b(?:Fig|Figs|Tab|Eq|Eqs|Ref|Refs|No|vs|al|ca|cf|e\.g|i\.e|approx)$/i.test(t.slice(Math.max(0, i - 6), i)) && !/^\s+[a-z(]/.test(t.slice(i + 1, i + 4)));

/** How wide a line is on its page (a Chinese character counts as two). */
const width = (s: string) => { let n = 0; for (const c of s) n += c > "\u2e7f" ? 2 : 1; return n; };

/** Does the line end at i (a "\n"), with nothing running on over it? */
export function lineEnds(text: string): (i: number) => boolean {
  const all = text.split("\n").map(width).sort((x, y) => x - y), full = (all[Math.floor(all.length * 0.9)] ?? 0) * 0.7;
  return i => text[i] === "\n" && (text[i + 1] === "\n" || text[i - 1] === "\n" || width(text.slice(text.lastIndexOf("\n", i - 1) + 1, i)) < full);
}

/** A short line in the middle of a sentence, beside a figure ("… corresponds to the" / "value of the first run"): it goes on in the next one. */
const runsOn = (t: string, i: number) => /[a-z,]\s*$/.test(t.slice(Math.max(0, i - 3), i)) && /^\s*[a-z]/.test(t.slice(i + 1, i + 4)) && t.slice(t.lastIndexOf("\n", i - 1) + 1, i).trim().split(/\s+/).length >= 3;

/**
 * The whole sentence, or sentences, around a place: what is shown never leaves out the "not" in front of it. An empty
 * line is an end too, and so is the end of a line that does not reach the margin (a row of a table, a heading, the
 * last line of a paragraph): a full line runs on into the next one. As given when that would be longer than `max`.
 */
export function widen(text: string, from: number, to: number, max: number): { from: number; to: number } {
  const ends = lineEnds(text), breaks = (i: number) => ends(i) && !runsOn(text, i);
  let a = from, b = to;
  const low = Math.max(0, from - max), high = Math.min(text.length, to + max);
  while (a > low && !sentenceEnds(text, a - 1) && !breaks(a - 1)) a--;
  if (a === low && low > 0) a = from;
  while (b < high && !sentenceEnds(text, b - 1) && !breaks(b)) b++;
  if (b === high && high < text.length) b = to;
  while (a < from && /\s/.test(text[a])) a++;
  while (b > to && /\s/.test(text[b - 1])) b--;
  return b - a <= max ? { from: a, to: b } : { from, to };
}

/**
 * A suggestion is offered only when it brings no number of its own: each one in it stands in the passage shown, or
 * stood in the statement already. (Whether the words are right is yours to judge: you see both.)
 */
export function fixHolds(fix: string, statement: string, passage: string): boolean {
  const given = [...numbersIn(passage, { words: true }), ...numbersIn(statement, { words: true })];
  return !!fix.trim() && fix.trim() !== statement.trim() && numbersIn(fix).every(n => given.some(g => sameNumber(n, g)));
}

/** How many of each. */
export function countsOf(items: readonly Judged[]): Record<Verdict, number> {
  const out = { yes: 0, no: 0, two: 0, there: 0, open: 0, guess: 0 };
  for (const i of items) out[i.is]++;
  return out;
}

/** A look at some statements, put together with what was known of the others before (the newer one counts). */
export function mergeReview(old: Review | undefined, now: Review): Review {
  if (!old || old.of !== now.of) return now;
  const kept = old.items.filter(o => !now.items.some(n => n.from < o.to && o.from < n.to));
  const read = [...now.read, ...old.read.filter(o => !now.read.some(n => n.path === o.path))], skipped = [...new Set([...(now.skipped ?? []), ...(old.skipped ?? [])])].filter(s => !read.some(r => r.name === s));
  return { ...now, items: [...kept, ...now.items].sort((a, b) => a.from - b.from), read, ...(skipped.length ? { skipped } : {}) };
}

/** Your choice for one statement (none = taken back). */
export function settle(r: Review, from: number, did: "fix" | "keep" | undefined): Review {
  return { ...r, items: r.items.map(i => { if (i.from !== from) return i; const { did: _, ...rest } = i; return did && (did !== "fix" || i.fix) ? { ...rest, did } : rest; }) };
}
