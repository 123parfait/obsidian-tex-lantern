// What you say in a discussion, what became of it, and what the "input" side of a discussion (task-follow.ts) needs.
import { type EditorState, Text } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import type { AskImage } from "../ai/provider";
import type { Talks } from "../discuss/talks";
import type { CoachSettings } from "../settings/settings";
import type { TaskBoard } from "../tasks/board";
import type { Task, TaskSpec, ThinkPick } from "../tasks/types";
import type { Attached } from "../context/attached";
import type { Source } from "../core/source";
import type { RefScope } from "../context/scope";

/** How the next question of a discussion goes, chosen under its box in a tab: how much of the note, how hard AI thinks. */
export interface FollowHow { ref?: RefScope; think?: ThinkPick }
export const NO_NOTE = Text.of([""]);

/**
 * What became of a follow-up: sent now, waiting for the round at work, refused because one waits already (full) or
 * because AI is off here (off), or not sent for another reason (nothing to ask, its discussion is gone).
 */
export type Followed = "sent" | "queued" | "full" | "off" | "fileOff" | "no";

/** What you say in a discussion: the words, pictures put with them, the part of the discussion pointed at. */
/** fresh = asked again on the notes as they stand now (按新内容重算). */
export interface Said { text: string; pics?: AskImage[]; quote?: string; files?: Attached[]; fresh?: boolean }
/** A follow-up that was not sent or got no answer. why = a failure code, "stopped" (you stopped it) or "waited" (what it waited for never came). */
export interface Held extends Said { id: number; why: string }

export interface FollowDeps {
  settings(): CoachSettings;
  noteOf(state: EditorState): string;
  mayAsk(auto: boolean): boolean;
  styleNote(): string;
  board(): TaskBoard;
  talks: Talks;
  /** The sentences of this discussion that were changed since, as far as that is known. */
  changedIn?(talk: number): ReadonlySet<Source>;
  /** The newest request of a discussion still on the board. */
  liveOf(talk: number): Task | undefined;
  /** The editors open now. */
  views(): Iterable<EditorView>;
  /** A new task, with the pictures pasted for it. */
  add(spec: TaskSpec, pics?: AskImage[]): Task;
  /** Pictures pasted for the next round of a task already on the board. */
  attach(id: number, pics?: AskImage[]): void;
  /** Something a discussion box shows changed without its task changing. */
  redraw(talk: number): void;
}
