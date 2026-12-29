// The AI key and ↓ at a discussion: into its ask line, or into its answers to pick sentences.
import { writeBelow } from "./write-below";
import { mayTakeKey } from "./guard";
import { EditorView } from "@codemirror/view";
import type { AiCtx } from "../plugin-context";
import { talkAt, talkBlocks, talkUi } from "./talk-ui";
import { pickingOf, setPicking, showPicking } from "./talk-pick";
import { enterTalk } from "./talk-block";
import { backTo, staysIn } from "./stays";
import { markAt, taskMarks } from "./task-marks";

type TalkKeyHost = Pick<AiCtx, "tasks">;

/** The AI key with the cursor at a discussion: into its line to ask more (the box opens when it was folded). */
export function talkKey(plugin: TalkKeyHost, view: EditorView): boolean {
  const m = view.state.selection.main, talk = m.empty && mayTakeKey(view) ? talkAt(view.state, id => plugin.tasks.board.get(id)?.talk, t => plugin.tasks.desk.view(t)) : undefined;
  if (talk === undefined) return false;
  // A quick ";;" answer ready as gray text: it opens as a box to pick sentences from (user, 12-18); else the ask line
  const live = plugin.tasks.desk.view(talk).live;
  if (live?.mode === "quick" && live.state === "ready" && !live.asked && !view.state.field(talkUi, false)?.open.includes(talk)) intoAnswers(plugin, view, talk);
  else enterTalk(view, talk);
  return true;
}
/**
 * ↓ on the line a box is open under (its request, or the answer you took): into its answers with a sentence lit, to
 * pick, without the mouse (user, 12-18). No answer yet: into its ask line. Anywhere else ↓ is the editor's.
 */
export function downKey(plugin: TalkKeyHost, view: EditorView): boolean {
  const m = view.state.selection.main;
  if (!m.empty || !mayTakeKey(view)) return false;
  const b = talkBlocks(view.state, { talkOf: id => plugin.tasks.board.get(id)?.talk, view: t => plugin.tasks.desk.view(t) }).find(x => x.open);
  if (!b) return pastAnswer(plugin, view, m.head);
  if (view.state.doc.lineAt(m.head).number !== view.state.doc.lineAt(Math.min(b.at, view.state.doc.length)).number) return false;
  // Just asked and still thinking: there is nothing in it to go to yet, ↓ goes on in the note, to a new line where it is the last one
  const ui = view.state.field(talkUi, false);
  if ((ui?.waits === b.talk || ui?.aside === b.talk) && !plugin.tasks.desk.view(b.talk).rounds.length) {
    if (view.state.doc.lineAt(m.head).number < view.state.doc.lines) return false;
    writeBelow(view, b.at);
    return true;
  }
  intoAnswers(plugin, view, b.talk);
  return true;
}
/** ↓ at an answer of AI that shows behind your words: past all of it, to the next line, and the answer stays (editor/stays.ts). */
function pastAnswer(plugin: TalkKeyHost, view: EditorView, head: number): boolean {
  const mark = view.state.doc.lineAt(head).to === head ? markAt(view.state.field(taskMarks, false) ?? [], head, view.state.doc) : null;
  if (!mark || !plugin.tasks.answerAt(view.state, mark.id)) return false;
  writeBelow(view, head);
  return true;
}
/** ↑ on the line under an answer that stays: back to it, and Tab takes it. */
export function upKey(view: EditorView): boolean {
  const m = view.state.selection.main, line = view.state.doc.lineAt(m.head);
  if (!m.empty || !mayTakeKey(view) || line.number === 1) return false;
  const end = line.from - 1, stay = staysIn(view.state).find(x => x.at === end);
  // (a long line is several rows: only from the first one)
  return !!stay && view.moveVertically(m, false).head < line.from && backTo(view, stay.id);
}
/** Into a discussion's answers, the light on the first sentence of the chosen one (no answer yet: its ask line). */
function intoAnswers(plugin: TalkKeyHost, view: EditorView, talk: number) {
  const rounds = plugin.tasks.desk.view(talk).rounds, r = rounds.find(x => x.shown && !x.asked) ?? [...rounds].reverse().find(x => !x.asked);
  if (!r) { enterTalk(view, talk, "ask"); return; }
  // Coming from the text: the light starts on the first sentence (what was kept stays kept)
  setPicking(talk, r.answer, { at: 0, picked: pickingOf(talk, r.answer).picked });
  enterTalk(view, talk, "rounds");
  window.setTimeout(() => {
    const box = view.dom.querySelector<HTMLElement>(`.tl-talk.is-open[data-talk="${talk}"]`), a = box?.querySelector<HTMLElement>(".tl-talk-round.is-picked .tl-talk-a");
    if (a) showPicking(a, pickingOf(talk, r.answer), box?.querySelector<HTMLElement>(".tl-talk-body") ?? undefined);
  }, 0);
}
