// Where something in an answer comes from, one form for the whole plugin (0.5.3): a sentence of a note now, a page of a
// PDF, a picture or a web page later. And the marks of an answer: which part of it rests on what. The plugin fills
// these in after comparing with the text it sent (core/quote-check.ts); AI only says which passage it means. Neither
// is ever written into a note. No Obsidian and no editor here.
import type { Anchor } from "./anchor";

/** What a kept record held that this version does not know (discuss/extra.ts carries it along). */
type Unknown = { extra?: Readonly<Record<string, unknown>> };

export interface Source extends Unknown {
  /** Its number in this answer, from 1. */
  id: number;
  /** "note" now; "pdf", "image", "web", "file" later. One this version does not know is kept and only named. */
  kind: string;
  /** The registered place outside the vault it is in (left out = the vault). The place itself is known per device only. */
  root?: string;
  /** The path in the vault, or under `root`, or the address of a web page. Never a path of the computer. */
  path: string;
  /** Its name on screen (no folder, no .md). */
  name: string;
  heading?: string;
  /** Which page of a PDF (1 = the first); pageEnd only when the sentence runs over to the next. */
  page?: number;
  pageEnd?: number;
  /** A fingerprint of the content, to know a file again after it was moved. */
  fp?: string;
  /** When a web page was read. */
  at?: string;
  /** The sentence itself, exactly as it stands there ("" = only where it was read is known: a record of before 0.5.3). */
  quote: string;
  /** Where the sentence stands in the note, to find it again after edits. */
  anchor?: Anchor;
  /** AI wrote it into that note itself, and you had not marked it 已核对 then: it stands there, and proves nothing. */
  byAi?: true;
  /** "same" = word for word the same; "none" = not found there; "unable" = cannot be compared (a scan, a picture). */
  check: string;
}

/** The longest sentence kept (characters); a longer one is asked for shorter, never cut. */
export const QUOTE_MAX = 300;

export interface Mark extends Unknown {
  /** The part of the answer it speaks of: [from, to). */
  from: number;
  to: number;
  /**
   * What that part rests on:
   *   "source"  the sources in `ids`, each compared word for word
   *   "sum"     numbers in it were worked out from sourced ones: `sums` says how (worked out again by the plugin)
   *   "guess"   推断, "known" 常识: AI says so itself
   *   "lost"    AI named a sentence that is not there
   *   "number"  this very number (from–to) is neither in a source nor in your question, and was not worked out from those
   *   "none"    the whole answer: AI did not say what any of it rests on
   *   "yours"   the same, but every number in it is one you typed in this discussion; "before" = or one compared in an
   *             earlier answer
   *   "plain"   the whole answer states no fact (a title, an outline, a translation): AI says so itself
   * A part with no mark has nothing it rests on, and the screen says so.
   */
  is: string;
  ids?: number[];
  sums?: string[];
}

/** How a sentence stands in its note now (services/source-find.ts). */
export interface SourceNow {
  /**
   *   "same"     it stands there word for word (`at`)
   *   "many"     it stands there more than once, and nothing says which one was meant (`at`: all of them)
   *   "changed"  it does not stand there any more
   *   "gone"     the note does not exist any more
   *   "off"      the note is where AI is off now
   *   "place"    no sentence was kept, only the note and its heading (a record of before 0.5.3)
   *   "other"    nothing in this vault to look in (a picture, a file you put on the question, something a newer version made)
   */
  is: "same" | "many" | "changed" | "gone" | "off" | "place" | "other";
  at?: [number, number][];
}

/** Where the sentences stand now, and going there (services/source-find.ts does it). */
export interface SourcesHost {
  now(s: Source): SourceNow | undefined;
  look(list: readonly Source[]): Promise<boolean>;
  open(s: Source): unknown;
  /** Called again whenever a note may have changed, until it answers false (not on screen any more). */
  watch?(f: () => boolean): void;
}
