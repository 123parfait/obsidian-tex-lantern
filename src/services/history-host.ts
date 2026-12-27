// What keeping the discussions needs of the plugin, and the small rules of what goes into a record (task-history.ts).
import { aiOffFor } from "../context/privacy";
import type { KeptPlace } from "../discuss/history-format";
import type { Talks } from "../discuss/talks";
import type { TaskBoard } from "../tasks/board";
import type { CoachSettings } from "../settings/settings";
import type { HistoryIo } from "./history-files"; // reading and writing the files of the kept discussions

export interface HistoryHost {
  settings(): CoachSettings;
  talks: Talks;
  board(): TaskBoard;
  io?: HistoryIo;
  /**
   * Where in its note a discussion was asked, as the open editors show it now: undefined = its note is not open;
   * "gone" = its note is open and neither its request nor its taken answer is there any more.
   */
  placeOf?(talk: number): KeptPlace | "gone" | undefined;
  /** Does this discussion stand in an open editor now? */
  stands?(talk: number): boolean;
  /** One that went on in a tab with no place has its place again. */
  landed?(talk: number): void;
  /** Lost discussions of notes that are open: try to find them again (an undo may have brought their text back). */
  refind?(): void;
  now?(): number;
  /** Waits before writing (tests write at once). */
  later?(run: () => void, ms: number): unknown;
}

/** What is kept in the answers, by round (the newest round with that answer). */
export const picksOf = (rounds: readonly { answer: string; asked?: boolean }[], kept: [string, number[]][]): { picks?: [number, number[]][] } => {
  const picks: [number, number[]][] = [];
  for (const [answer, items] of kept) {
    for (let i = rounds.length - 1; i >= 0; i--) if (!rounds[i].asked && rounds[i].answer === answer) { picks.push([i, items]); break; }
  }
  return picks.length ? { picks } : {};
};

export const samePlace = (a: KeptPlace | undefined, b: KeptPlace) => !!a && a.at === b.at && a.sum === b.sum && a.left === b.left && a.right === b.right && a.quote === b.quote && (a.heads ?? []).join("\n") === (b.heads ?? []).join("\n");
export const placed = (p: KeptPlace | undefined): { place?: KeptPlace } => (p ? { place: p } : {});
export const placeNow = (p: KeptPlace | "gone" | undefined): KeptPlace | undefined => (p === "gone" ? undefined : p);

/** May a discussion of a note with these paths be kept: all known, none where AI is off. */
export const mayKeep = (paths: readonly string[], rules: readonly string[]) => paths.length > 0 && paths.every(p => !!p && !aiOffFor(p, rules));
