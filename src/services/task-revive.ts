// A note is opened again (also after Obsidian was closed, or after it changed elsewhere): the discussions kept on this
// device for it come back where they were asked. Not taken yet → the discussion waits there with its answers (found by
// the text around its place; an old ";;;" line also by its own text). Its answer went into the note → found through
// that answer and the text before it. Not found for sure → it stays kept as lost ("原文位置已失效", design baseline
// 1.0): never put somewhere by guessing, tried again each time its note is opened. Nothing is sent from here.
import type { StateEffect } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { setPending } from "../editor/talk-pending";
import type { KeptTalk } from "../discuss/history";
import type { KeptPlace } from "../discuss/history-format";
import type { Talks } from "../discuss/talks";
import { stood } from "../discuss/to-note";
import { type Held, answerRange, relocate, together } from "../discuss/relocate";
import { findAnchor, noteSum } from "../core/anchor";
import { headingsAt } from "../context/identity";
import { anchorTalk, talkAnchors } from "../editor/talk-anchors";
import { markTask, taskMarks } from "../editor/task-marks";
import type { TaskBoard } from "../tasks/board";
import { locate } from "../tasks/locate";
import { pickingOf, setPicking } from "../editor/talk-pick";
import type { TaskHistory } from "./task-history";

export interface ReviveHost {
  history: TaskHistory;
  board(): TaskBoard;
  talks: Talks;
  noteOf(view: EditorView): string;
  /** A request mark was put at `from` (remembered for finding it again). */
  placed(id: number, from: number): void;
  /** Is there a note at this path (false: it was moved or deleted outside Obsidian)? */
  noteExists?(path: string): boolean;
  /** Discussions that go on in a tab with no place (task-follow.ts). */
  floats?: Set<number>;
  /** It goes on under another number: what you typed for it goes along (task-follow.ts). */
  carry?(from: number, to: number): void;
}

/**
 * A note with nothing kept for it, whose text is exactly that of a note gone from the vault (moved or renamed outside
 * Obsidian, so no rename was seen): that note's discussions and AI traces move here (the fingerprint, spec v0.9 T3).
 * Only when one gone note fits: two that fit = not guessed.
 */
function refindMoved(d: ReviveHost, note: string, doc: string) {
  if (!d.noteExists || d.history.store.inNote(note).length) return;
  const sum = noteSum(doc), from = new Set<string>();
  for (const k of d.history.store.list()) if (k.note !== note && k.place?.sum === sum && !d.noteExists(k.note)) from.add(k.note);
  if (from.size === 1) d.history.renamed([...from][0], note);
}

/** Talk numbers for discussions brought back without a request (their answer is in the note): below 0, never a task's. */
let anchorIds = 0;
/** A new talk number of that kind (also for discussions that go on in a tab with no place, services/talk-tabs.ts). */
export const nextLooseId = () => --anchorIds;

/** Bring back what is kept for the note shown in `view`. True when a discussion came back. */
export function revive(view: EditorView, d: ReviveHost): boolean {
  const note = d.noteOf(view), state = view.state, doc = state.doc.toString();
  if (!note || !doc.length) return false;
  const marks = state.field(taskMarks, false), anchors = state.field(talkAnchors, false);
  if (!marks || !anchors) return false;
  const placeOf = (talk: number | undefined) => { const key = talk === undefined ? undefined : d.history.keyOf(talk); return key ? d.history.store.get(key)?.place : undefined; };
  const held: HeldPlace[] = [...marks.map(m => ({ from: m.from, to: m.to, place: placeOf(d.board().get(m.id)?.talk) })), ...anchors.map(a => ({ from: a.from, to: a.to }))];
  const headsAt = (pos: number) => headingsAt(state.doc, pos);
  const effects = [];
  let back = false;
  refindMoved(d, note, doc);
  // In the order they were asked: of several at one place the newest stands on top, as before (task-marks.ts markAt)
  for (const k of d.history.store.inNote(note).sort((a, b) => a.startedAt - b.startedAt || a.usedAt - b.usedAt)) {
    // One that goes on in a tab is looked for too: it is linked again as soon as its text is back
    const open = d.history.talkOf(k.key), tab = open !== undefined && !!d.floats?.has(open);
    if (open !== undefined && !tab) continue;
    if (k.lost && !k.place) continue; // you took it off its place (取消关联): it waits in the list until you link it again
    // An answer of it stood in the note and went with its text: it comes back with that answer only, never onto the text next to it
    if (waits(k) && !(k.lost && k.rounds.some(r => r.taken))) {
      if (tab) continue;
      const at = requestAt(doc, k, others(k, held), headsAt);
      if (!at) { d.history.lose(k.key, unsure(doc, k, "", others(k, held), headsAt)); continue; }
      effects.push(bringOpen(d, k, note, at));
      held.push({ ...at, place: k.place });
      back = true;
      continue;
    }
    // Its answer went in: found by that answer, or by the text before it (you may have changed the answer since)
    const took = [...k.rounds].reverse().find(r => !r.asked && r.taken), last = took ? stood(took) : "";
    const range = last ? answerAt(doc, k, last, held, headsAt) : null;
    if (!range) { if (!tab) d.history.lose(k.key, unsure(doc, k, last, held, headsAt)); continue; }
    effects.push(bringTaken(d, k, note, range));
    held.push(range);
    back = true;
  }
  const wait = waiting;
  waiting = [];
  if (effects.length) view.dispatch({ effects: [...effects, ...wait] });
  return back;
}

/**
 * Not found for sure: could several places be it (spec v0.9 T3 「位置不确定」: you point at the right one), or is it
 * gone (「原文位置已失效」)? Either way it is not put anywhere by guessing.
 */
function unsure(doc: string, k: KeptTalk, answer: string, held: Held[], headsAt: (pos: number) => string[]): boolean {
  const p = k.place;
  if (!p && !answer) return false;
  const text = answer || p?.quote || "";
  const from = p?.at ?? 0, to = from + text.length;
  const r = findAnchor(doc, { from, to, text, left: p?.left ?? "", right: answer ? "" : p?.right ?? "", ...(p?.heads ? { heads: p.heads } : {}) }, { held, headsAt });
  return r.found === "many" && r.at.length > 1;
}

/** Its newest answer did not go into the note yet, or AI only asked something back so far: it waits at its place as a request. */
const waits = (k: KeptTalk) => { const answers = k.rounds.filter(r => !r.asked); return k.rounds.length > 0 && !answers[answers.length - 1]?.taken; };

/** A discussion whose answer waits comes back as a ready request at `at` (a point for one asked from the box). */
function bringOpen(d: ReviveHost, k: KeptTalk, note: string, at: Held) {
  const quote = k.boxed ? k.place?.quote : undefined, answers = k.rounds.filter(r => !r.asked);
  const t = d.board().revive({ mode: k.mode, note, source: k.source, request: k.rounds[0].request, prompt: "", math: false, auto: false, ...(k.boxed ? { boxed: true } : {}), ...(quote ? { selected: quote } : {}) }, answers.map(r => r.answer), k.paths);
  const last = k.rounds[k.rounds.length - 1], was = d.history.wasTalk(k.key);
  if (was !== undefined) { d.talks.remove(was); d.carry?.(was, t.id); } // it goes on as this request's discussion
  if (last.asked) t.asked = last.answer;
  if (!k.unread) t.looked = true;
  d.talks.revive(t.id, note, t.id, { rounds: k.rounds, seen: k.seen, pick: k.pick, deep: k.mode === "deep" });
  d.history.bind(t.id, k.key);
  picksBack(t.id, k);
  d.placed(t.id, at.from);
  waiting.push(...picksWait(t.id, k, at.to));
  const point = k.boxed || at.from === at.to;
  return markTask.of({ id: t.id, from: at.from, to: at.to, ...(point ? { point: true as const } : {}), ...(quote && at.from >= quote.length ? { sel: at.from - quote.length } : {}) });
}

/** A discussion whose answer went in comes back on that answer (`range`), reached from there. */
function bringTaken(d: ReviveHost, k: KeptTalk, note: string, range: Held) {
  // The same one as before when it is still known in this session: never a second one next to it
  const id = d.history.talkOf(k.key) ?? d.history.wasTalk(k.key) ?? --anchorIds;
  d.talks.revive(id, note, id, { rounds: k.rounds, seen: k.seen, pick: k.pick, deep: k.mode === "deep" });
  d.floats?.delete(id);
  d.history.bind(id, k.key);
  if (k.unread) d.talks.unread(id, true);
  picksBack(id, k);
  waiting.push(...picksWait(id, k, range.to));
  return anchorTalk.of({ talk: id, from: range.from, to: range.to });
}

/**
 * 重新关联: a kept discussion whose place is gone (or that you took off it) is put where you are now. One whose answer
 * waits stands at the cursor again; one whose answer went in is reached from the selected text (or else the line the
 * cursor is on). "empty" = there is nothing to put it on (an empty line and nothing selected); "no" = not kept, or
 * open already.
 */
export function relinkAt(view: EditorView, d: ReviveHost, key: string, on?: Held): "ok" | "empty" | "no" {
  const k = d.history.store.get(key), note = d.noteOf(view);
  if (!k || !note || k.note !== note || d.history.live(key)) return "no";
  const sel = view.state.selection.main;
  if (waits(k)) {
    // asked from the box now (its old request line, if it had one, is gone)
    const at = on ? on.to : sel.to;
    view.dispatch({ effects: bringOpen(d, { ...k, boxed: true, place: undefined }, note, { from: at, to: at }) });
    waiting = [];
    return "ok";
  }
  const line = view.state.doc.lineAt(sel.head);
  const range = on ?? (sel.empty ? { from: line.from, to: line.to } : { from: sel.from, to: sel.to });
  if (range.to <= range.from) return "empty";
  view.dispatch({ effects: bringTaken(d, k, note, range) });
  waiting = [];
  return "ok";
}

/** A range held now, with the place kept for the discussion that holds it. */
type HeldPlace = Held & { place?: KeptPlace };
/** What others hold, without the requests that stood at the very same place as this one: they come back there together. */
const others = (k: KeptTalk, held: readonly HeldPlace[]): Held[] => held.filter(h => !(h.from === h.to && h.place && k.place && together(h.place, k.place)));

/** Where a request not taken yet stands: an old request line by its text, else the place kept for it. */
function requestAt(doc: string, k: KeptTalk, held: Held[], headsAt: (pos: number) => string[]): Held | null {
  if (!k.boxed) {
    const line = locate(doc, k.source, k.place?.at ?? 0, held);
    if (line || !k.place) return line;
  }
  if (!k.place) return null;
  const at = relocate(doc, k.place, { held, headsAt, point: k.boxed });
  if (at === null) return null;
  // An old request line is found as a whole line or not at all (half a line is somebody's text)
  if (!k.boxed) return doc.startsWith(k.source, at) ? { from: at, to: at + k.source.length } : null;
  return { from: at, to: at };
}

/** Where a taken answer stands: the answer as it went in (only one such place), else found from its place. */
function answerAt(doc: string, k: KeptTalk, answer: string, held: Held[], headsAt: (pos: number) => string[]): Held | null {
  const free = (r: Held) => !held.some(h => h.from < r.to && r.from < h.to);
  const i = doc.indexOf(answer);
  if (i >= 0 && doc.indexOf(answer, i + 1) < 0 && free({ from: i, to: i + answer.length })) return { from: i, to: i + answer.length };
  if (!k.place) return null;
  const at = relocate(doc, k.place, { held, headsAt, answer });
  if (at === null) return null;
  const r = answerRange(doc, at, answer);
  return r && free(r) ? r : null;
}

/** 待插入 left from before (spec v0.9 被动恢复): only offered at its place, never entered or written (editor/talk-pending.ts). */
let waiting: StateEffect<unknown>[] = [];
function picksWait(talk: number, k: KeptTalk, pos: number): StateEffect<unknown>[] {
  const last = [...(k.picks ?? [])].reverse().find(([r, items]) => items.length && k.rounds[r]?.answer);
  return last ? [setPending.of({ talk, round: last[0], answer: k.rounds[last[0]].answer, pos, passive: true })] : [];
}

/** What was kept with the keyboard in its answers comes back too. */
export function picksBack(talk: number, k: KeptTalk) {
  for (const [round, items] of k.picks ?? []) {
    const answer = k.rounds[round]?.answer;
    if (answer) setPicking(talk, answer, { at: pickingOf(talk, answer).at, picked: new Set(items) });
  }
}
