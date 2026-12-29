// What the editor parts of AI tasks need of the task service: the marks at the requests (editor/task-view.ts), the
// discussion boxes (editor/talk-block.ts). Kept here
// so the app shell (main.ts) only wires them in.
import type { EditorState } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import type { TalkBlockHost } from "../editor/talk-block";
import type { PanelHost } from "../editor/ready-panel";
import type { ReadyItem } from "../editor/panel-dom";
import { talkAnchors } from "../editor/talk-anchors";
import { type TaskMark, isUnder, taskMarks } from "../editor/task-marks";
import { talkBlocks } from "../editor/talk-ui";
import { splitAsk } from "../context/ask-options";
import { inTab } from "../editor/talk-tab-reg";
import { taskLamp, type TaskViewHost } from "../editor/task-view";
import type { Lamp, LampKind, LampShow } from "../editor/lamps";
import { scopeChoices } from "../context/read-range";
import type { NotesHost } from "./attach-notes";
import { FREE_NOTE } from "../discuss/free-note";
import { readPasted } from "./image-load";
import { reviewFor } from "./review";
import { whereOutside } from "./task-need";
import type { TaskService } from "./task-service";
import { findAnchor } from "../core/anchor";
import type { Attached } from "../context/attached";
import { docTexts, isDoc } from "./doc-parts";
import { anchorsIn } from "../editor/anchor-field";
import { type Thing, afterThing, thingIn } from "../editor/thing";
import { stepsFor } from "./thing-steps";
import { TRACE } from "../editor/trace-mark";
import { T } from "../i18n";

export function taskViewHost(t: TaskService, noteOf: (state: EditorState) => string, quiet?: () => boolean, lampShow?: () => LampShow, on: () => boolean = () => true): TaskViewHost {
  const places = { talkOf: (id: number) => t.board.get(id)?.talk, view: (talk: number) => t.desk.view(talk) };
  return { get: id => t.board.get(id), attach: v => t.attach(v), detach: v => t.detach(v), seen: (m, d) => t.seen(m, d), lives: talk => !!t.talks.get(talk), lost: (ids, v) => t.lost(ids, v), restore: v => t.restore(v), noteOf,
    // A discussion that shows its own line or box says how far it is there: no second mark at the line end
    lined: state => new Set(talkBlocks(state, places).map(b => b.talk)), ...(quiet ? { quiet } : {}),
    untake: id => t.stash.untake(id), retake: id => t.stash.retake(id), stands: s => t.talks.stands(s.talk, s.on, s.off, s.puts),
    lamps: state => lampsIn(t, state), ...(lampShow ? { lampShow } : {}), on, look: id => look(t, id) };
}

/** The answer of a ready request showed to you: it is not new any more (kept, so it stays read after a restart). */
export function look(t: TaskService, id: number) {
  const task = t.board.get(id);
  if (!task || task.state !== "ready" || task.looked) return;
  task.looked = true;
  t.board.touch(id);
  t.history.changed(task.talk);
}

/** Where the text of [from, to) ends, blank lines and spaces at its end left out: the lantern of an answer you took
 *  stands after what is left of it (its last sentences deleted → it moves up to the words before them; user 12-22). */
export function lastText(state: EditorState, from: number, to: number): number {
  for (let end = to; end > from;) {
    const start = Math.max(from, end - 64), s = state.doc.sliceString(start, end), i = s.search(/\S\s*$/);
    if (i >= 0) return start + i + 1;
    end = start;
  }
  return from;
}

/** What it is about is a table or a drawing: its lantern stands beside it. */
function beside(state: EditorState, from: number | undefined, to: number): { thing?: Thing } {
  const thing = from === undefined || from > to ? null : thingIn(state.doc, from, to);
  return thing ? { thing } : {};
}

/** What is asked now, when it is not what the discussion began with. */
const nowOf = (first: string | undefined, now: string | undefined): { now?: string } => (now?.trim() && now !== first ? { now } : {});

/** The 灯痕 of an editor: one per discussion, at the request it waits at, or at the end of the answer you took. */
export function lampsIn(t: TaskService, state: EditorState): Lamp[] {
  const out: Lamp[] = [], done = new Set<number>(), len = state.doc.length;
  const marks = state.field(taskMarks, false) ?? [];
  for (const m of marks) {
    const task = t.board.get(m.id);
    if (!task || done.has(task.talk) || m.to > len) continue;
    done.add(task.talk);
    const by = beside(state, m.sel, m.to), next = by.thing && m.point ? afterThing(state.doc, by.thing) : m.to, box = boxable(t, m, marks) !== undefined;
    // An old request line in the note says how far it is at its own line end (listed, not drawn)
    out.push({ talk: task.talk, task: m.id, at: m.from, to: next, kind: taskLamp(task), request: task.request, ...nowOf(task.request, task.asking), ...by, box, ...(m.point ? {} : { line: true as const }) });
  }
  for (const a of state.field(talkAnchors, false) ?? []) {
    const d = t.talks.get(a.talk);
    if (!d || done.has(a.talk) || a.to > len) continue;
    done.add(a.talk);
    const live = t.desk.liveOf(a.talk), held = t.follow.heldIn(a.talk); // drawn on every key: only what it needs
    const kind: LampKind = live && live.state !== "ready" ? (live.state === "failed" ? "fail" : "think")
      : d.unread ? "fresh" : held.some(h => h.why !== "stopped") ? "fail" : held.length ? "stop" : "read";
    const end = lastText(state, a.from, a.to), by = beside(state, a.from, a.to);
    if (end > a.from) out.push({ talk: a.talk, at: end, to: by.thing ? afterThing(state.doc, by.thing) : end, ...by, kind, request: d.rounds[0]?.request ?? "", ...nowOf(d.rounds[0]?.request, (kind === "fail" && held.find(h => h.why !== "stopped")?.text) || (live && live.state !== "ready" ? live.asking : d.rounds.at(-1)?.request)), box: true });
  }
  for (const l of out) if (inTab(l.talk)) l.tab = true;
  return out;
}

export function talkBlockHost(t: TaskService, pet: () => boolean = () => true, notes?: NotesHost, noteOf?: (state: EditorState) => string): TalkBlockHost {
  const f = t.follow;
  return { pet, steps: (v, talk) => stepsFor(t, v.state, talk), talkOf: id => t.board.get(id)?.talk, view: talk => t.desk.view(talk), followUp: (v, talk, text, pics, quote, files) => t.followUp(v, talk, text, pics, quote, files),
    doc: talk => docOfTalk(t, talk), drafts: f.drafts, pics: f.pics, quotes: f.quotes, files: f.files, readPicture: readPasted, talkNote: talk => { const n = t.talks.get(talk)?.note ?? ""; return n.startsWith(FREE_NOTE) ? "" : n; }, ...(notes ? { notes } : {}), ...(noteOf ? { noteOf: v => noteOf(v.state) } : {}),
    unqueue: talk => f.unqueue(talk), retry: (v, talk, id) => f.retry(v, talk, id), edit: (talk, id) => f.edit(talk, id), drop: (talk, id) => f.drop(talk, id),
    read: talk => readTalk(t, talk), stop: talk => f.stop(talk), used: (state, talk, round) => usedIn(t, state, talk, round, noteOf),
    needOffer: talk => { const o = t.needs.offer(talk), note = t.talks.get(talk)?.note ?? ""; return o && { words: o.words, never: !!o.never, parts: o.parts.map(p => ({ path: p.path, name: p.name, heading: p.heading, size: p.text.length, where: whereOutside(note, p.path) })) }; },
    range: talk => (f.floats.has(talk) ? undefined : { choices: () => scopeChoices(t.needs.facts?.(t.talks.get(talk)?.note ?? ""), t.needs.ask?.on()), ...(t.needs.ask ? { ask: t.needs.ask } : {}), current: () => f.rangeOf(talk), pick: s => f.setHow(talk, { ref: s }) }),
    needAct: (talk, how) => { if (how === "never") t.needs.neverAsk(talk); else t.needs.act(talk, how); },
    sources: t.sources, review: reviewFor(t),
    again: talk => { const live = t.desk.liveOf(talk); if (live) t.again(live.id); },
    pick: (talk, to) => t.pick(talk, to), pin: (talk, i) => t.pin(talk, i), insert: (v, talk, index, text) => t.put(v, talk, index, text) };
}

/** A document went along with an earlier question of it: read again, so that this one can reach all of it too. */
async function docOfTalk(t: TaskService, talk: number): Promise<Attached | null> {
  const p = [...t.talks.get(talk)?.rounds ?? []].reverse().flatMap(r => r.read ?? []).find(x => isDoc(x.path) && x.bits === undefined), text = p ? (await docTexts()?.full(p.path))?.text : null;
  return p && text ? { name: p.name, path: p.path, text } : null;
}

/**
 * A discussion's box showed its answers (in the note or in the panel): nothing in it is new any more. Called while
 * the box is drawn, so its marks are drawn again right after.
 */
function readTalk(t: TaskService, talk: number) {
  const d = t.talks.get(talk), live = t.desk.liveOf(talk);
  if (!d?.unread && !(live?.state === "ready" && !live.looked)) return;
  const was = !!d?.unread;
  if (was) { t.talks.unread(talk, false); t.history.changed(talk); }
  queueMicrotask(() => { if (was) t.places.redraw(talk); if (live) look(t, live.id); });
}

/**
 * Asked again at the same place: only a request that came to nothing gives way (it failed, and nothing was answered or
 * typed in its discussion). Every other one stays, with its 灯痕, in the list and on disk: a new question never takes an
 * old discussion away, nor stops one AI is still at (user 12-27).
 */
export function giveWay(t: TaskService, old: readonly TaskMark[]) {
  for (const { id } of old) {
    const task = t.board.get(id);
    if (!task || (task.state === "failed" && !task.versions.length && !t.talks.get(task.talk)?.rounds.length && !t.follow.holds(task.talk))) t.board.remove(id);
  }
}

/** A ready answer at a request opens as a discussion box (a deep one, one with more than one round, or one with a newer request at its place). */
const boxable = (t: TaskService, m: TaskMark, marks: readonly TaskMark[]) => { const task = t.board.get(m.id), v = task && t.desk.view(task.talk); return v && (v.rounds.length > 1 || task.mode === "deep" || isUnder(marks, m) || (!!task.asked && splitAsk(task.asked).options.length > 0)) ? task.talk : undefined; };

/** The ready discussions of an editor, for the side-by-side panel: at their request, or new in the box of an answer you took. */
export function readyIn(t: TaskService, state: EditorState, pinned?: ReadonlySet<number>): ReadyItem[] {
  const out: ReadyItem[] = [], seen = new Set<number>();
  const marks = state.field(taskMarks, false) ?? [];
  for (const m of marks) {
    // Ready ones, and ones pinned into the panel from their place while AI is still at them (钉到面板)
    const task = t.board.get(m.id), live = !!task && task.state !== "ready" && !!pinned?.has(task.talk), talk = task?.state === "ready" || live ? boxable(t, m, marks) : undefined;
    if (!task || talk === undefined || seen.has(talk) || inTab(talk)) continue;
    seen.add(talk);
    out.push({ talk, request: task.request, to: m.to, asks: !!task.asked, ...(live ? { live } : {}), ...(task.round > 0 && !live ? { followed: true } : {}) });
  }
  for (const a of state.field(talkAnchors, false) ?? []) {
    const d = t.talks.get(a.talk), last = d?.unread ? d.rounds[d.rounds.length - 1] : undefined;
    if (!last || seen.has(a.talk) || inTab(a.talk)) continue;
    seen.add(a.talk);
    out.push({ talk: a.talk, request: last.request, to: a.to, asks: !!last.asked, ...((d?.rounds.length ?? 0) > 1 ? { followed: true } : {}) });
  }
  return out;
}

export function panelHost(t: TaskService, pet: () => boolean = () => true, notes?: NotesHost, noteOf?: (state: EditorState) => string): PanelHost {
  return { ...talkBlockHost(t, pet, notes, noteOf), ready: (state, pinned) => readyIn(t, state, pinned), failed: state => lampsIn(t, state).filter(l => l.kind === "fail") };
}

/**
 * Where a round of a discussion went into notes (AI 痕迹 records): said by heading, the note named when it is another
 * one. Only what still stands there: after an undo the record goes a moment later, its line at once. One line for one
 * insertion (builds before 12-27 could keep two records of the same one).
 */
function usedIn(t: TaskService, state: EditorState, talk: number, round: number, noteOf?: (state: EditorState) => string): { where: string; go(view: EditorView): void }[] {
  const key = t.history.keyOf(talk);
  if (!key) return [];
  const id = t.talks.get(talk)?.rounds[round]?.id;
  const live = anchorsIn(state), mine = noteOf?.(state), seen = new Set<string>();
  let doc: string | undefined;
  return t.history.store.adoptsOf(key).filter(a => {
    if (a.roundId && id ? a.roundId !== id : a.round !== round) return false;
    const part = a.parts[0], spot = `${a.note}#${part?.from}`;
    if (seen.has(spot) || (mine === a.note && part && !live.has(TRACE + a.id) && findAnchor(doc ??= state.doc.toString(), part).found === "lost")) return false;
    return !!seen.add(spot);
  }).map(a => {
    const head = a.parts[0]?.heads?.at(-1)?.replace(/^#+\s*/, ""), here = !noteOf || mine === a.note;
    const where = (here ? "" : (a.note.split("/").pop() ?? a.note).replace(/\.md$/, "") + " · ") + (head ? T(`「${head}」下`, `under “${head}”`) : T("笔记开头部分", "near the top"));
    const go = (view: EditorView) => {
      // Another note, or a discussion in its own tab: that note opens with the words lit, as with a source
      if (!here) { const p = a.parts[0]; void t.sources.open({ id: 0, kind: "note", path: a.note, name: a.note, ...(head ? { heading: head } : {}), quote: p?.text ?? "", ...(p ? { anchor: p } : {}), byAi: true, check: "same" }); return; }
      const live = anchorsIn(view.state).get(TRACE + a.id)?.parts[0], at = live ? live[0] : Math.min(a.parts[0]?.from ?? 0, view.state.doc.length);
      view.dispatch({ selection: live ? { anchor: live[0], head: live[1] } : { anchor: at }, scrollIntoView: true });
      view.focus();
    };
    return { where, go };
  });
}

