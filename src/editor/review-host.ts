// Tab on a rewrite of selected text (editor/review.ts): the changes go in, all in one step, without those you put back.
import { isolateHistory } from "@codemirror/commands";
import { Transaction } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import type { Suggestion } from "../core";
import type { ChangeHost } from "./change-review";
import { clearEffect } from "./state";
import type { TaskService } from "../services/task-service";
import { picksOf } from "./review";
import { withChanges } from "./review-hunks";
import { type PendingHost, dropPending } from "./talk-pending";
import { openTalk } from "./talk-ui";
import { aiWrote } from "./trace-mark";

/** false = every change was put back: there is nothing to write. */
export function takeRewrite(view: EditorView, tasks: TaskService, s: Suggestion): boolean {
  const { text, parts, before } = withChanges(s.changes!, picksOf(view.state, s).off), from = s.from, to = s.drop?.from ?? s.pos;
  if (text === s.changes!.old) return false;
  // the request typed after the selected text goes first, outside undo: one Ctrl+Z then gives back your text alone
  if (s.drop && s.drop.to > s.drop.from) view.dispatch({ changes: s.drop, annotations: Transaction.addToHistory.of(false) });
  // what was taken is kept as AI 痕迹 (T5): only the words AI changed, and the text they replaced (when you keep that)
  view.dispatch({ changes: { from, to, insert: text }, selection: { anchor: from + text.length }, effects: clearEffect.of(null), userEvent: "input.complete", scrollIntoView: true,
    annotations: [isolateHistory.of("full"), aiWrote.of({ task: s.task, kind: "rewrite", parts: parts.map(([a, b]) => [from + a, from + b]), before })] });
  if (s.task !== undefined) tasks.taken(s.task, view, from, from + text.length);
  return true;
}

/** AI's table or flowchart went in: its answer counts as taken. */
export const changeHost = (tasks: () => TaskService): ChangeHost => ({ taken: (view, owner, from, to) => { if (typeof owner === "number") tasks().taken(owner, view, from, to); else tasks().desk.tookOver(view, owner.talk, owner.round, from, to); },
  swap: (owner, text) => (typeof owner === "number" ? null : tasks().desk.swapOver(owner.talk, owner.round, text)) });

/** 待插入 (editor/talk-pending.ts): written the same way as 插入正文 in the discussion; 回到摘选 opens its box again. */
export const pendingHost = (tasks: () => TaskService): PendingHost => ({
  put: (view, talk, round, text) => tasks().put(view, talk, round, text),
  open: (view, talk) => {
    view.dispatch({ effects: [dropPending.of(talk), openTalk.of(talk)] });
    window.setTimeout(() => view.dom.querySelector<HTMLElement>(`.tl-talk[data-talk="${talk}"] .tl-talk-body`)?.focus({ preventScroll: true }), 0);
  },
});
