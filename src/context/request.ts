// The context layer: what goes along with a request, built from the note as it is at the moment it is sent (a
// snapshot: what you write afterwards changes nothing). Which part of the note goes along depends on the kind of
// request; the prompts themselves are in prompts.ts. No Obsidian, no editor here: the note comes in as a slicer.
import { DEEP_AFTER, DEEP_BEFORE, QUICK_AFTER, QUICK_BEFORE, askPrompt, continuePrompt, deepPrompt, followPrompt, needsContext, rewritePrompt } from "./prompts";
import { bodyStart } from "./identity";
import { Where } from "./where";
import type { Attached } from "./attached";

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
  /** Where the selected text sits (a list, a table…). */
  where: Where;
  rules: string[];
  style: string;
}

/** What a request sends: the prompt, and whether a deep one could read only the part of the note around it. */
export interface Built { prompt: string; partly: boolean }

/**
 * The note's text around a request. The properties block at the top of the note is never part of it: what a request
 * says about the note's properties is decided in identity.ts (settings › AI context), nowhere else.
 */
export const textBefore = (doc: NoteText, at: number, n: number) => { const body = bodyStart(doc); return at <= body ? "" : doc.sliceString(Math.max(body, at - n), at); };
export const textAfter = (doc: NoteText, to: number, n: number) => { const from = Math.max(to, bodyStart(doc)); return doc.sliceString(from, Math.min(doc.length, Math.max(from, to + n))); };
const before = textBefore, after = textAfter;

/** The prompt of a new request: the right part of the note for its kind. */
export function buildNew(doc: NoteText, a: NewAsk): Built {
  const { request, deep, math, at, to, rules, style } = a;
  const prompt = a.selected !== undefined
    ? rewritePrompt({ request, text: a.selected, deep, math, before: deep ? before(doc, at, DEEP_BEFORE) : undefined, after: deep ? after(doc, to, DEEP_AFTER) : undefined }, a.where, rules, style)
    : !request ? continuePrompt(before(doc, at, QUICK_BEFORE), after(doc, to, QUICK_AFTER), rules, style)
      : deep ? deepPrompt(request, before(doc, at, DEEP_BEFORE), after(doc, to, DEEP_AFTER), math, rules, style)
        : askPrompt(request, before(doc, at, QUICK_BEFORE), math, rules, style);
  return { prompt, partly: readPartly(doc, deep, at, to) };
}

/** A deep request on a long note reads only the part around it. */
export const readPartly = (doc: NoteText, deep: boolean, at: number, to: number) => deep && (at - bodyStart(doc) > DEEP_BEFORE || doc.length - to > DEEP_AFTER);

/**
 * Going on with a discussion at [at, to) (its request line, or the end of the answer you took): a deep one takes the
 * note around it along, a quick one only when what is said leans on the note.
 */
export interface FollowOn { request: string; deep: boolean; math: boolean; selected?: string; quote?: string; files?: readonly Attached[]; at: number; to: number; rules: string[]; style: string }

export function buildFollow(doc: NoteText, c: FollowOn): string {
  const along = c.deep || needsContext(c.request), n = c.deep ? [DEEP_BEFORE, DEEP_AFTER] : [QUICK_BEFORE, QUICK_AFTER];
  return followPrompt({ request: c.request, deep: c.deep, math: c.math, selected: c.selected, quote: c.quote, files: c.files,
    before: along ? before(doc, c.at, n[0]) : undefined, after: along ? after(doc, c.to, n[1]) : undefined }, c.rules, c.style);
}
