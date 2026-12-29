// A second look (core/review.ts) as it is kept with its round, and how it is read back. Anything that is not what it
// should be is left out; a review with nothing left is none.
import { type Judged, type Review, type ReviewItem, type ReviewRead, VERDICTS } from "../core/review";
import type { Source } from "../core/source";

type Raw = Record<string, unknown>;
const str = (v: unknown): v is string => typeof v === "string";
const int = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0;
const obj = (v: unknown): v is Raw => !!v && typeof v === "object" && !Array.isArray(v);

/** What is said of one statement (undefined = not that). */
export function readJudged(v: Raw, readSource: (v: unknown) => Source | undefined): Judged | undefined {
  const is = VERDICTS.find(x => x === v.is), src = readSource(v.src), other = is === "two" ? readSource(v.other) : undefined;
  // A ✓ with no passage behind it is none; so is a page that is not named, and two places of which one is missing
  if (!is || ((is === "yes" || is === "there" || is === "two") && !src?.quote) || (is === "two" && !other?.quote)) return undefined;
  return { is, ...(other ? { other } : {}), ...(src ? { src } : v.unplaced === true ? { unplaced: true as const } : {}), ...(Array.isArray(v.absent) && v.absent.length && v.absent.every(str) ? { absent: v.absent } : {}), ...(str(v.why) && v.why ? { why: v.why } : {}), ...(str(v.fix) && v.fix ? { fix: v.fix } : {}), ...(v.did === "keep" || (v.did === "fix" && str(v.fix) && v.fix) ? { did: v.did } : {}) };
}

function readItem(v: unknown, readSource: (v: unknown) => Source | undefined): ReviewItem | undefined {
  if (!obj(v) || !int(v.from) || !int(v.to) || v.to <= v.from) return undefined;
  const j = readJudged(v, readSource);
  return j && { from: v.from, to: v.to, ...j };
}

const readRead = (v: unknown): ReviewRead | undefined => (obj(v) && str(v.path) && str(v.name) ? { path: v.path, name: v.name, ...(str(v.pages) && v.pages ? { pages: v.pages } : {}), ...(int(v.count) && v.count ? { count: v.count } : {}), ...(str(v.stamp) && v.stamp ? { stamp: v.stamp } : {}) } : undefined);

export function readHead(v: Raw): Omit<Review, "items"> | undefined {
  if (!str(v.of) || !v.of || typeof v.at !== "number") return undefined;
  const list = <T>(x: unknown, read: (y: unknown) => T | undefined): T[] => (Array.isArray(x) ? (x as unknown[]).map(read).filter((y): y is T => y !== undefined) : []);
  const skipped = list(v.skipped, x => (str(x) && x ? x : undefined));
  return { of: v.of, at: v.at, model: str(v.model) ? v.model : "", read: list(v.read, readRead), ...(skipped.length ? { skipped } : {}), ...(int(v.more) && v.more ? { more: v.more } : {}) };
}

/** A kept review read back (undefined = none). */
export function readReview(v: unknown, readSource: (v: unknown) => Source | undefined): Review | undefined {
  const head = obj(v) ? readHead(v) : undefined;
  if (!head || !obj(v) || !Array.isArray(v.items)) return undefined;
  const items = (v.items as unknown[]).map(x => readItem(x, readSource)).filter((x): x is ReviewItem => !!x).sort((a, b) => a.from - b.from);
  return items.length ? { ...head, items } : undefined;
}
