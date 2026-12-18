// AI tasks: each ";;request" (quick) or ";;;request" (deep) you send becomes one task that works in the background
// while you keep writing. Its answer waits at the request until you come back and take it. No Obsidian, no editor.

/** ";;" = quick (AI writes it for you), ";;;" = deep (AI thinks it through). */
export type TaskMode = "quick" | "deep";

/** queued = waiting for a free place; running = being written; ready = answer waits for you; failed = can be retried. */
export type TaskState = "queued" | "running" | "ready" | "failed";

/** How a task ended, for the usage numbers: cancelling is not a failure. */
export type TaskEnd = "done" | "failed" | "cancelled";

/** What a note says about itself (read by the context layer): its title, the headings above a place, tags, folder, properties. */
export interface NoteFacts { title: string; headings: string[]; tags: string[]; folder: string; props: [string, string][] }

export interface Task {
  readonly id: number;
  /** A change asked for with ";;;" on a quick answer makes it deep from then on (and the other way round). */
  mode: TaskMode;
  /** The note it belongs to (its path), so it is found again after you switch notes ("" once its place is lost). */
  note: string;
  /**
   * Every path its note had since the request was made (renames add one). Kept apart from `note`, which only says
   * where to look for it in the editor: this list is never emptied, and it alone decides whether it may be sent.
   */
  readonly paths: string[];
  /** The request text as typed, trigger included (";;三阶矩阵"): how its place is found again in a reopened note. */
  source: string;
  /** What was asked first (without the trigger; "" = go on writing from the text before). */
  readonly request: string;
  /** What is asked this round: the first request, or what was said next in its discussion. */
  asking: string;
  /** The part of the discussion pointed at with what is asked this round ("" = none). */
  quote?: string;
  /**
   * The discussion it belongs to (the id of the task that opened it). Requests of one discussion run one after the
   * other, so each one knows what came back before; different discussions run side by side.
   */
  readonly talk: number;
  /** The selected text this request changes (undefined = it writes something new at its own place). */
  readonly selected?: string;
  /** A deep request on a long note: only the part around the request was sent (the rest was too long to read). */
  readonly partly?: boolean;
  /**
   * Asked in the box of a discussion whose answer is in the note already: it has no request line of its own. It is
   * on the board only while it waits, works or failed; its answer is kept by the discussion.
   */
  readonly loose?: boolean;
  /** How many changes were asked for on its answer (0 = the first answer). */
  round: number;
  /** The text sent to the AI for it (built when you send it, from the note as it was then). */
  prompt: string;
  /** What could be said about its note; which parts go along is decided when it is really sent (kept in memory only). */
  readonly about?: NoteFacts;
  /** The request stands inside a formula: the answer is LaTeX without $ signs. */
  readonly math: boolean;
  /** Sent by itself after a pause on the request (not by Tab): counted with the requests TeX Lantern sends itself. */
  readonly auto: boolean;
  state: TaskState;
  /** The answer so far while it is being written. */
  partial: string;
  /** AI asked back instead of answering this round: its question ("" = none). It is never put into the note. */
  asked: string;
  /** Finished answers, oldest first (more than one after "change the last version"). */
  versions: string[];
  /** Which version is shown. */
  shown: number;
  /** The answer that is not whole: it got too long, and only its whole pieces were kept ("" = none). */
  cut: string;
  /** Why it failed (a short code such as "timeout"). */
  error: string;
  /** When it was sent and when it began to run (ms). */
  readonly askedAt: number;
  startedAt: number;
}

/** What a new task starts from. */
export interface TaskSpec { mode: TaskMode; note: string; source: string; request: string; prompt: string; math: boolean; auto: boolean; selected?: string; partly?: boolean; talk?: number; about?: NoteFacts; loose?: boolean; quote?: string }

/** A change asked for on a finished answer: the next round of the same task. */
export interface NextRound { mode: TaskMode; prompt: string; source: string; request: string; quote?: string }

/** Requests running at the same time, in all (when the settings say nothing else). */
export const MAX_RUNNING = 2;
/** Deep requests running at the same time: one place always stays free for a quick one. */
export const MAX_DEEP = 1;

/** How many requests may run at once: in all, and how many of them deep. */
export interface Limits { total: number; deep: number }
/**
 * The limits for `total` requests at once: one place always stays free for a quick request, so deep ones get one
 * less (with a single place there is nothing to keep free: a deep request may have it).
 */
export const limitsFor = (total: number): Limits => {
  const n = Math.max(1, Math.floor(total) || 1);
  return { total: n, deep: Math.max(1, n - 1) };
};

/** The answer a task shows now ("" when it has none yet). */
export const answerOf = (t: Task): string => t.versions[t.shown] ?? "";
/** Its round came back: an answer, or AI's question to you. */
export const settled = (t: Task): boolean => t.versions.length > 0 || !!t.asked;
