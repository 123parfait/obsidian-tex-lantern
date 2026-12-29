// AI tasks: each ";;request" (quick) or ";;;request" (deep) you send becomes one task that works in the background
// while you keep writing. Its answer waits at the request until you come back and take it. No Obsidian, no editor.
import type { CellBox } from "../core/table";
import type { AboutThing } from "../core/thing-text";

import type { Sent } from "../context/sent";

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
  selected?: string;
  /** Only these cells of the selected table may change (0.5.5); none = all of it. */
  readonly cells?: CellBox;
  /** Only these boxes of the selected flowchart (and what is between them) may change; none = all of it. */
  readonly nodes?: readonly string[];
  /** It goes on with the discussion of a table or a drawing in the note (services/thing-talk.ts): that one, as it stands now. */
  thing?: AboutThing;
  /** Asked again because the notes were changed (按新内容重算): what came back before and rested on the old text is not sent (services/task-prompt.ts). */
  fresh?: boolean;
  /** A deep request on a long note: only the part around the request was sent (the rest was too long to read). */
  partly?: boolean;
  /**
   * Asked in the box of a discussion whose answer is in the note already: it has no request line of its own. It is
   * on the board only while it waits, works or failed; its answer is kept by the discussion.
   */
  readonly loose?: boolean;
  /** Sent from the request box (0.5.3): the request was never in the note, its place is a point found by the text around it. */
  boxed?: boolean;
  /** 思考 as chosen under the box, for ";;;" only (none = 自动: tasks/think.ts decides; ";;" is always quick). */
  think?: ThinkPick;
  /** Passages of other notes that went along (「笔记范围」, user 12-22), said under its answer as 「读了：…」. */
  read?: readonly ReadPart[];
  /** Notes that were found and that you took out of the question (×): their papers are not looked through either. */
  without?: readonly string[];
  /** The texts that went along with what is asked this round, one by one: where its sentences may come from (context/sent.ts). */
  sent?: readonly Sent[];
  /** The 「笔记范围」 range the request was sent with (a follow-up: the one chosen for it, else the discussion's). */
  scope?: string;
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
  /** Its newest answer (or AI's question) showed to you: its 灯痕 is "kept", not "new" (editor/lamps.ts). */
  looked?: boolean;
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
export type Think = "low" | "high";
/** 思考 as you choose it: 自动, 快, 深入. */
export type ThinkPick = "auto" | Think;
/** A passage of another note that went along with a request. */
export interface ReadPart { path: string; name: string; heading: string; /** One of your cards: so many of them fitted the question. */ fits?: number; /** A paper searched in full: so many places of it went along (0 = nothing in it, -1 = not read in time). */ bits?: number }
export interface TaskSpec { without?: readonly string[]; thing?: AboutThing; sent?: readonly Sent[]; scope?: string; read?: readonly ReadPart[]; think?: ThinkPick; mode: TaskMode; note: string; source: string; request: string; prompt: string; math: boolean; auto: boolean; selected?: string; cells?: CellBox; nodes?: readonly string[]; partly?: boolean; talk?: number; about?: NoteFacts; loose?: boolean; quote?: string; boxed?: boolean; fresh?: boolean }

/** A change asked for on a finished answer: the next round of the same task. */
export interface NextRound { mode: TaskMode; prompt: string; source: string; request: string; quote?: string; sent?: readonly Sent[]; partly?: boolean; selected?: string; fresh?: boolean }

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
