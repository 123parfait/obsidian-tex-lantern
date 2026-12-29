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
  /** "same" = AI quoted it, word for word the same; "found" = it stands there, but AI did not point at it: the plugin found a number of the answer in it; "none" = not found there; "unable" = cannot be compared (a scan, a picture). */
  check: string;
}

/** The longest sentence kept (characters); a longer one is asked for shorter, never cut. */
export const QUOTE_MAX = 300;

/** The kinds of marks that speak of one number only. */
export const OF_NUMBER: ReadonlySet<string> = new Set(["number", "other", "new", "unit"]);

/** What shows that a number does not hold, or what is missing. */
export interface Why {
  /**
   *   "sum"    the sum comes to something else (`text` = the sum as it is right)
   *   "each"   the text gives another amount for the same 每天, or after the same "85.97 ±"
   *   "unit"   the text has it in another unit
   *   "whose"  it is the number of something else: `says` = what the answer names, `of` = what it belongs to (row = both are rows of a table)
   *   "span"   on "soft" words: nobody gave it so (`says` = those words, `right` = what the sum is of, "这 5 天")
   *   "sides"  only one side of a comparison has a value
   */
  is: string;
  /** The sentence or row that shows it, or the sum. */
  text: string;
  /** What stands there instead, as it stands there. */
  right?: string[];
  says?: string;
  of?: string;
  row?: boolean;
  /** Which of the texts that went along (only while the answer is compared). */
  at?: number;
}

export interface Mark extends Unknown {
  /** The part of the answer it speaks of: [from, to). */
  from: number;
  to: number;
  /**
   * What that part rests on:
   *   "source"  the sources in `ids`, each compared word for word
   *   "sum"     numbers in it were worked out from sourced ones: `sums` says how (worked out again by the plugin)
   *   "guess"   推断, "known" 常识: AI says so itself
   *   "absent"  AI says that nothing of it is in what was read or searched: there is no sentence to show for that
   *   "lost"    AI named a sentence that is not there
   *   "number"  this very number (from–to) is neither in a source nor in your question, and was not worked out from those.
   *   "new"     the same in a rewrite of your own text: pointed out there, and it goes in when you take it. With `said`:
   *             your number that lost its amount with a new unit, and what it is in that unit ("18 g", "18000 mg")
   *   "unit"    the same slip with a unit you named yourself: only told, it may be what you want
   *   "maybe"   you gave this value, and later another one (`was`) without saying which holds: to be looked at
   *   "other"   this very number is not in the sentences AI quoted for it: it stands in `ids` (left out = in your own words)
   *   "soft"    words nobody gave for a sum that is right ("每周用粉 165 g", 33 g × 5 天): only told, and it goes in as it is
   *   "half"    words that compare, with a value for one side only behind them (`why`)
   *   "none"    the whole answer: AI did not say what any of it rests on
   *   "yours"   the same, but every number in it is one you typed in this discussion; "before" = or one compared in an
   *             earlier answer. With `said`: the words of the part are your own
   *   "plain"   the whole answer states no fact (a title, an outline, a translation): AI says so itself
   * A part with no mark has nothing it rests on, and the screen says so.
   */
  is: string;
  ids?: number[];
  sums?: string[];
  /** You chose this in its place ("用 88 ℃"): it goes into the note so. The answer itself stays as AI wrote it. */
  use?: string;
  /** On a "number": you gave it earlier in this discussion and changed it since: what to (as you wrote it), and in which round (its id; none = in this very question). */
  was?: { now: string; round?: string; /** It was worked out from this old value. */ calc?: string; /** The note itself says so ("更正：…"). */ note?: true };
  /** On a "number", "other" or "half": what shows it. */
  why?: Why;
  /** "yours" for words, not numbers: what you typed, as you typed it. */
  said?: string[];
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
  /** Opens the page a link names (a source that is not in the note yet). */
  go?: (link: string) => unknown;
  /** Called again whenever a note may have changed, until it answers false (not on screen any more). */
  watch?(f: () => boolean): void;
  /** Puts these in place of what the marks speak of, or takes that back (none). `all` = the marks of that answer. */
  use?(all: readonly Mark[], these: readonly { mark: Mark; use?: string }[]): void;
}
