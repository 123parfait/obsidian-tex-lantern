// Where the discussions of this editor are and which of their boxes is open. A discussion sits under its request
// line, or under the answer you took from it. Its box is open only while the cursor is at that discussion: writing
// on somewhere else folds it (what you typed in it stays, a request at work goes on, and nothing ever opens by itself:
// a click on its 灯痕, or the AI key with the cursor there, opens it).
//   a request from the box   nothing but its 灯痕 until you open it (a click on the 灯痕, the AI key there)
//   an answer you took       the same: its box opens on a click or the AI key, and folds to nothing
//   an old ";;;" line        a folded line while the cursor is at it
// Phones and tablets: an open one is never in the note but in a sheet or at its side (editor/talk-dock.ts).
import { EditorState, StateEffect, StateField } from "@codemirror/state";
import { platform } from "../platform";
import type { Extension, Text } from "@codemirror/state";
import type { TalkView } from "../services/task-talks";
import { TalkAnchor, talkAnchors } from "./talk-anchors";
import { TaskMark, taskMarks } from "./task-marks";

/** You opened a discussion box (a click on its line, the AI key, a deep request just sent). */
export const openTalk = StateEffect.define<number>();
/** It folds to its line: you folded it, its answer went into the note, or the cursor left the discussion. */
export const foldTalk = StateEffect.define<number>();
/** The cursor goes into an open box: its line to ask in, or its answers. */
export const focusTalk = StateEffect.define<{ talk: number; where: "ask" | "rounds" }>();

export interface TalkUi { open: readonly number[] }
export const talkUi = StateField.define<TalkUi>({
  create: () => ({ open: [] }),
  update(v, tr) {
    for (const e of tr.effects) {
      if (e.is(openTalk) && !v.open.includes(e.value)) v = { open: platform.touch ? [e.value] : [...v.open, e.value] }; // (one sheet or side panel: editor/talk-dock.ts)
      else if (e.is(foldTalk) && v.open.includes(e.value)) v = { open: v.open.filter(x => x !== e.value) };
    }
    return v;
  },
});

/** What the places need of the task service. */
export interface TalkPlaceHost {
  /** The discussion of a task on the board. */
  talkOf(task: number): number | undefined;
  view(talk: number): TalkView;
}

/** One discussion in the note: its box goes under `at`; the cursor is "at it" from `from` to `to`. */
export interface TalkPlace { talk: number; at: number; from: number; to: number; marked: boolean; point?: boolean }

function placesIn(doc: Text, marks: readonly TaskMark[], anchors: readonly TalkAnchor[], talkOf: (task: number) => number | undefined): TalkPlace[] {
  const out: TalkPlace[] = [], done = new Set<number>(), len = doc.length;
  for (const m of marks) {
    const talk = talkOf(m.id);
    if (talk === undefined || done.has(talk) || m.to > len) continue;
    done.add(talk);
    const end = doc.lineAt(m.to);
    out.push({ talk, at: end.to, from: doc.lineAt(Math.min(m.sel ?? m.from, m.to)).from, to: end.to, marked: true, ...(m.point ? { point: true } : {}) });
  }
  for (const a of anchors) {
    if (done.has(a.talk) || a.to > len) continue;
    done.add(a.talk);
    const end = doc.lineAt(a.to);
    out.push({ talk: a.talk, at: end.to, from: doc.lineAt(a.from).from, to: end.to, marked: false });
  }
  return out;
}

/** The discussions of this editor, in no special order. */
export function talkPlaces(state: EditorState, talkOf: (task: number) => number | undefined): TalkPlace[] {
  const marks = state.field(taskMarks, false) ?? [], anchors = state.field(talkAnchors, false) ?? [];
  return marks.length || anchors.length ? placesIn(state.doc, marks, anchors, talkOf) : [];
}

/** Something of this discussion waits for you: typed and not sent, waiting to be sent, or not sent. */
const holds = (v: TalkView) => v.draft || v.queued !== undefined || v.held.length > 0;

/** The discussion the cursor is at, when it has something to show or to go on with (undefined = none). */
export function talkAt(state: EditorState, talkOf: (task: number) => number | undefined, view: (talk: number) => TalkView): number | undefined {
  const m = state.selection.main;
  for (const p of talkPlaces(state, talkOf)) {
    if (m.head < p.from || m.head > p.to) continue;
    const v = view(p.talk);
    if (v.rounds.length || v.live) return p.talk;
  }
  return undefined;
}

/** One box: where it goes, open or a folded line. */
export interface BlockSpec { talk: number; at: number; open: boolean }

/** Which boxes and lines this editor shows now. */
export function talkBlocks(state: EditorState, host: TalkPlaceHost): BlockSpec[] {
  const places = talkPlaces(state, id => host.talkOf(id));
  if (!places.length) return [];
  const ui = state.field(talkUi, false) ?? { open: [] }, head = state.selection.main.head, out: BlockSpec[] = [];
  for (const p of places) {
    const v = host.view(p.talk), near = head >= p.from && head <= p.to;
    if (!v.rounds.length && !v.live) continue;
    if (!near) continue; // away from it, its 灯痕 says how it is (stage 3)
    const open = !platform.touch && ui.open.includes(p.talk);
    // A request from the box and an answer you took: only the open box, never a folded line (the 灯痕 says it, user
    // 12-20: one thing said in one place). An old ";;;" line in the note keeps its folded line
    const more = !!v.live?.loose || v.unread || holds(v);
    const line = p.marked && !p.point && (v.rounds.length > 1 || (v.rounds.length === 1 && !v.live) || v.live?.mode === "deep" || more);
    if (open || line) out.push({ talk: p.talk, at: p.at, open });
  }
  return out;
}

/**
 * The cursor left a discussion whose box was open (you clicked or wrote somewhere else): the box folds with that
 * same step. Worked out from the change itself, so the note never shows a box open at a place you are not at.
 */
export function talkUiExt(talkOf: (task: number) => number | undefined): Extension {
  if (platform.touch) return talkUi; // its sheet or side panel stands beside the note: it stays until you close it
  return [talkUi, EditorState.transactionExtender.of(tr => {
    const ui = tr.startState.field(talkUi, false);
    if (!ui?.open.length || (!tr.selection && !tr.docChanged)) return null;
    const ch = tr.changes, head = tr.newSelection.main.head;
    const marks = (tr.startState.field(taskMarks, false) ?? []).map(m => ({ ...m, from: ch.mapPos(m.from, 1), to: ch.mapPos(m.to, -1), ...(m.sel === undefined ? {} : { sel: ch.mapPos(m.sel, 1) }) }));
    const anchors = (tr.startState.field(talkAnchors, false) ?? []).map(a => ({ talk: a.talk, from: ch.mapPos(a.from, 1), to: ch.mapPos(a.to, -1) }));
    const places = placesIn(tr.newDoc, marks, anchors, talkOf);
    const left = ui.open.filter(talk => !places.some(p => p.talk === talk && head >= p.from && head <= p.to));
    return left.length ? { effects: left.map(talk => foldTalk.of(talk)) } : null;
  })];
}
