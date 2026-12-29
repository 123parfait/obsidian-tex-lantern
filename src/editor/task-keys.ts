// The keys of an AI task's answer. They are only taken over while that answer shows at the cursor; everywhere else
// the same keys do what they always did (other candidates, the editor's own word jumps).
//   Alt+[ ]  the round before / after, when the discussion has several answers
//   Esc      close the answer; on a change being typed: leave the change; on a task still working: cancel it
// While the discussion box of the request is open, the box says it all and no gray text shows: Tab then puts the
// chosen answer into the note and Esc folds the box (the task goes on).
import type { StateField } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import type { Suggestion } from "../core";
import { splitAsk } from "../context/ask-options";
import type { AiCtx, GhostCtx } from "../plugin-context";
import { mayTakeKey } from "./guard";
import { exitRequest } from "./sel-guard";
import { Ghost, clearEffect } from "./state";
import { TaskMark, closeTask, closedTask, taskMarks } from "./task-marks";
import { foldTalk, openTalk, talkAt, talkUi } from "./talk-ui";
import { enterTalk } from "./talk-block";
import { focusIn } from "./talk-focus";
import { platform } from "../platform";

/** What can be pressed at an answer: another version (as the keys do), or 「展开聊」. */
export type TaskDo = "prev" | "next" | "talk";

type TaskKeysCtx = Pick<GhostCtx, "acceptNow"> & Pick<AiCtx, "tasks">;
const markOf = (view: EditorView, id: number): TaskMark | null => view.state.field(taskMarks, false)?.find(m => m.id === id) ?? null;

/** Esc: what closes, and what is cancelled. */
function escKeys(plugin: TaskKeysCtx) {
  /** Esc while the gray text of a task shows. gentle (Vim keys are on): it only closes or folds, nothing is cancelled. */
  const esc = (view: EditorView, s: Suggestion, gentle = false): boolean => {
    const id = s.task;
    if (id === undefined) return false;
    const m = markOf(view, id), t = plugin.tasks.board.get(id), talk = t?.talk;
    // Its discussion box is open: Esc only folds the box (a task at work goes on; its answer stays ready)
    if (s.id === "task-box") {
      // A ready answer is closed with it (Tab at the request shows it again); one at work says so at the request again
      const ready = t?.state === "ready";
      view.dispatch({ effects: [...(ready ? [clearEffect.of(null), closeTask.of(id)] : []), ...(talk === undefined ? [] : [foldTalk.of(talk)])] });
      return true;
    }
    // The one line of a folded discussion: only hidden until the cursor moves (nothing is closed or cancelled, so
    // pressing Esc again never drops the discussion's answer)
    if (s.id === "task-fold") { view.dispatch({ effects: clearEffect.of(null) }); return true; }
    // A finished answer is only closed: it stays ready at its request
    if (s.id === "task" || s.id === "task-ask" || s.id === "task-need") {
      view.dispatch({ effects: [clearEffect.of(null), closeTask.of(id), ...(talk === undefined ? [] : [foldTalk.of(talk)])] });
      return true;
    }
    if (gentle || (s.id === "task-run" && m?.point)) return false; // (being written: only its lantern shows, nothing here to close; 停止 is in its box)
    // A change being typed on an answer: the change goes, the answer shows again
    if ((s.id === "task-change" || s.id === "task-change-go") && m && m.base !== undefined) { view.dispatch({ changes: { from: m.base, to: m.to }, userEvent: "delete" }); return true; }
    // Waiting, working or failed: cancelled. A change to an answer only stops that change
    const first = !t?.versions.length;
    plugin.tasks.cancel(id);
    // It was about selected text: the request goes too and the text is selected again, as if nothing was asked
    if (first && m?.sel !== undefined) exitRequest(view, m.sel, m.from, m.to);
    return true;
  };

  /**
   * Esc once more on an answer you closed: you are done looking at it. One asked from the box stays all the same, with
   * its 灯痕 and in the list (Esc goes back, only 删除 removes, and that asks first). The text it was about is not selected again: the next key would replace it.
   */
  const escClosed = (view: EditorView): boolean => {
    const id = view.state.field(closedTask, false);
    if (id === null || id === undefined || !mayTakeKey(view)) return false;
    const m = markOf(view, id);
    if (!m) return false;
    if (m.point && plugin.tasks.board.get(id)?.versions.length) return false;
    plugin.tasks.cancel(id);
    if (m.sel !== undefined) exitRequest(view, m.sel, m.from, m.to); // the text you selected is back as it was
    return true;
  };
  return { esc, escClosed };
}

/** At a discussion with no gray text standing for it: Esc folds its box, Tab takes the chosen round or opens it. */
function openBoxKeys(plugin: TaskKeysCtx) {
  /**
   * The discussion whose box is open at the cursor with no gray text standing for it: an answer you took, opened
   * again to go on asking. Its keys in the note are the same as at a request: Esc folds, Tab takes the chosen round.
   */
  const openBox = (view: EditorView): number | undefined => {
    if (!view.state.selection.main.empty || !mayTakeKey(view)) return undefined;
    const talk = talkAt(view.state, id => plugin.tasks.board.get(id)?.talk, t => plugin.tasks.desk.view(t));
    const ui = view.state.field(talkUi, false);
    return talk !== undefined && ui?.open.includes(talk) && ui.aside !== talk ? talk : undefined;
  };
  const foldOpen = (view: EditorView): boolean => {
    const talk = openBox(view) ?? (mayTakeKey(view) ? view.state.field(talkUi, false)?.aside : undefined); // (one standing aside: from anywhere in the note)
    if (talk === undefined) return false;
    view.dispatch({ effects: foldTalk.of(talk) });
    return true;
  };
  /** Tab there: the chosen round goes in under the answer, unless it is in the note already (then Tab is the editor's). */
  const tabOpen = (view: EditorView): boolean => {
    const talk = openBox(view);
    if (talk === undefined) return foldedTab(view);
    const v = plugin.tasks.desk.view(talk), r = v.rounds.find(x => x.shown);
    if (v.live?.state === "running" || v.live?.state === "queued") return true; // still at work: nothing to take, and the line is not indented
    return !!r && !r.taken && !r.asked && plugin.tasks.put(view, talk);
  };

  /**
   * Tab with nothing shown, at a folded discussion that still has something to look at (an answer not taken, a round
   * at work, a question back): it opens, as Tab on its short line does. Folded with everything taken: Tab is the editor's.
   */
  const foldedTab = (view: EditorView): boolean => {
    if (!view.state.selection.main.empty || !mayTakeKey(view)) return false;
    const talk = talkAt(view.state, id => plugin.tasks.board.get(id)?.talk, t => plugin.tasks.desk.view(t));
    if (talk === undefined) return false;
    const v = plugin.tasks.desk.view(talk);
    if (!v.live && !v.held.length && v.rounds.every(r => r.taken)) return false;
    view.dispatch({ effects: openTalk.of(talk) });
    return true;
  };
  return { foldOpen, tabOpen };
}

export function makeTaskKeys(plugin: TaskKeysCtx, field: StateField<Ghost | null>) {
  /** The gray text of a task, when that is what shows now. */
  const item = (view: EditorView): Suggestion | null => {
    const g = view.state.field(field, false), s = g ? g.items[g.index] : null;
    return s && s.task !== undefined ? s : null;
  };
  /** Another round of the discussion (dir = -1 the one before, +1 the one after). At either end nothing happens. */
  const step = (view: EditorView, dir: number): boolean => {
    const s = item(view);
    if (!s || (s.id !== "task" && s.id !== "task-box") || s.task === undefined || !mayTakeKey(view)) return false;
    // In an open box every round of the discussion can be chosen; on gray text, the versions of this request
    const talk = s.id === "task-box" ? plugin.tasks.board.get(s.task)?.talk : undefined;
    if (talk !== undefined) plugin.tasks.pick(talk, dir < 0 ? "prev" : "next"); else plugin.tasks.step(s.task, dir);
    return true;
  };

  /** Tab while the discussion box of the request is open: the chosen answer goes into the note (a failed one is asked again). */
  const boxTab = (view: EditorView, s: Suggestion): boolean => {
    const t = s.task === undefined ? undefined : plugin.tasks.board.get(s.task);
    if (!t) return true;
    if (t.state === "failed") plugin.tasks.again(t.id);
    else if (t.state === "ready" && !t.asked) plugin.tasks.put(view, t.talk);
    return true; // still at work, or AI asked you something: Tab has nothing to take (and must not indent the line)
  };

  /** Tab at a request whose discussion is folded: its box opens, the cursor stays in the note (a second Tab takes the answer). */
  const foldTab = (view: EditorView, s: Suggestion): boolean => {
    const talk = s.task === undefined ? undefined : plugin.tasks.board.get(s.task)?.talk;
    if (talk !== undefined) view.dispatch({ effects: openTalk.of(talk) });
    return true;
  };

  /** Tab at AI's question: with answers to choose from its box opens, a number chooses one there. */
  const askTab = (view: EditorView, s: Suggestion): boolean => splitAsk((s.task === undefined ? undefined : plugin.tasks.board.get(s.task)?.asked) ?? "").options.length ? foldTab(view, s) : true;

  /**
   * 「展开聊」 at the answer of a ";;" (0.5.3): the same discussion opens as a box with the cursor in its line to ask
   * in. Nothing is sent; what you say there is asked like ";;;". Folded again, the answer waits as it did.
   */
  const talkOn = (view: EditorView): boolean => {
    const s = item(view), talk = s?.id === "task" && s.task !== undefined ? plugin.tasks.board.get(s.task)?.talk : undefined;
    if (talk === undefined) return false;
    enterTalk(view, talk);
    // Now, not a moment later: on a phone the keyboard only stays for what the finger itself did
    focusIn(platform.touch ? view.dom.ownerDocument.body : view.dom, talk, "ask");
    return true;
  };
  const run = (view: EditorView, what: TaskDo): boolean => (what === "talk" ? talkOn(view) : step(view, what === "prev" ? -1 : 1));
  return { step, boxTab, foldTab, askTab, run, ...escKeys(plugin), ...openBoxKeys(plugin) };
}
