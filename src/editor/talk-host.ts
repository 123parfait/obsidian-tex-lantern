// What a discussion box needs of whoever keeps the discussions (services/task-hosts.ts). Types only.
import type { EditorState } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import type { AskImage } from "../ai/provider";
import type { Attached } from "../context/attached";
import type { RangePick } from "../context/read-range";
import type { NotesHost } from "../services/attach-notes";
import type { Followed } from "../services/follow-types";
import type { ReviewHost } from "./review-rows";
import type { SourcesHost } from "./source-rows";
import type { TalkPlaceHost } from "./talk-ui";
import type { Thing, ThingStep } from "./thing";

/** What the boxes need of the task service. */
export interface TalkBlockHost extends TalkPlaceHost {
  /** Enter in the box: go on asking (with pictures put there, and the part of an answer you pointed at). */
  followUp(view: EditorView, talk: number, text: string, pics?: AskImage[], quote?: string, files?: Attached[]): Followed;
  /** A picture pasted or dropped into the box, ready to send (null = not one that can go). */
  readPicture(file: Blob, name: string): Promise<AskImage | null>;
  /** The follow-up that waits is not asked after all. */
  unqueue(talk: number): void;
  /** Stop: the round at work stops (the answers before it stay). */
  stop(talk: number): void;
  /** The first request of a discussion failed: ask it again. */
  again(talk: number): void;
  /** Put into note: the chosen round, or round `index`, or only `text` out of it. */
  insert(view: EditorView, talk: number, index?: number, text?: string): boolean;
  /** Another round is the chosen one. */
  pick(talk: number, to: number | "prev" | "next"): boolean;
  /** 固定: this round goes along with every question (again: no longer; "full" = three are pinned already). */
  pin(talk: number, round: number): "on" | "off" | "full" | "no";
  /** A follow-up that was not sent: ask it now, put it back into the (empty) line, or drop it. */
  retry(view: EditorView, talk: number, id: number): Followed;
  edit(talk: number, id: number): boolean;
  drop(talk: number, id: number): void;
  /** The lantern bunny is shown in the boxes (a setting; picking works the same without it). */
  pet(): boolean;
  /** The box was opened: its new answer counts as looked at. */
  read(talk: number): void;
  /** The line you are typing in each box (kept when you leave it): words, pictures, the part you quoted. */
  drafts: Map<number, string>;
  pics: Map<number, AskImage[]>;
  /** The parts quoted for the next question, in order (at most QUOTES_MAX). */
  quotes: Map<number, string[]>;
  /** The notes and text files put on the next question (at most ATTACH_MAX). */
  files: Map<number, Attached[]>;
  /** The document this discussion is about (继续讨论 on its card), to go along with the next question too (null = none, or it cannot be read now). */
  doc?(talk: number): Promise<Attached | null>;
  /** The vault side of 📎, [[ and dragged notes (none in plain tests: only files of the computer then). */
  notes?: NotesHost;
  /** The path of the note a view shows ("" = none). */
  noteOf?(view: EditorView): string;
  /** The note a discussion belongs to ("" for a new one with no note): for a box with no note of its own (a tab). */
  talkNote?(talk: number): string;
  /** Where a round's answer went into notes (AI 痕迹 records, spec v0.9 T5): 「已插入 · where · 跳过去」. */
  used?(state: EditorState, talk: number, round: number): { where: string; go(view: EditorView): void }[];
  /** How the table or drawing this discussion stands at came to be (null = it is about words). */
  steps?(view: EditorView, talk: number): { thing: Thing; steps: ThingStep[] } | null;
  sources?: SourcesHost; // the sentences an answer rests on: how they stand now, and going there
  review?: ReviewHost; // 「复核」: a second look at an answer, on a click (review-rows.ts)
  /** AI said it lacks something found only outside the range (「笔记范围」 layer 2): what to offer under its words. */
  needOffer?(talk: number): { words: string; never: boolean; parts: { path: string; name: string; heading: string; size: number; where: string }[] } | undefined;
  /** 「笔记范围」 of the next question (none = a discussion with no place in a note: nothing is read). */
  range?(talk: number): RangePick | undefined;
  /** 给 (true) / 不给 (false) for that offer. */
  needAct?(talk: number, how: boolean | "never"): void;
}
