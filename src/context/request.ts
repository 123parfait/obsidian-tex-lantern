// The context layer: what goes along with a request, built from the note as it is at the moment it is sent (a
// snapshot: what you write afterwards changes nothing). Which part of the note goes along depends on the kind of
// request; the prompts themselves are in prompts.ts. No Obsidian, no editor here: the note comes in as a slicer.
import { DEEP_AFTER, DEEP_BEFORE, QUICK_AFTER, QUICK_BEFORE, askPrompt, continuePrompt, deepPrompt, revisePrompt, rewritePrompt, withAbout } from "./prompts";
import { Where } from "./where";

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
  /** What the note is (identity.ts aboutText; "" = nothing goes along). */
  about?: string;
}

/** What a request sends: the prompt, and whether a deep one could read only the part of the note around it. */
export interface Built { prompt: string; partly: boolean }

const before = (doc: NoteText, at: number, n: number) => doc.sliceString(Math.max(0, at - n), at);
const after = (doc: NoteText, to: number, n: number) => doc.sliceString(to, Math.min(doc.length, to + n));

/** The prompt of a new request: the right part of the note for its kind. */
export function buildNew(doc: NoteText, a: NewAsk): Built {
  const { request, deep, math, at, to, rules, style } = a;
  const prompt = a.selected !== undefined
    ? rewritePrompt({ request, text: a.selected, deep, math, before: deep ? before(doc, at, DEEP_BEFORE) : undefined, after: deep ? after(doc, to, DEEP_AFTER) : undefined }, a.where, rules, style)
    : !request ? continuePrompt(before(doc, at, QUICK_BEFORE), after(doc, to, QUICK_AFTER), rules, style)
      : deep ? deepPrompt(request, before(doc, at, DEEP_BEFORE), after(doc, to, DEEP_AFTER), math, rules, style)
        : askPrompt(request, before(doc, at, QUICK_BEFORE), math, rules, style);
  return { prompt: withAbout(prompt, a.about ?? ""), partly: deep && (at > DEEP_BEFORE || doc.length - to > DEEP_AFTER) };
}

/** A change asked for on an answer: the version on screen goes along (and the note around it for a deep one). */
export interface ChangeOn { request: string; deep: boolean; math: boolean; answer: string; at: number; to: number; rules: string[]; style: string; about?: string }

export function buildChange(doc: NoteText, c: ChangeOn): string {
  return withAbout(revisePrompt({ request: c.request, text: c.answer, deep: c.deep, math: c.math,
    before: c.deep ? before(doc, c.at, DEEP_BEFORE) : undefined, after: c.deep ? after(doc, c.to, DEEP_AFTER) : undefined }, c.rules, c.style), c.about ?? "");
}
