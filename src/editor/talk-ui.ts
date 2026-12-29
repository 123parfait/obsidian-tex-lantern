// Where the discussions of this editor are and which of their boxes is open. A discussion sits under its request
// line, or under the answer you took from it. Its box is open only while the cursor is at that discussion: writing
// on somewhere else folds it (what you typed in it stays, a request at work goes on, and nothing ever opens by itself:
// a click on its 灯痕, or the AI key with the cursor there, opens it). One you just asked is open from the start, for
// whoever waits there (user 12-27). Going on in the note leaves it standing aside just as it is, neither growing nor
// folding, so what you write never jumps: a ready answer only says so in it, until you open it or fold it.
//   a request from the box   nothing but its 灯痕 once you go on, until you open it (a click on the 灯痕, the AI key there)
//   an answer you took       the same: its box opens on a click or the AI key, and folds to nothing
//   an old ";;;" line        a folded line while the cursor is at it
// Phones and tablets: an open one is never in the note but in a sheet or at its side (editor/talk-dock.ts).
import { EditorState, StateEffect, StateField } from "@codemirror/state";
import { platform } from "../platform";
import type { Extension, Text } from "@codemirror/state";
import type { TalkView } from "../services/task-talks";
import { TalkAnchor, talkAnchors } from "./talk-anchors";
import { afterThing, thingIn } from "./thing";
import { TaskMark, markAt, taskMarks } from "./task-marks";

/** You opened a discussion box (a click on its line, the AI key, a deep request just sent). */
export const openTalk = StateEffect.define<number>();
/** It folds to its line: you folded it, its answer went into the note, or the cursor left the discussion. */
export const foldTalk = StateEffect.define<number>();
/** The cursor goes into an open box: its line to ask in, or its answers. */
export const focusTalk = StateEffect.define<{ talk: number; where: "ask" | "rounds" }>();

/** Just asked (";;;" from the box): its box stands open while you stay there and wait. */
export const waitTalk = StateEffect.define<number>();

/** The one you waited for stands aside: you went on in the note. */
const asideTalk = StateEffect.define<number>();
/** waits: the one you just asked and have not touched yet; aside: one you waited for, before you went on in the note (both are among the open ones). */
export interface TalkUi { open: readonly number[]; waits?: number; aside?: number }
/** What you do to the note yourself (not an answer going in, not a change by the plugin). */
const WRITES = ["input", "delete", "move", "undo", "redo"];
export const talkUi = StateField.define<TalkUi>({
  create: () => ({ open: [] }),
  update(v, tr) {
    // Writing on in the note, on its own line too: you do not wait for it (a sheet on a phone closes)
    if (v.waits !== undefined && tr.docChanged && WRITES.some(x => tr.isUserEvent(x))) { const w = v.waits; v = platform.touch ? { open: v.open.filter(x => x !== w) } : { open: v.open, aside: w }; }
    for (const e of tr.effects) {
      if (e.is(waitTalk)) v = { open: [e.value], waits: e.value };
      // You went into it: it is a box you opened, like any other
      else if (e.is(asideTalk) && v.waits === e.value) v = { open: v.open, aside: e.value };
      else if (e.is(focusTalk) && (v.waits === e.value.talk || v.aside === e.value.talk)) v = { open: v.open };
      else if (e.is(openTalk) && v.aside === e.value) v = { open: v.open };
      else if (e.is(openTalk) && !v.open.includes(e.value)) v = { ...(v.aside === undefined || platform.touch ? {} : { aside: v.aside }), open: platform.touch ? [e.value] : [...v.open, e.value] }; // (one sheet or side panel: editor/talk-dock.ts)
      else if (e.is(foldTalk) && v.open.includes(e.value)) v = { open: v.open.filter(x => x !== e.value), ...(v.aside === undefined || v.aside === e.value ? {} : { aside: v.aside }) };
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
export interface TalkPlace { talk: number; at: number; from: number; to: number; marked: boolean; point?: boolean; /** Beside a table or a drawing: the cursor may also stand on the line after it. */ reach?: number }

function placesIn(doc: Text, marks: readonly TaskMark[], anchors: readonly TalkAnchor[], talkOf: (task: number) => number | undefined): TalkPlace[] {
  const out: TalkPlace[] = [], done = new Set<number>(), len = doc.length;
  for (const m of marks) {
    const talk = talkOf(m.id);
    if (talk === undefined || done.has(talk) || m.to > len) continue;
    done.add(talk);
    const end = doc.lineAt(m.to), thing = m.sel === undefined ? null : thingIn(doc, Math.min(m.sel, m.to), m.to);
    out.push({ talk, at: end.to, from: doc.lineAt(Math.min(m.sel ?? m.from, m.to)).from, to: end.to, marked: true, ...(thing ? { reach: afterThing(doc, thing) } : {}), ...(m.point ? { point: true } : {}) });
  }
  for (const a of anchors) {
    if (done.has(a.talk) || a.to > len) continue;
    done.add(a.talk);
    const thing = thingIn(doc, a.from, a.to), end = Math.max(doc.lineAt(a.to).to, thing?.to ?? 0);
    out.push({ talk: a.talk, at: end, from: doc.lineAt(a.from).from, to: end, marked: false, ...(thing ? { reach: Math.max(end, afterThing(doc, thing)) } : {}) });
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

/**
 * The discussion the cursor is at, when it has something to show or to go on with (undefined = none). Several on that
 * line: the one whose box is open, else the one asked right where the cursor stands, else the first.
 */
export function talkAt(state: EditorState, talkOf: (task: number) => number | undefined, view: (talk: number) => TalkView): number | undefined {
  const head = state.selection.main.head;
  const here = talkPlaces(state, talkOf).filter(p => { if (head < p.from || head > p.to) return false; const v = view(p.talk); return v.rounds.length > 0 || !!v.live; }).map(p => p.talk);
  if (here.length < 2) return here[0];
  const open = state.field(talkUi, false)?.open ?? [], at = markAt(state.field(taskMarks, false) ?? [], head, state.doc), mine = at ? talkOf(at.id) : undefined;
  return [...open].reverse().find(t => here.includes(t)) ?? here.find(t => t === mine) ?? here[0];
}

/** One box: where it goes, open or a folded line. */
export interface BlockSpec { talk: number; at: number; open: boolean; /** It stands aside while you write elsewhere: it keeps its size. */ aside?: true }

/** Which boxes and lines this editor shows now. */
export function talkBlocks(state: EditorState, host: TalkPlaceHost): BlockSpec[] {
  const places = talkPlaces(state, id => host.talkOf(id));
  if (!places.length) return [];
  const ui = state.field(talkUi, false) ?? { open: [] }, head = state.selection.main.head, out: BlockSpec[] = [];
  for (const p of places) {
    const v = host.view(p.talk), open = !platform.touch && ui.open.includes(p.talk), near = head >= p.from && head <= (open ? p.reach ?? p.to : p.to);
    if (!v.rounds.length && !v.live) continue;
    if (p.talk === ui.aside && !platform.touch) { out.push({ talk: p.talk, at: p.at, open: true, aside: true }); continue; }
    if (!near) continue; // away from it, its 灯痕 says how it is (stage 3)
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
 * same step (one you waited for stands aside instead). Worked out from the change itself, so the note never shows a box open at a place you are not at.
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
    const left = ui.open.filter(talk => !places.some(p => p.talk === talk && head >= p.from && head <= (p.reach ?? p.to)));
    return left.length ? { effects: left.filter(t => t !== ui.aside).map(talk => (talk === ui.waits ? asideTalk : foldTalk).of(talk)) } : null;
  })];
}
