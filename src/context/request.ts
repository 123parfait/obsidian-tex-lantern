// The context layer: what goes along with a request, built from the note as it is at the moment it is sent (a
// snapshot: what you write afterwards changes nothing). Which part of the note goes along depends on the kind of
// request; the prompts themselves are in prompts.ts. No Obsidian, no editor here: the note comes in as a slicer.
import { drawingHint } from "./drawings";
import { DEEP_AFTER, DEEP_BEFORE, QUICK_AFTER, QUICK_BEFORE, askPrompt, continuePrompt, deepPrompt, followPrompt, rewritePrompt, withBlock } from "./prompts";
import { sourcePrompt } from "./source-ask";
import { bodyStart } from "./identity";
import { Where } from "./where";
import type { Attached } from "./attached";
import { type HerePieces, piecesOf } from "./sent";

/** The note's text, read piece by piece (CodeMirror's Text has the same two members). */
export interface NoteText { readonly length: number; sliceString(from: number, to?: number): string }

/** A new request as it was typed. */
export interface NewAsk {
  request: string;
  deep: boolean;
  /** It stands inside a formula. */
  math: boolean;
  /** Where the written request begins (or the selected text it is about) and where it ends. */
  at: number;
  to: number;
  /** The selected text this request changes (undefined = it writes something new at its own place). */
  selected?: string;
  /** A source is asked for the selected text: it is judged, never changed (context/source-ask.ts). */
  source?: boolean;
  /** What of the selected table or flowchart may change, in words (context/where.ts). */
  part?: string;
  /** Where the selected text sits (a list, a table…). */
  where: Where;
  rules: string[];
  style: string;
  /** The part of the note you chose to send along under the box (context/scope.ts); left out = as before. */
  ref?: { before: string; after: string; cut: boolean; at?: [number, number] };
}

/** What a request sends: the prompt, whether a deep one could read only the part of the note around it, and which pieces of this note went. */
export interface Built { prompt: string; partly: boolean; here?: HerePieces }

/**
 * The note's text around a request. The properties block at the top of the note is never part of it: what a request
 * says about the note's properties is decided in identity.ts (settings › AI context), nowhere else.
 */
export const textBefore = (doc: NoteText, at: number, n: number) => { const body = bodyStart(doc); return at <= body ? "" : doc.sliceString(Math.max(body, at - n), at); };
export const textAfter = (doc: NoteText, to: number, n: number) => { const from = Math.max(to, bodyStart(doc)); return doc.sliceString(from, Math.min(doc.length, Math.max(from, to + n))); };
const before = textBefore, after = textAfter;

/** How a drawing that is asked for should come (context/drawings.ts). */
const drawing = (prompt: string, a: { request: string; math: boolean }) => (a.math ? prompt : withBlock(prompt, drawingHint(a.request)));

/** The prompt of a new request: the right part of the note for its kind. */
export function buildNew(doc: NoteText, a: NewAsk): Built {
  const { request, deep, math, at, to, rules, style, ref, selected } = a;
  // How much goes: what you chose, else a deep one the note around it, a quick one the last lines before it
  const [b, f] = ref ? [ref.before, ref.after] : selected !== undefined && !deep ? ["", ""]
    : deep ? [before(doc, at, DEEP_BEFORE), after(doc, to, DEEP_AFTER)] : !request ? [before(doc, at, QUICK_BEFORE), after(doc, to, QUICK_AFTER)] : [before(doc, at, QUICK_BEFORE), ""];
  const [bAt, fAt] = ref?.at ?? [at - b.length, Math.max(to, bodyStart(doc))];
  const here = piecesOf([{ text: b, at: bAt }, { text: selected ?? "", at }, { text: f, at: fAt }]);
  const prompt = selected !== undefined && a.source && !math ? sourcePrompt({ request, text: selected, ...(deep ? { before: b, after: f } : {}) }) : selected !== undefined ? rewritePrompt({ request, text: selected, part: a.part, deep, math, before: b || undefined, after: f || undefined }, a.where, rules, style)
    : !request && !ref ? continuePrompt(b, f, rules, style) : deep ? deepPrompt(request, b, f, math, rules, style) : askPrompt(request, ref ? "" : b, math, rules, style, ref);
  return { prompt: drawing(prompt, a), partly: ref ? deep && ref.cut : readPartly(doc, deep, at, to), ...(here ? { here } : {}) };
}

/** A deep request on a long note reads only the part around it. */
export const readPartly = (doc: NoteText, deep: boolean, at: number, to: number) => deep && (at - bodyStart(doc) > DEEP_BEFORE || doc.length - to > DEEP_AFTER);

/**
 * Going on with a discussion at [at, to) (its request line, or the end of the answer you took): a deep one takes the
 * note around it along, a quick one the lines right around it.
 */
/** ref = the part of the note you chose for it (sent whole); free = a discussion with no note at all. */
export interface FollowOn { source?: boolean; request: string; deep: boolean; math: boolean; selected?: string; quote?: string; files?: readonly Attached[]; at: number; to: number; rules: string[]; style: string; ref?: { before: string; after: string; cut?: boolean; at?: [number, number] }; free?: boolean }

export const buildFollow = (doc: NoteText, c: FollowOn): string => buildNext(doc, c).prompt;
export function buildNext(doc: NoteText, c: FollowOn): Built {
  const n = c.deep ? [DEEP_BEFORE, DEEP_AFTER] : [QUICK_BEFORE, QUICK_AFTER];
  const [b, f] = c.ref ? [c.ref.before, c.ref.after] : [before(doc, c.at, n[0]), after(doc, c.to, n[1])];
  const [bAt, fAt] = c.ref?.at ?? [c.at - b.length, Math.max(c.to, bodyStart(doc))];
  const here = piecesOf([{ text: b, at: bAt }, { text: f, at: fAt }]), whole = c.ref ? { whole: true } : {};
  const prompt = c.source && c.selected !== undefined && !c.math ? sourcePrompt({ request: c.request, text: c.selected, before: b, after: f }) : followPrompt({ request: c.request, deep: c.deep, math: c.math, selected: c.selected, quote: c.quote, files: c.files, before: b || undefined, after: f || undefined, ...whole, ...(c.free ? { free: true } : {}) }, c.rules, c.style);
  return { prompt: drawing(prompt, c), partly: c.ref ? !!c.ref.cut : readPartly(doc, c.deep, c.at, c.to), ...(here ? { here } : {}) };
}
