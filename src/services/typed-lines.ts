// What you typed in a discussion and did not get an answer to yet: the line itself with what is put on it, the question
// that waits its turn, and those that did not go. It is yours: it stays until it is sent or you delete it, also when
// the discussion goes on under another number.
import type { AskImage } from "../ai/provider";
import type { Attached } from "../context/attached";
import type { FollowHow, Held, Said } from "./follow-types";

export class TypedLines {
  /** The line you are typing in a discussion box: its words, its pictures, the part you quoted (kept when you leave the box). */
  readonly drafts = new Map<number, string>();
  readonly pics = new Map<number, AskImage[]>();
  readonly quotes = new Map<number, string[]>();
  /** The notes and text files put on the next question (at most ATTACH_MAX). */
  readonly files = new Map<number, Attached[]>();
  /** How the next question goes (chosen in a tab; none = as the discussion is). */
  readonly hows = new Map<number, FollowHow>();
  /** The follow-up of a discussion that waits for the round at work (one per discussion; on = the task it waits for). */
  protected ahead = new Map<number, Said & { on: number; got?: boolean }>();
  /** Follow-ups that were not sent or got no answer, oldest first. */
  protected held = new Map<number, Held[]>();

  /** A question that could not go after all: back in its line with what was put on it (before what you typed there since). */
  keep(talk: number, said: Said) {
    const now = this.drafts.get(talk);
    this.drafts.set(talk, now?.trim() && now.trim() !== said.text.trim() ? said.text + "\n" + now : said.text);
    if (said.pics?.length && !this.pics.has(talk)) this.pics.set(talk, said.pics);
    if (said.quote && !this.quotes.has(talk)) this.quotes.set(talk, [said.quote]);
    if (said.files?.length && !this.files.has(talk)) this.files.set(talk, said.files);
  }
  /** The discussion goes on under another number: what you typed for it and did not send goes along. */
  carry(from: number, to: number) {
    const typed = this.drafts.get(from);
    if (from === to) return;
    if (typed?.trim()) this.keep(to, { text: typed });
    for (const m of [this.drafts, this.pics, this.quotes, this.files, this.hows, this.ahead, this.held] as Map<number, unknown>[]) { if (m.has(from) && !m.has(to)) m.set(to, m.get(from)); m.delete(from); }
  }
  protected forgetLines() { for (const m of [this.drafts, this.pics, this.quotes, this.files, this.hows, this.ahead, this.held]) m.clear(); }
}
