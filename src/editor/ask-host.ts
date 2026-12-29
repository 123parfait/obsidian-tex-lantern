// What the request box needs of whoever uses it, and what it sends. Types only.
import type { EditorState } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import type { AskFirst } from "../context/read-range";
import type { FoundPart } from "../context/find-parts";
import type { RefScope } from "../context/scope";
import type { ThinkPick } from "../tasks/types";
import type { SourcesThere } from "./ask-sources";
import type { SelRange } from "./table-pick";

/** What the box needs of whoever uses it. */
export interface AskBoxHost {
  /** The trigger set by you (default ";;"). */
  trigger(): string;
  /** The request is sent from the place `pos`: true = it went (the box closes), a string = why not (the box stays). */
  send(view: EditorView, req: AskRequest): true | string;
  /** Which note the editor shows (drafts are kept per note). */
  noteOf(state: EditorState): string;
  /** May a request start here (beyond the place rules below, e.g. AI turned off)? Default yes: the box says why later. */
  allowedAt?(state: EditorState, pos: number): boolean;
  /** Opens the AI setup, while no AI is set up yet (else undefined); `back` when it closes (the request is written on). */
  setup?(): ((back: () => void) => void) | undefined;
  /** Is AI there to be asked from this note, so that a button may offer it? Default yes. */
  offersAt?(state: EditorState): boolean;
  /** "笔记范围：这一篇 + 2 段" under the box (null = nothing to say); found = passages of other notes kept. */
  refLabel?(state: EditorState, pos: number, scope: RefScope, sel: { from: number; to: number } | undefined, found: number): string | null;
  /** The ranges to read (笔记范围 ▾ under the box), each with a word on it; none = no choice offered. */
  scopes?(state: EditorState): { scope: RefScope; label: string; hint: string }[];
  /** Passages of other notes for this question in this range, found on this computer (none = never looked for). */
  find?(state: EditorState, text: string, scope: RefScope): Promise<FoundPart[]>;
  /** The papers whose full text can be searched once this is sent, the nearest first; so many of them are (`most`). `goes` go along with it. */
  papers?(state: EditorState, text: string, scope: RefScope, goes: readonly FoundPart[]): SourcesThere;
  /** Whether 自动 asks before a note it found goes along, and changing that. */
  readAsk?: AskFirst;
  /** The question names a note of this range (known at once, nothing is read). */
  names?(state: EditorState, text: string, scope: RefScope): boolean;
  /** Where a found passage is, said next to it (「同一个文件夹」). */
  whereFound?(state: EditorState, part: FoundPart): string;
  /** 📎 on a phone or tablet: Obsidian's own list of notes; the chosen one goes along (a string = why it cannot). */
  pickNote?(state: EditorState, done: (part: FoundPart | string) => void): void;
  /** What was dragged out of Obsidian's file list, as a link for the question (null = not a file of this vault). */
  linkOf?(state: EditorState, address: string): string | null;
  /** 查看发送内容: show exactly what would be sent now; `back` when it closes (the request is written on). */
  showSent?(view: EditorView, req: AskRequest, back: () => void): void;
  /** The box opened or closed (for the bunny, hints, counters). */
  changed?(view: EditorView, open: boolean): void;
}

export interface AskRequest { pos: number; deep: boolean; text: string; note: string; sel?: SelRange; /** What part of the note goes along (chosen under the box; left out = auto). */ ref?: RefScope; /** 思考, if chosen, for ";;;" only (left out = 自动). */ think?: ThinkPick; /** Passages of other notes that go along. */ found?: FoundPart[]; /** Notes you took out of it (×). */ without?: string[] }
