// Where something is in a note (spec v0.9 T3 「内容锚点」): one way to say "this place" or "this piece of text" that
// still holds after the note changed, for discussions (the lantern), and later for what AI wrote in (T5). Finding it
// again has exactly three results, and only the first is ever used to colour text or to write into the note:
//   exact  = found for sure: one place fits everything known about it
//   many   = several places could be it (ten identical formulas, one written by AI): you point at the right one
//   lost   = it is not there any more
// The fastest way first: the note did not change since the anchor was kept (its fingerprint is the same), so the kept
// offsets are right as they are. Otherwise: the kept text, the text right before and after it, the headings it stood
// under, and which one of identical texts it was. No Obsidian and no editor here.

/** A note's fingerprint: changes when any character changes (FNV-1a over the text, and its length). */
export function noteSum(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return `${h.toString(16).padStart(8, "0")}:${text.length}`;
}

/** What is kept of a place (from === to) or a piece of text (from < to). */
export interface Anchor {
  from: number;
  to: number;
  /** The text between from and to ("" for a place). */
  text: string;
  /** Up to CONTEXT characters right before and after (shorter only at the start or end of the note). */
  left: string;
  right: string;
  /** The headings it stood under. */
  heads?: string[];
  /** Which of the identical texts in the note it was (0 = the first); only for a piece of text. */
  nth?: number;
  /** The note's fingerprint when it was kept. */
  sum?: string;
}

export type Found = { found: "exact"; from: number; to: number } | { found: "many"; at: number[] } | { found: "lost" };

/** How many characters on each side are kept. */
export const CONTEXT = 64;
/** How many of them have to agree for the context to count. */
const NEAR = 16;
/** A text this long (spaces not counted), found once, is that text: no other place can be mistaken for it. */
const SURE = 12;

const allOf = (doc: string, key: string): number[] => {
  const out: number[] = [];
  if (!key) return out;
  for (let i = doc.indexOf(key); i >= 0; i = doc.indexOf(key, i + 1)) out.push(i);
  return out;
};

/** Keep an anchor for [from, to) of `doc`. */
export function anchorOf(doc: string, from: number, to: number, heads?: string[]): Anchor {
  const text = doc.slice(from, to);
  const nth = text ? allOf(doc, text).indexOf(from) : -1;
  return {
    from, to, text,
    left: doc.slice(Math.max(0, from - CONTEXT), from), right: doc.slice(to, Math.min(doc.length, to + CONTEXT)),
    ...(heads?.length ? { heads } : {}), ...(nth >= 0 && text ? { nth } : {}), sum: noteSum(doc),
  };
}

export interface FindOpts {
  /** The headings a position stands under (to tell apart places that look the same). */
  headsAt?: (pos: number) => string[];
  /** Ranges something else holds now: never this anchor's. */
  held?: readonly { from: number; to: number }[];
}

/** Find `a` in `doc` again: exact (one place, for sure), many (several could be it), or lost. */
export function findAnchor(doc: string, a: Anchor, o: FindOpts = {}): Found {
  const held = o.held ?? [];
  /** Something else holds this: two places at one point, a place inside a piece, or two pieces that overlap. */
  const taken = (h: { from: number; to: number }, from: number, to: number) =>
    h.from === h.to && from === to ? h.from === from : h.from === h.to ? from < h.from && h.from < to : from === to ? h.from < from && from < h.to : h.from < to && from < h.to;
  const free = (from: number, to: number) => !held.some(h => taken(h, from, to));
  const len = a.to - a.from;
  // 1. The note is as it was: the kept offsets are right
  if (a.sum && a.sum === noteSum(doc) && doc.slice(a.from, a.to) === a.text && free(a.from, a.to)) return { found: "exact", from: a.from, to: a.to };
  const leftOk = (at: number) => { const l = a.left.slice(-NEAR); return l.length < NEAR ? doc.slice(0, at).endsWith(a.left) && at === a.left.length : doc.slice(Math.max(0, at - l.length), at) === l; };
  const rightOk = (end: number) => { const r = a.right.slice(0, NEAR); return r.length < NEAR ? doc.slice(end) === a.right : doc.slice(end, end + r.length) === r; };
  const headsOk = (at: number) => !o.headsAt || !a.heads || o.headsAt(at).join("\n") === a.heads.join("\n");
  const exact = (at: number): Found => ({ found: "exact", from: at, to: at + len });

  if (a.text) {
    const occ = allOf(doc, a.text), cands = occ.filter(at => free(at, at + len));
    if (!cands.length) return { found: "lost" };
    // 2. One place fits all: the same text, the same text on both sides, the same headings, the same one of identical texts
    const all = cands.filter(at => leftOk(at) && rightOk(at + len) && headsOk(at) && (a.nth === undefined || occ.indexOf(at) === a.nth));
    if (all.length === 1) return exact(all[0]);
    // 3. The text is found once and is long enough to be only itself (the text around it may have been edited)
    if (occ.length === 1 && cands.length === 1 && a.text.replace(/\s+/g, "").length >= SURE) return exact(cands[0]);
    // 4. Several could be it (or the one found is short and nothing around it agrees): you say which
    const some = cands.filter(at => leftOk(at) || rightOk(at + len));
    return { found: "many", at: some.length ? some : cands };
  }
  // A place: the text on both sides
  const both = allOf(doc, a.left.slice(-NEAR) + a.right.slice(0, NEAR)).map(i => i + a.left.slice(-NEAR).length).filter(at => leftOk(at) && rightOk(at) && free(at, at));
  const fits = both.filter(headsOk);
  if (fits.length === 1) return exact(fits[0]);
  if (both.length === 1) return exact(both[0]);
  if (both.length > 1) return { found: "many", at: both };
  // one side only: as sure only when it is long enough and found once
  const l = a.left.slice(-24), r = a.right.slice(0, 24);
  const byL = l.replace(/\s+/g, "").length >= SURE ? allOf(doc, l).map(i => i + l.length).filter(at => free(at, at)) : [];
  const byR = r.replace(/\s+/g, "").length >= SURE ? allOf(doc, r).filter(at => free(at, at)) : [];
  if (byL.length === 1 && (!byR.length || (byR.length === 1 && byR[0] >= byL[0]))) return exact(byL[0]);
  if (byR.length === 1 && !byL.length) return exact(byR[0]);
  const any = [...new Set([...byL, ...byR])];
  return any.length ? { found: "many", at: any } : { found: "lost" };
}
