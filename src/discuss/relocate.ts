// Finding the place of a kept discussion again in a note that changed (edited while it was closed, synced from another
// device, text added or removed around it). Design baseline 1.0, stage 3: "原文修改后精确重新定位" — and when it cannot
// be found for sure, the discussion is kept as lost ("原文位置已失效"), never put somewhere by guessing. No Obsidian,
// no editor here.
import { noteSum } from "../core/anchor";
import { PLACE_TEXT, type KeptPlace } from "./history-format";

/** A range already held by another discussion or request: not found again for this one. */
export interface Held { from: number; to: number }

export interface RelocateOpts {
  /** Ranges other discussions hold now. */
  held?: readonly Held[];
  /** The headings a position stands under (to tell apart places that look the same). */
  headsAt?: (pos: number) => string[];
  /** The answer that was taken there (it begins at the place): found again by its own words too. */
  answer?: string;
  /** The place is a request's own point: it may stand right before text another one holds (an answer taken at the same place). */
  point?: boolean;
}

/** The shortest piece of text that may find a place alone (shorter ones are too common to be sure of). */
const ALONE = 12;
/** How much of the text on one side is tried alone. */
const SIDE = 24;

/** Two requests stood at the very same place when they were kept (asked one after the other there): they stand there together again. */
export function together(a: KeptPlace, b: KeptPlace): boolean {
  const end = (p: KeptPlace) => p.at + (p.quote ?? "").length, before = (p: KeptPlace) => (p.left + (p.quote ?? "")).slice(-SIDE);
  return end(a) === end(b) && a.right === b.right && before(a) === before(b);
}

const all = (doc: string, key: string): number[] => {
  const out: number[] = [];
  if (!key) return out;
  for (let i = doc.indexOf(key); i >= 0; i = doc.indexOf(key, i + 1)) out.push(i);
  return out;
};
const meaningful = (s: string) => s.replace(/\s+/g, "").length >= ALONE - 4;

/**
 * Where place `p` is in `doc` now, or null when that cannot be said for sure. Tried from the surest way down:
 * 1. the text on both sides as kept (64, then 16 characters), with the selected text between: only when one place
 *    fits (the headings it stood under may tell several apart; never the nearest by guessing, spec v0.9 T3);
 * 2. the selected text alone, the taken answer alone, the text just before alone, the text just after alone: only
 *    when exactly one place fits (the headings it stood under may tell several apart).
 */
export function relocate(doc: string, p: KeptPlace, o: RelocateOpts = {}): number | null {
  const quote = p.quote ?? "", held = o.held ?? [];
  const free = (at: number) => !held.some(h => (h.from === h.to ? h.from === at : (o.point ? h.from < at : h.from <= at) && at < h.to));
  // The note did not change since the place was kept: it is where it was (after the selected text it was about)
  if (p.sum && p.sum === noteSum(doc) && doc.startsWith(quote, p.at) && free(p.at + quote.length)) return p.at + quote.length;
  const sameHeads = (cands: number[]) => (o.headsAt && p.heads ? cands.filter(at => o.headsAt!(at).join("\n") === p.heads!.join("\n")) : []);
  /** Exactly one place fits (several: those under the same headings, if that leaves one). */
  const only = (cands: number[]): number | null => {
    const c = [...new Set(cands.filter(free))];
    if (c.length === 1) return c[0];
    const h = sameHeads(c);
    return h.length === 1 ? h[0] : null;
  };

  // 1. Both sides as kept: the left side kept shorter than it could be means the place was at the very start, and so on
  for (const n of [PLACE_TEXT, 16]) {
    const left = p.left.slice(-n), right = p.right.slice(0, n);
    if (!left && !right && !quote) continue;
    const cands = all(doc, left + quote + right)
      .map(i => i + left.length + quote.length)
      .filter(at => (left.length === n || at - quote.length === left.length) && (right.length === n || at + right.length === doc.length))
      .filter(free);
    // several fit (the same text around two places): the headings may tell them apart, else it is not known for sure
    // (spec v0.9 T3: never the nearest by guessing)
    if (cands.length === 1) return cands[0];
    if (cands.length > 1) { const h = sameHeads(cands); if (h.length === 1) return h[0]; if (n === 16) return null; }
  }
  // 2. One piece alone, each only when it finds exactly one place
  if ((quote.length >= ALONE / 2 && meaningful(quote)) || quote.length >= ALONE) {
    const at = only(all(doc, quote).map(i => i + quote.length));
    if (at !== null) return at;
  }
  if (o.answer && meaningful(o.answer)) {
    const head = o.answer.slice(0, 80);
    const at = only(all(doc, head));
    if (at !== null) return at;
  }
  const left = p.left.slice(-SIDE), right = p.right.slice(0, SIDE);
  const byLeft = meaningful(left) ? only(all(doc, left + quote).map(i => i + left.length + quote.length)) : null;
  const byRight = meaningful(right) ? only(all(doc, quote + right)) : null;
  if (byLeft !== null && byRight !== null) {
    // Both found: they must agree (text written between them belongs to neither: the place is before it)
    if (byLeft <= byRight && byRight - byLeft <= PLACE_TEXT * 4) return byLeft;
    return null;
  }
  return byLeft ?? byRight;
}

/**
 * The range of a taken answer that begins at `at`: as long as the answer when it stands there unchanged; changed, up
 * to where its last words stand (not further than twice its length) when its first or last words are still there.
 * Neither its first nor its last words there: null (that is somebody else's text now, not the answer).
 */
export function answerRange(doc: string, at: number, answer: string): Held | null {
  const a = answer.trim();
  if (doc.startsWith(a, at)) return { from: at, to: at + a.length };
  const head = a.slice(0, 20), tail = a.slice(-20);
  const end = tail ? doc.indexOf(tail, at) : -1, tailOk = end >= 0 && end + tail.length - at <= a.length * 2;
  if (tailOk) return { from: at, to: end + tail.length };
  if (head && doc.startsWith(head, at)) {
    const para = doc.indexOf("\n\n", at);
    return { from: at, to: Math.min(para < 0 ? doc.length : para, at + a.length * 2) };
  }
  return null;
}
