// The keys of an AI task's answer. They are only taken over while that answer shows at the cursor; everywhere else
// the same keys do what they always did (one word of gray text, other candidates, the editor's own word jumps).
//   Ctrl+→   only the first piece of a long answer goes into the note
//   Ctrl+←   the piece taken last comes out again (not when you changed it since)
//   Alt+[ ]  the version before / after, when you asked for changes
//   Esc      close the answer; on a change being typed: leave the change; on a task still working: cancel it
import type { StateField } from "@codemirror/state";
import { isolateHistory } from "@codemirror/commands";
import type { EditorView } from "@codemirror/view";
import type { Suggestion } from "../core";
import { T } from "../i18n";
import type { AiCtx, GhostCtx } from "../plugin-context";
import { piecesOf } from "../tasks/pieces";
import { mayTakeKey } from "./guard";
import { exitRequest } from "./sel-guard";
import { Ghost, clearEffect, setEffect, suggestOpen } from "./state";
import { TaskMark, closeTask, closedTask, taskMarks, tookPiece } from "./task-marks";
import { foldTalk } from "./talk-block";

/** What the buttons on phones can ask for (the same as the keys). */
export type TaskDo = "piece" | "back" | "prev" | "next";

/** The key that takes the last piece back: the "one word" key with its arrow turned round (null = it has none). */
export const backKey = (word: string): string | null => (word.includes("ArrowRight") ? word.replace("ArrowRight", "ArrowLeft") : null);

export function makeTaskKeys(plugin: Pick<GhostCtx, "acceptNow"> & Pick<AiCtx, "tasks">, field: StateField<Ghost | null>) {
  /** The gray text of a task, when that is what shows now. */
  const item = (view: EditorView): Suggestion | null => {
    const g = view.state.field(field, false), s = g ? g.items[g.index] : null;
    return s && s.task !== undefined ? s : null;
  };
  const markOf = (view: EditorView, id: number): TaskMark | null => view.state.field(taskMarks, false)?.find(m => m.id === id) ?? null;

  /** Only the first piece of the answer goes into the note, right before the request; the rest stays to choose from. */
  const piece = (view: EditorView): boolean => {
    const s = item(view);
    if (!s || s.id !== "task" || s.task === undefined || !mayTakeKey(view) || suggestOpen() || view.state.selection.main.head !== s.pos) return false;
    const m = markOf(view, s.task), parts = (s.taskUi?.pieces ?? 1) > 1 ? piecesOf(s.insert) : [];
    if (!m || parts.length < 2) return plugin.acceptNow(view); // one piece: the same as taking it all
    const text = parts[0];
    if (!plugin.tasks.took(m.id, parts.slice(1).join(""))) return false;
    view.dispatch({
      changes: { from: m.from, insert: text },
      effects: tookPiece.of({ id: m.id, from: m.from, to: m.from + text.length, text }),
      userEvent: "input.complete", annotations: isolateHistory.of("full"), scrollIntoView: true, // one undo takes just this piece out again
    });
    return true;
  };

  /** The piece taken last comes out of the note again. A piece you changed since is yours: it stays. */
  const back = (view: EditorView): boolean => {
    const s = item(view), m = s && s.task !== undefined ? markOf(view, s.task) : null, last = m?.took?.[m.took.length - 1];
    if (!s || !last || !mayTakeKey(view) || suggestOpen()) return false;
    if (view.state.doc.sliceString(last.from, last.to) !== last.text) {
      view.dispatch({ effects: setEffect.of({ index: 0, items: [{ ...s, hint: T("这一段你已经改过了，就不撤回了（想删可以自己删）", "You changed this piece since, so it stays (delete it yourself if you like)") }] }) });
      return true;
    }
    // Marked as an undo: the piece goes back to the front of the answer (editor/task-view.ts sees to that)
    view.dispatch({ changes: { from: last.from, to: last.to }, userEvent: "undo.piece", annotations: isolateHistory.of("full"), scrollIntoView: true });
    return true;
  };

  /** Another version of the answer (dir = -1 the one before, +1 the one after). At either end nothing happens. */
  const step = (view: EditorView, dir: number): boolean => {
    const s = item(view);
    if (!s || s.id !== "task" || s.task === undefined || !mayTakeKey(view)) return false;
    plugin.tasks.step(s.task, dir);
    return true;
  };

  /** Esc while the gray text of a task shows. */
  const esc = (view: EditorView, s: Suggestion): boolean => {
    const id = s.task;
    if (id === undefined) return false;
    const m = markOf(view, id);
    // A finished answer is only closed: it stays ready at its request, its discussion folds (and stays folded)
    if (s.id === "task" || s.id === "task-ask") {
      const talk = plugin.tasks.board.get(id)?.talk;
      view.dispatch({ effects: [clearEffect.of(null), closeTask.of(id), ...(talk === undefined ? [] : [foldTalk.of(talk)])] });
      return true;
    }
    // A change being typed on an answer: the change goes, the answer shows again
    if ((s.id === "task-change" || s.id === "task-change-go") && m && m.base !== undefined) { view.dispatch({ changes: { from: m.base, to: m.to }, userEvent: "delete" }); return true; }
    // Waiting, working or failed: cancelled. A change to an answer only stops that change
    const first = !plugin.tasks.board.get(id)?.versions.length;
    plugin.tasks.cancel(id);
    // It was about selected text: the request goes too and the text is selected again, as if nothing was asked
    if (first && m?.sel !== undefined) exitRequest(view, m.sel, m.from, m.to);
    return true;
  };

  /** Esc once more on an answer you closed: you are done with it. */
  const escClosed = (view: EditorView): boolean => {
    const id = view.state.field(closedTask, false);
    if (id === null || id === undefined || !mayTakeKey(view)) return false;
    const m = markOf(view, id);
    if (!m) return false;
    plugin.tasks.cancel(id);
    if (m.sel !== undefined) exitRequest(view, m.sel, m.from, m.to); // the text you selected is back as it was
    else if (m.took?.length) view.dispatch({ changes: { from: m.from, to: m.to }, userEvent: "delete" }); // the pieces you took stay; the request has done its job
    return true;
  };

  const run = (view: EditorView, what: TaskDo): boolean => (what === "piece" ? piece(view) : what === "back" ? back(view) : step(view, what === "prev" ? -1 : 1));
  return { piece, back, step, esc, escClosed, run };
}
