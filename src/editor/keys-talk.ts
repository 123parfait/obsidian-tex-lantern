// The AI key and ↓ at a discussion: into its ask line, or into its answers to pick sentences.
import { mayTakeKey } from "./guard";
import { EditorView } from "@codemirror/view";
import type { AiCtx } from "../plugin-context";
import { talkAt, talkBlocks, talkUi } from "./talk-ui";
import { pickingOf, setPicking, showPicking } from "./talk-pick";
import { enterTalk } from "./talk-block";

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
  if (!b || view.state.doc.lineAt(m.head).number !== view.state.doc.lineAt(Math.min(b.at, view.state.doc.length)).number) return false;
  intoAnswers(plugin, view, b.talk);
  return true;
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
