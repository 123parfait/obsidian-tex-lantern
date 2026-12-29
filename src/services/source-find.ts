// Where a sentence an answer rests on stands now, and going there (0.5.3). The note may have changed since: the
// sentence is looked up again (core/anchor.ts, then word for word), never guessed. What was written then stays in the
// answer; what is said here is only how it stands today. A note in a folder where AI is off is never read, and its
// sentence is not shown either. What was found is kept until the note changes, so drawing a box again reads nothing.
import { Text } from "@codemirror/state";
import { headingsAt } from "../context/identity";
import { quoteInNote, readyNote } from "../context/plain-note";
import { aiOffFor } from "../context/privacy";
import { findAnchor } from "../core/anchor";
import { joinedAgain } from "../core/one-line";
import { type Wrote, aiParts, byAiAt } from "./ai-wrote";
import type { Mark, Source, SourceNow } from "../core/source";
import type { StaleAsk } from "./fresh-gate";
import type { NumbersAsk } from "./number-gate";
export type { SourceNow } from "../core/source";

export interface PlaceHost {
  settings(): { aiOffPaths: readonly string[] };
  /** The text of a note as it is now (null = it is gone). Never one where AI is off. */
  readNote?(path: string): Promise<string | null>;
  /** Something that is another one after the note changed (null = there is no such note). */
  noteStamp?(path: string): unknown;
  /** The text of a note that is open, as it is on screen (what you typed a moment ago is not in the file yet). */
  openText?(path: string): string | undefined;
  /** An answer rests on a sentence that was changed: 按新内容重算, or 仍插入旧答案? */
  askStale?(a: StaleAsk): void;
  /** A rewrite that goes in as one piece has other numbers than your text: 照样写进去, or 先不写? (number-gate.ts) */
  askNumbers?(a: NumbersAsk): void;
  /** The document a card of 整理资料 is about ("" = it is not there any more; null = this note is no card). */
  docOfCard?(path: string): string | null;
  /** Open the page a link of a document names. */
  openLink?(link: string): void;
  /** Open that note and light up these places in it; none = go to the heading. */
  showPlace?(path: string, to: { at?: [number, number][]; heading?: string; say?: "gone" | "changed" | "many" }): void;
}

/** How a kept sentence stands in the text of its note. */
export function whereNow(note: string, s: Source): SourceNow {
  const md = note.replace(/\r\n?/g, "\n");
  if (s.anchor) {
    const doc = Text.of(md.split("\n")), len = s.anchor.to - s.anchor.from, f = findAnchor(md, s.anchor, { headsAt: pos => headingsAt(doc, pos) });
    if (f.found === "exact") return { is: "same", at: [[f.from, f.to]] };
    if (f.found === "many") return { is: f.at.length > 1 ? "many" : "same", at: f.at.map(a => [a, a + len]) };
  }
  // Only its marks changed ("**20.1** %"), or no place was kept: still there word for word?
  const text = readyNote(md), again = joinedAgain(s.quote), as = quoteInNote(text, s.quote).at, at = as.length || again === s.quote ? as : quoteInNote(text, again).at;
  return at.length ? { is: at.length > 1 ? "many" : "same", at: at.map(a => [a.from, a.to]) } : { is: "changed" };
}

/** What stood right before it, or right after it, still does (enough of it to tell): this is the very place. */
function stillWhere(md: string, s: Source, from: number, to: number): boolean {
  const { left = "", right = "" } = s.anchor ?? {};
  return (left.length >= NEAR && md.slice(Math.max(0, from - left.length), from) === left) || (right.length >= NEAR && md.slice(to, to + right.length) === right);
}
const NEAR = 16;

/** What an answer rests on is not there any more. */
export const isOld = (n?: SourceNow): n is SourceNow & { is: "changed" | "gone" } => n?.is === "changed" || n?.is === "gone";

export class SourceFinder {
  private known = new WeakMap<Source, { stamp: unknown; now: SourceNow }>();
  private watching = new Set<() => boolean>();
  private movedTo = new Map<string, string>();
  /** wrote = what AI wrote into a note before (traces.ts). */
  constructor(private host: PlaceHost, private wrote: (path: string) => readonly Wrote[] = () => []) {}

  /**
   * How it stands in this text. Where AI wrote the same words in is not where it came from: an old answer you put in
   * would otherwise vouch for itself.
   */
  private stands(text: string, s: Source): SourceNow {
    const now = whereNow(text, s), kept = now.at && !s.byAi ? this.wrote(this.pathOf(s)) : [];
    if (!now.at || !kept.length) return now;
    const md = text.replace(/\r\n?/g, "\n"), parts = aiParts(md, kept), at = now.at.filter(([a, b]) => stillWhere(md, s, a, b) || !byAiAt(md, a, b, parts));
    return at.length === now.at.length ? now : at.length ? { is: at.length > 1 ? "many" : "same", at } : { is: "changed" };
  }

  /** A note was renamed: an answer still on screen as gray text names it by its old path (kept answers are told themselves). */
  moved(from: string, to: string) { this.movedTo.delete(to); this.movedTo.set(from, to); }
  private pathOf(s: Source): string {
    let path = s.path;
    for (let i = 0; i < 9 && this.host.noteStamp?.(path) === null; i++) { const to = this.movedTo.get(path); if (to === undefined) break; path = to; }
    return path;
  }

  /** How it stands, as far as that is known without reading (undefined = the note is not open, and `look` has to read it first). */
  now(s: Source): SourceNow | undefined {
    if (s.kind !== "note" || !s.path || s.root !== undefined) return { is: "other" };
    const path = this.pathOf(s);
    if (aiOffFor(path, this.host.settings().aiOffPaths)) return { is: "off" };
    const stamp = this.host.noteStamp?.(path);
    if (stamp === null) return { is: "gone" };
    if (!s.quote) return { is: "place" };
    const k = this.known.get(s);
    if (k && k.stamp === stamp) return k.now;
    const open = this.host.openText?.(path);
    if (open === undefined) return undefined;
    const now = this.stands(open, s);
    this.known.set(s, { stamp, now });
    return now;
  }

  /** Look up those that are not known yet (each note is read once). True = something is known now that was not. */
  async look(list: readonly Source[]): Promise<boolean> {
    const texts = new Map<string, Promise<string | null>>();
    let found = false;
    for (const s of list) {
      if (this.now(s) || !this.host.readNote) continue;
      const path = this.pathOf(s), stamp = this.host.noteStamp?.(path);
      if (!texts.has(path)) texts.set(path, this.host.readNote(path).catch(() => null));
      const text = await texts.get(path);
      this.known.set(s, { stamp, now: typeof text === "string" ? this.stands(text, s) : { is: "gone" } });
      found = true;
    }
    return found;
  }

  /** Set by the discussions (task-service.ts). */
  use?: (all: readonly Mark[], these: readonly { mark: Mark; use?: string }[]) => void;

  /** Called whenever a note may have changed (`again`), as long as it says it is still on screen. */
  watch(f: () => boolean) { this.watching.add(f); }
  again() { for (const f of [...this.watching]) if (!f()) this.watching.delete(f); }

  go = (link: string) => { this.host.openLink?.(link); };

  /** Go there: the note opens and the sentence is lit; changed since, or never kept = to its heading. */
  async open(s: Source): Promise<void> {
    this.known.delete(s); // looked up afresh: the place is about to be used
    await this.look([s]);
    const now = this.now(s);
    if (!now || now.is === "other") return;
    const say = now.is === "gone" || now.is === "changed" || now.is === "many" ? now.is : undefined;
    this.host.showPlace?.(this.pathOf(s), { ...(now.at ? { at: now.at } : {}), ...(s.heading ? { heading: s.heading } : {}), ...(say ? { say } : {}) });
  }
}
