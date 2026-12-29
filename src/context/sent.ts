// The texts that went along with a request, one by one: the note being written, passages of other notes, files you put
// on the question, sentences quoted earlier in the discussion. The plugin numbers them; AI says which one a sentence
// comes from (context/cite.ts) and the plugin looks there, in exactly what was sent (services/answer-check.ts).
// No Obsidian here.
import type { Source } from "../core/source";
import type { Attached } from "./attached";
import type { FoundPart } from "./find-parts";
import type { NoteText } from "./request";

export interface Sent {
  /** What it is, as in a Source: "note", or "file" (a text file from outside the vault). */
  kind: string;
  path: string;
  name: string;
  heading?: string;
  /** Exactly the text that went. */
  text: string;
  /** It is the note being written: named so, never by its name (whether the title goes along is a setting of yours). */
  here?: boolean;
  /** That note as it was then, and where the pieces of `text` stand in it: [in text, in the note]. */
  doc?: NoteText;
  parts?: readonly (readonly [number, number])[];
  /** Sentences quoted earlier in the discussion, one on a line: what each one was. */
  known?: readonly Source[];
}

/** The pieces of this note that went, joined (pieces that follow each other in the note are one). */
export interface HerePieces { text: string; parts: (readonly [number, number])[] }

/** Joins pieces of a note with where each one begins there (empty ones are left out). */
export function piecesOf(pieces: readonly { text: string; at: number }[]): HerePieces | undefined {
  let text = "", end = -1;
  const parts: [number, number][] = [];
  for (const p of pieces) {
    if (!p.text) continue;
    if (p.at !== end) { if (text && !text.endsWith("\n")) text += "\n"; parts.push([text.length, p.at]); }
    text += p.text; end = p.at + p.text.length;
  }
  return text.trim() ? { text, parts } : undefined;
}

/** [from, to) of a sent text, as places in the note it came from (null = it runs over two pieces, or is not from there). */
export function inNote(s: Sent, from: number, to: number): { from: number; to: number } | null {
  for (let k = (s.parts?.length ?? 0) - 1; k >= 0; k--) {
    const [at, start] = s.parts?.[k] ?? [0, 0], end = s.parts?.[k + 1]?.[0] ?? s.text.length;
    if (from >= at) return to <= end ? { from: start + from - at, to: start + to - at } : null;
  }
  return null;
}

/** A document as it is spoken of: the name of its text (「Smith 2022 原文」) without what says that it is the text. */
export const docName = (name: string) => name.replace(/(?: 原文|, the document)$/, "");
export const noteName = (path: string) => path.replace(/^.*\//, "").replace(/\.(md|markdown|txt)$/i, "");

/** This note, as it goes along with a request. */
export const sentHere = (path: string, doc: NoteText, here: HerePieces | undefined): Sent[] => (here ? [{ kind: "note", here: true, path, name: noteName(path), text: here.text, doc, parts: here.parts }] : []);
/** Passages found in other notes, and files put on a question. */
export const sentFound = (found: readonly FoundPart[] | undefined): Sent[] => (found ?? []).map(p => ({ kind: "note", path: p.path, name: p.name, ...(p.heading ? { heading: p.heading } : {}), text: p.text }));
export const sentFiles = (files: readonly Attached[] | undefined): Sent[] => (files ?? []).map(f => ({ kind: f.path ? "note" : "file", path: f.path ?? "", name: f.name, text: f.text }));

/** Sentences quoted earlier in a discussion, by note: they may be quoted again without the whole note going again. */
export function sentEarlier(sources: readonly Source[], now: readonly Sent[], note: string): Sent[] {
  const by = new Map<string, Source[]>();
  for (const s of sources) {
    if ((s.check !== "same" && s.check !== "found") || !s.quote || now.some(x => x.path === s.path && x.text.includes(s.quote))) continue;
    const key = s.path + "\n" + (s.heading ?? ""), list = by.get(key) ?? [];
    if (!list.some(x => x.quote === s.quote)) list.push(s);
    by.set(key, list);
  }
  return [...by.values()].map(list => ({ kind: list[0].kind, ...(list[0].path === note ? { here: true } : {}), path: list[0].path, name: list[0].name, ...(list[0].heading ? { heading: list[0].heading } : {}), text: list.map(s => s.quote).join("\n"), known: list }));
}
