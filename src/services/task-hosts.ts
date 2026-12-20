// What the editor parts of AI tasks need of the task service: the marks at the requests (editor/task-view.ts), the
// discussion boxes (editor/talk-block.ts) and the bubble at the editor's edge (editor/ready-bubble.ts). Kept here
// so the app shell (main.ts) only wires them in.
import type { EditorState } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import type { BubbleHost } from "../editor/ready-bubble";
import type { TalkBlockHost } from "../editor/talk-block";
import type { PanelHost } from "../editor/ready-panel";
import type { ReadyItem } from "../editor/panel-dom";
import { talkAnchors } from "../editor/talk-anchors";
import { taskMarks } from "../editor/task-marks";
import { talkBlocks } from "../editor/talk-ui";
import type { TaskViewHost } from "../editor/task-view";
import type { NotesHost } from "./attach-notes";
import { readPasted } from "./image-load";
import type { TaskService } from "./task-service";

export function taskViewHost(t: TaskService, noteOf: (state: EditorState) => string, quiet?: () => boolean): TaskViewHost {
  const places = { talkOf: (id: number) => t.board.get(id)?.talk, view: (talk: number) => t.desk.view(talk) };
  return { get: id => t.board.get(id), attach: v => t.attach(v), detach: v => t.detach(v), seen: (m, d) => t.seen(m, d), lost: (ids, v) => t.lost(ids, v), restore: v => t.restore(v), noteOf,
    // A discussion that shows its own line or box says how far it is there: no second mark at the line end
    lined: state => new Set(talkBlocks(state, places).map(b => b.talk)), ...(quiet ? { quiet } : {}),
    untake: id => t.stash.untake(id), retake: id => t.stash.retake(id) };
}

export function talkBlockHost(t: TaskService, pet: () => boolean = () => true, notes?: NotesHost, noteOf?: (view: EditorView) => string): TalkBlockHost {
  const f = t.follow;
  return { pet, talkOf: id => t.board.get(id)?.talk, view: talk => t.desk.view(talk), followUp: (v, talk, text, pics, quote, files) => t.followUp(v, talk, text, pics, quote, files),
    drafts: f.drafts, pics: f.pics, quotes: f.quotes, files: f.files, readPicture: readPasted, ...(notes ? { notes } : {}), ...(noteOf ? { noteOf } : {}),
    unqueue: talk => f.unqueue(talk), retry: (v, talk, id) => f.retry(v, talk, id), edit: (talk, id) => f.edit(talk, id), drop: (talk, id) => f.drop(talk, id),
    read: talk => { if (t.talks.get(talk)?.unread) t.talks.unread(talk, false); }, stop: talk => f.stop(talk),
    again: talk => { const live = t.desk.liveOf(talk); if (live) t.again(live.id); },
    pick: (talk, to) => t.pick(talk, to), insert: (v, talk, index, text) => t.put(v, talk, index, text) };
}

export function bubbleHost(t: TaskService, bubble?: () => boolean): BubbleHost {
  return { get: id => t.board.get(id), ...(bubble ? { bubble } : {}),
    boxOf: id => boxable(t, id),
    unread: talk => { const d = t.talks.get(talk), last = d?.unread ? d.rounds[d.rounds.length - 1] : undefined; return last ? { request: last.request, asks: !!last.asked } : undefined; } };
}

/** A ready answer at a request opens as a discussion box (a deep one, or one with more than one round). */
const boxable = (t: TaskService, id: number) => { const task = t.board.get(id), v = task && t.desk.view(task.talk); return v && (v.rounds.length > 1 || task.mode === "deep") ? task.talk : undefined; };

/** The ready discussions of an editor, for the side-by-side panel: at their request, or new in the box of an answer you took. */
export function readyIn(t: TaskService, state: EditorState): ReadyItem[] {
  const out: ReadyItem[] = [], seen = new Set<number>();
  for (const m of state.field(taskMarks, false) ?? []) {
    const task = t.board.get(m.id), talk = task?.state === "ready" ? boxable(t, m.id) : undefined;
    if (!task || talk === undefined || seen.has(talk)) continue;
    seen.add(talk);
    out.push({ talk, request: task.request, to: m.to, asks: !!task.asked });
  }
  for (const a of state.field(talkAnchors, false) ?? []) {
    const d = t.talks.get(a.talk), last = d?.unread ? d.rounds[d.rounds.length - 1] : undefined;
    if (!last || seen.has(a.talk)) continue;
    seen.add(a.talk);
    out.push({ talk: a.talk, request: last.request, to: a.to, asks: !!last.asked });
  }
  return out;
}

export function panelHost(t: TaskService, pet: () => boolean = () => true, notes?: NotesHost, noteOf?: (view: EditorView) => string): PanelHost {
  return { ...talkBlockHost(t, pet, notes, noteOf), ready: state => readyIn(t, state) };
}
