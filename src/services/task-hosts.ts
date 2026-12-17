// What the editor parts of AI tasks need of the task service: the marks at the requests (editor/task-view.ts) and
// the discussion boxes (editor/talk-block.ts). Kept here so the app shell (main.ts) only wires them in.
import type { EditorState } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import type { TalkBlockHost } from "../editor/talk-block";
import { openTask, taskMarks } from "../editor/task-marks";
import type { TaskViewHost } from "../editor/task-view";
import { readPasted } from "./image-load";
import type { TaskService } from "./task-service";

export function taskViewHost(t: TaskService, noteOf: (state: EditorState) => string): TaskViewHost {
  return { get: id => t.board.get(id), attach: v => t.attach(v), detach: v => t.detach(v), seen: (m, d) => t.seen(m, d), lost: (ids, v) => t.lost(ids, v), restore: v => t.restore(v),
    noteOf, gaveBack: (id, piece) => t.gaveBack(id, piece), retook: (v, id, from, to) => t.retook(v, id, from, to) };
}

/** accept = what Tab does on gray text (the answer of the task at the cursor goes in, one undo). */
export function talkBlockHost(t: TaskService, accept: (view: EditorView) => boolean): TalkBlockHost {
  return { talkOf: id => t.board.get(id)?.talk, view: talk => t.desk.view(talk), followUp: (v, talk, text, pics) => t.followUp(v, talk, text, pics), drafts: t.drafts,
    readPicture: readPasted,
    unqueue: talk => { const live = t.desk.liveOf(talk); if (live) t.ahead.delete(live.id); },
    queued: talk => { const live = t.desk.liveOf(talk); return live ? t.ahead.get(live.id)?.text : undefined; },
    stop: talk => { const live = t.desk.liveOf(talk); if (live) t.cancel(live.id); },
    step: (talk, dir) => { const live = t.desk.liveOf(talk); return !!live && t.step(live.id, dir); },
    // The button or Tab in an empty box: the same as Tab on the request
    insert: (v, talk) => {
      const live = t.desk.liveOf(talk), m = live && v.state.field(taskMarks, false)?.find(x => x.id === live.id);
      if (!live || !m || live.state !== "ready") return false;
      v.dispatch({ selection: { anchor: m.to }, effects: openTask.of(null) });
      v.focus();
      return accept(v);
    } };
}
