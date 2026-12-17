// Discussions in the editors: which discussion a request goes on with (the line right above it), the answers you took
// found again in a reopened note, the line said before a request is sent, and what a discussion box shows.
// The editors and the discussion memory only: nothing is sent from here.
import type { EditorState } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import type { Suggestion } from "../core";
import { aboutNote } from "../context/identity";
import { Embed, picturesNear } from "../context/images";
import { aiOffFor } from "../context/privacy";
import type { Talks } from "../discuss/talks";
import { selTarget } from "../editor/sel-guard";
import { anchorTalk, talkAnchors } from "../editor/talk-anchors";
import { taskMarks } from "../editor/task-marks";
import type { TaskBoard } from "../tasks/board";
import { Task, answerOf } from "../tasks/types";
import type { CoachSettings } from "../settings/settings";
import { PicsLine, SENDS, offHere, picturesLine, sendsLine } from "./send-line";

/** What a discussion box shows (editor/talk-block.ts). */
export interface TalkView {
  talk: number;
  /** Its rounds so far, oldest first; `shown` marks the one its live request shows now. */
  rounds: { request: string; answer: string; taken: boolean; shown: boolean; asked: boolean }[];
  /** What AI read in the pictures of this discussion ("" = none): shown folded, never put into the note. */
  seen: string;
  /** The request of it still at work or waiting to be taken (none once its answer went in). */
  live?: Pick<Task, "id" | "state" | "mode" | "partial" | "error" | "startedAt" | "asked">;
}

/** What the discussions need from the app. */
export interface DeskHost {
  settings(): CoachSettings;
  noteOf(state: EditorState): string;
  /** The AI in use can see pictures: true, false, or undefined = not known yet. */
  seesPictures?(): boolean | undefined;
  /** About how many tokens these pictures cost with the AI in use (null = it does not say, or not known yet). */
  pictureTokens?(note: string, embeds: readonly Embed[]): number | null;
}

export class TalkDesk {
  constructor(private board: () => TaskBoard, private talks: Talks, private host: DeskHost) {}

  /**
   * The discussion a request at `at` goes on with: the line right above it (no empty line between) holds a request
   * or an answer you took, and nothing stands before the request on its own line. undefined = a new discussion.
   */
  talkAbove(state: EditorState, at: number): number | undefined {
    const doc = state.doc, line = doc.lineAt(at);
    if (line.number < 2 || doc.sliceString(line.from, at).trim()) return undefined;
    const above = doc.line(line.number - 1);
    if (!above.text.trim()) return undefined;
    const on = (to: number) => to >= above.from && to <= above.to;
    const m = state.field(taskMarks, false)?.find(x => on(x.to));
    const t = m && this.board().get(m.id);
    if (t) return t.talk;
    const a = state.field(talkAnchors, false)?.find(x => on(x.to));
    return a && this.talks.get(a.talk) ? a.talk : undefined;
  }

  /** A note opened again: the answers you took there are found by their text (only where it stands once). */
  findAnswers(view: EditorView) {
    if (!this.talks.size) return;
    const state = view.state, note = this.host.noteOf(state), have = state.field(talkAnchors, false);
    if (!note || !have) return;
    const doc = state.doc.toString(), effects = [];
    for (const talk of this.talks.inNote(note)) {
      const text = this.talks.lastTaken(talk.id);
      if (!text || have.some(a => a.talk === talk.id)) continue;
      const at = doc.indexOf(text);
      if (at >= 0 && doc.indexOf(text, at + 1) < 0) effects.push(anchorTalk.of({ talk: talk.id, from: at, to: at + text.length }));
    }
    if (effects.length) view.dispatch({ effects });
  }

  /**
   * Gray text that would send a request (";;request", Tab): one more line says what goes along with it, or, where AI
   * is off, it says so instead and nothing can be sent.
   */
  sendLine(state: EditorState, items: Suggestion[]): Suggestion[] {
    const first = items[0];
    if (!first || !SENDS.includes(first.id)) return items;
    const s = this.host.settings(), note = this.host.noteOf(state);
    if (aiOffFor(note, s.aiOffPaths)) return [offHere(first), ...items.slice(1).filter(x => !SENDS.includes(x.id))];
    const target = state.field(selTarget, false), head = state.selection.main.head;
    const onSel = !!target && head > target.to && head <= target.end; // a request about selected text opens its own discussion
    const talk = first.task === undefined && !onSel ? this.talkAbove(state, first.from) : undefined;
    const rounds = talk === undefined ? -1 : this.talks.get(talk)?.rounds.length ?? 0;
    const line = sendsLine(aboutNote(note, state.doc, first.from, s.aiContext), rounds);
    const withLine = (x: Suggestion, more = "") => { const all = [line, more].filter(Boolean).join("\n"); return all ? { ...x, sends: all } : x; };
    const near = first.id === "ask-deep" && first.task === undefined && !onSel ? picturesNear(state.doc, first.from, first.pos).send : [];
    if (!near.length) return [withLine(first), ...items.slice(1)];
    // Pictures near a ";;;" request: said before anything goes, and the first time you choose what happens to them
    const blind = this.host.seesPictures?.() === false, tokens = blind ? null : this.host.pictureTokens?.(note, near) ?? null;
    const say = (how: PicsLine) => picturesLine(near.length, how, tokens);
    if (blind) return [withLine(first, say("blind")), ...items.slice(1)];
    if (s.aiImages !== "ask") return [withLine(first, say(s.aiImages === "always" ? "set-always" : "set-never")), ...items.slice(1)];
    const choices = (["once", "always", "none"] as const).map(pics => ({ ...withLine(first, say(pics)), pics }));
    return [...choices, ...items.slice(1)];
  }

  /** The newest request of a discussion still on the board (at work, or its answer waiting), if any. */
  liveOf(talk: number): Task | undefined {
    let live: Task | undefined;
    for (const t of this.board().list()) if (t.talk === talk && (!live || t.id > live.id)) live = t;
    return live;
  }

  /** What the box of a discussion shows. */
  view(talk: number): TalkView {
    const live = this.liveOf(talk), shown = live ? answerOf(live) : "";
    const rounds = (this.talks.get(talk)?.rounds ?? []).map(r => ({ request: r.request, answer: r.answer, taken: r.taken, asked: !!r.asked,
      shown: !!live && r.task === live.id && !r.asked && r.answer === shown }));
    // Several rounds with the same answer: only the newest is the one shown
    let seen = false;
    for (let i = rounds.length - 1; i >= 0; i--) { if (rounds[i].shown) { if (seen) rounds[i].shown = false; seen = true; } }
    return { talk, rounds, seen: this.talks.seenIn(talk),
      ...(live ? { live: { id: live.id, state: live.state, mode: live.mode, partial: live.partial, error: live.error, startedAt: live.startedAt, asked: live.asked } } : {}) };
  }
}
