// The ways an answer goes into a note, each with the look at its sources right before (fresh-gate.ts): the gray text,
// a round of a discussion (button, Tab in its box, picked sentences, 待插入, the panel), one put in from a tab.
import type { EditorView } from "@codemirror/view";
import { Notice } from "obsidian";
import { clearKept } from "../editor/talk-pick";
import { dropPending } from "../editor/talk-pending";
import { T } from "../i18n";
import { answerOf } from "../tasks/types";
import { FreshGate } from "./fresh-gate";
import { redoRound } from "./redo";
import type { SourceFinder } from "./source-find";
import type { TaskService } from "./task-service";
import type { MayPut } from "./task-talks";

/** 按新内容重算: asked again, or said why not. */
function redo(t: TaskService, view: EditorView | null, talk: number, round: number) {
  void redoRound(t, view, talk, round).then(went => {
    if (went === "sent" || went === "queued") return;
    new Notice(went === "off" ? T("现在不能用 AI，没有重算。旧答案还在", "AI cannot be used right now: nothing was asked, the old answer is still there")
      : went === "full" ? T("这个讨论里已有一句在排队，没有重算", "One question of this discussion is waiting already: nothing was asked") : T("没能重算。旧答案还在", "Could not ask again. The old answer is still there"));
  });
}

export const gateOf = (t: TaskService) => {
  const task = (id: number) => { const x = t.board.get(id); return x && { x, r: t.talks.roundOf(x.talk, id, answerOf(x)) }; };
  return new FreshGate({ get sources() { return t.sources; }, ask: a => { t.host.askStale?.(a); }, canAsk: () => !!t.host.askStale, roundOf: id => task(id)?.r, keptOf: id => t.kept.all().find(k => k.id === id)?.rests,
    redo: (view, id) => { const a = task(id); if (a?.r) redo(t, view, a.x.talk, t.talks.get(a.x.talk)?.rounds.indexOf(a.r) ?? -1); } });
};

/** 「用 88 ℃」 pressed: the round has it from then on, and is drawn again wherever it shows. */
export function withUse(s: SourceFinder, t: TaskService): SourceFinder {
  s.use = (all, these) => { const talk = t.talks.use(all, these); if (talk !== undefined) t.places.redraw(talk); };
  return s;
}

/** A round of a discussion, from wherever it is put in. `view` = where it goes; its own place may be in another note. */
export const mayPut = (t: TaskService, home: (view: EditorView, talk: number) => EditorView | null = v => v): MayPut => (view, talk, round, text, again) => {
  const r = t.talks.get(talk)?.rounds[round];
  return t.gate.pass(view, r, text, {
    // What was picked, or waits as 待插入, went in with it: let go as when it goes in at once
    again: () => { if (again() && r && text !== undefined) { clearKept(talk, r.answer); view.dispatch({ effects: dropPending.of(talk) }); } },
    redo: () => redo(t, home(view, talk), talk, round) });
};
