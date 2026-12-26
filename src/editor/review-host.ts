// 逐处审阅 for AI's rewrite of selected text (spec v0.9 T4): Tab on the rewrite no longer replaces the whole text; the
// review opens on it (editor/review.ts), and what you took goes in once at the end. The answer counts as taken only
// when something went in; nothing taken = the rewrite still waits there (Tab opens the review again).
import { Notice } from "obsidian";
import type { EditorView } from "@codemirror/view";
import type { Suggestion } from "../core";
import { type ReviewHost, startReview } from "./review";
import { taskMarks } from "./task-marks";
import { clearEffect } from "./state";
import type { TaskService } from "../services/task-service";
import { type PendingHost, dropPending } from "./talk-pending";
import { inOnePiece } from "./guard";
import { keepBreak } from "./table-range";
import { openTalk } from "./talk-ui";

/** Tab on a rewrite of selected text that is ready: the review opens (false = not such a rewrite, nothing changed, or a table is in it: that goes in as a whole). */
export function reviewTask(view: EditorView, tasks: TaskService, s: Suggestion): boolean {
  if (s.task === undefined || !s.drop || s.math) return false;
  const t = tasks.board.get(s.task), m = view.state.field(taskMarks, false)?.find(x => x.id === s.task);
  if (!t || !m || m.sel === undefined || t.state !== "ready" || !t.versions.length || inOnePiece(view.state, m.sel, m.from)) return false;
  view.dispatch({ effects: clearEffect.of(null) });
  const was = view.state.sliceDoc(m.sel, m.from);
  return startReview(view, m.sel, m.from, t.versions.map(v => keepBreak(was, tasks.talks.forNote(t.talk, t.id, v))), t.shown, { drop: { from: m.from, to: m.to }, owner: t.id });
}

/** What happens when a review ends. */
export function reviewHost(tasks: () => TaskService): ReviewHost {
  return {
    ended(view, r, end) {
      if (!end.written || r.owner === undefined) return;
      tasks().taken(r.owner, view, r.from, r.from + end.text.length);
    },
    said: text => new Notice(text, 3000),
  };
}

/** 待插入 (editor/talk-pending.ts): written the same way as 插入正文 in the discussion; 回到摘选 opens its box again. */
export const pendingHost = (tasks: () => TaskService): PendingHost => ({
  put: (view, talk, round, text) => tasks().put(view, talk, round, text),
  open: (view, talk) => {
    view.dispatch({ effects: [dropPending.of(talk), openTalk.of(talk)] });
    window.setTimeout(() => view.dom.querySelector<HTMLElement>(`.tl-talk[data-talk="${talk}"] .tl-talk-body`)?.focus({ preventScroll: true }), 0);
  },
});

/** The rewrite a kept review belongs to, after a restart: the ready request standing right after that text. */
export const reviewOwnerAt = (tasks: () => TaskService) => (view: EditorView, from: number) => {
  const m = view.state.field(taskMarks, false)?.find(x => x.sel === from && tasks().board.get(x.id)?.state === "ready");
  return m ? { owner: m.id, drop: { from: m.from, to: m.to } } : null;
};
