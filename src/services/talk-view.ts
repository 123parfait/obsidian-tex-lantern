// What a discussion box is drawn from (services/task-talks.ts puts it together, editor/talk-*.ts draws it).
import { saysNoSource } from "../papers/cite";
import type { Review } from "../core/review";
import type { Mark, Source } from "../core/source";
import type { Step, ThinkUsed } from "../discuss/round-format";
import type { ReadPart, Round } from "../discuss/talks";
import type { Task } from "../tasks/types";

/**
 * Everything a discussion box is drawn from: the one state of a discussion. Its parts do not depend on each other:
 * the rounds (history), the request at work (task), what waits or was not sent (input; the line being typed is in
 * task-follow.ts), and whether it is open is the editor's (editor/talk-ui.ts).
 */
export interface TalkView {
  talk: number;
  /** Its rounds so far, oldest first; `shown` marks the chosen one (the one "put into note" takes); `own` = asked by the request that still stands in the note. */
  rounds: { request: string; answer: string; taken: boolean; shown: boolean; asked: boolean; quote: string; own: boolean; lacks?: string; read?: readonly ReadPart[]; sources?: readonly Source[]; marks?: readonly Mark[]; think?: ThinkUsed; partly?: boolean; steps?: readonly Step[];
    review?: Review; id?: string; pin?: boolean; along?: readonly string[]; brought?: readonly string[]; lines?: readonly string[]; rules?: number }[];
  /** What AI read in the pictures of this discussion ("" = none): shown folded, never put into the note. */
  seen: string;
  /** The request of it still at work or waiting to be taken (none once its answer went in). */
  live?: Pick<Task, "id" | "state" | "mode" | "partial" | "error" | "startedAt" | "asked" | "partly" | "asking" | "round" | "loose" | "quote">;
  /** An answer came back in its box and the box was not opened since. */
  unread: boolean;
  /** AI asked you something and waits for your reply. */
  asks: boolean;
  /** The follow-up that waits for the round at work. */
  queued?: string;
  /** Follow-ups that were not sent or got no answer. */
  held: readonly { id: number; text: string; why: string; quote?: string }[];
  /** Something is typed in its line and not sent. */
  draft: boolean;
}

/** What an answer rests on, as far as its round says. */
export const restsOf = (r: Round): Partial<TalkView["rounds"][number]> => ({ ...(r.lacks ? { lacks: r.lacks } : {}), ...(r.read?.length ? { read: r.read } : {}), ...(r.sources?.length ? { sources: r.sources } : {}), ...(r.marks ? { marks: r.marks } : {}),
  ...(r.think ? { think: r.think } : {}), ...(r.partly ? { partly: true } : {}), ...(r.steps?.length ? { steps: r.steps } : {}),
  ...(r.review ? { review: r.review } : {}), ...(r.id ? { id: r.id } : {}), ...(r.pin ? { pin: true } : {}), ...(r.along?.length ? { along: r.along } : {}), ...(r.brought?.length ? { brought: r.brought } : {}), ...(r.lines?.length ? { lines: r.lines } : {}), ...(r.rules ? { rules: r.rules } : {}) });
/** AI asked you something, and it is your turn (that it found no source is no question). */
export const waitsForYou = (asked: string | undefined, last?: { asked: boolean; answer: string }) => { const said = last?.asked ? last.answer : asked; return !!said && !saysNoSource(said); };
