// What the AI tasks need from the app (services/task-hosts.ts supplies it, tests fake it).
import type { EditorState } from "@codemirror/state";
import { Suggestion } from "../core";
import { PictureHost } from "./task-pictures";
import { DeskHost } from "./task-talks";
import { RunnerHost } from "./task-runner";
import { HistoryIo } from "./task-history";
import type { PlaceHost } from "./source-find";

/** What the tasks need from the app. */
export interface TaskHost extends RunnerHost, PictureHost, DeskHost, PlaceHost {
  /** The same question without saying anything when the answer is no (for the gray hints). */
  aiOn(): boolean;
  /** An answer (or AI's question) came: the light at the bottom right says so while its note is not on screen. */
  ready?(talk: number): void;
  /** Where deep discussions are kept on this device (none = kept in memory only). */
  historyIo?: HistoryIo;
  styleNote(): string;
  /** Fills in what the note will look like once the answer is taken. Is there a note at this path (moved outside)? */
  preview?(state: EditorState, items: Suggestion[]): void; noteExists?(path: string): boolean;
  settings: RunnerHost["settings"];
}
