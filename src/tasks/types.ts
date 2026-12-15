// AI tasks: each ";;request" (quick) or ";;;request" (deep) you send becomes one task that works in the background
// while you keep writing. Its answer waits at the request until you come back and take it. No Obsidian, no editor.

/** ";;" = quick (AI writes it for you), ";;;" = deep (AI thinks it through). */
export type TaskMode = "quick" | "deep";

/** queued = waiting for a free place; running = being written; ready = answer waits for you; failed = can be retried. */
export type TaskState = "queued" | "running" | "ready" | "failed";

/** How a task ended, for the usage numbers: cancelling is not a failure. */
export type TaskEnd = "done" | "failed" | "cancelled";

export interface Task {
  readonly id: number;
  /** A change asked for with ";;;" on a quick answer makes it deep from then on (and the other way round). */
  mode: TaskMode;
  /** The note it belongs to (its path), so it is found again after you switch notes. */
  note: string;
  /** The request text as typed, trigger included (";;三阶矩阵"): how its place is found again in a reopened note. */
  source: string;
  /** What was asked first (without the trigger; "" = go on writing from the text before). */
  readonly request: string;
  /** The selected text this request changes (undefined = it writes something new at its own place). */
  readonly selected?: string;
  /** A deep request on a long note: only the part around the request was sent (the rest was too long to read). */
  readonly partly?: boolean;
  /** How many changes were asked for on its answer (0 = the first answer). */
  round: number;
  /** The text sent to the AI for it (built when you send it, from the note as it was then). */
  prompt: string;
  /** The request stands inside a formula: the answer is LaTeX without $ signs. */
  readonly math: boolean;
  /** Sent by itself after a pause on the request (not by Tab): counted with the requests TeX Lantern sends itself. */
  readonly auto: boolean;
  state: TaskState;
  /** The answer so far while it is being written. */
  partial: string;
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
export interface TaskSpec { mode: TaskMode; note: string; source: string; request: string; prompt: string; math: boolean; auto: boolean; selected?: string; partly?: boolean }

/** A change asked for on a finished answer: the next round of the same task. */
export interface NextRound { mode: TaskMode; prompt: string; source: string }

/** At most this many versions are kept per task; the oldest goes first. */
export const MAX_VERSIONS = 10;
/** Requests running at the same time, in all. */
export const MAX_RUNNING = 2;
/** Deep requests running at the same time: one place always stays free for a quick one. */
export const MAX_DEEP = 1;

/** The answer a task shows now ("" when it has none yet). */
export const answerOf = (t: Task): string => t.versions[t.shown] ?? "";
