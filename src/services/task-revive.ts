// A note is opened again (also after Obsidian was closed): the deep discussions kept on this device for it come back.
// Its ";;;" line still there, unchanged → the discussion waits there with its answers, as before. Its answer went into
// the note → the discussion is found through that answer. Neither → the record goes (its request line is gone).
// Nothing is sent from here; a discussion that comes back is checked like a new one before anything is sent.
import type { EditorView } from "@codemirror/view";
import type { KeptTalk } from "../discuss/history";
import type { Talks } from "../discuss/talks";
import { markTask, taskMarks } from "../editor/task-marks";
import type { TaskBoard } from "../tasks/board";
import { locate } from "../tasks/locate";
import { pickingOf, setPicking } from "../editor/talk-pick";
import type { TaskHistory } from "./task-history";

export interface ReviveHost {
  history: TaskHistory;
  board(): TaskBoard;
  talks: Talks;
  noteOf(view: EditorView): string;
  /** A request mark was put at `from` (remembered for finding it again). */
  placed(id: number, from: number): void;
}

/** Talk numbers for discussions brought back without a request line (their answer is in the note): below 0, never a task's. */
let anchorIds = 0;

/** Bring back what is kept for the note shown in `view`. True when a discussion came back. */
export function revive(view: EditorView, d: ReviveHost): boolean {
  const note = d.noteOf(view), doc = view.state.doc.toString();
  if (!note || !doc.length) return false;
  const marks = view.state.field(taskMarks, false);
  if (!marks) return false;
  const taken = marks.map(m => ({ from: m.from, to: m.to }));
  const effects = [];
  let back = false;
  for (const k of d.history.store.inNote(note)) {
    if (d.history.live(k.key)) continue;
    const answers = k.rounds.filter(r => !r.asked);
    const open = answers.length > 0 && !answers[answers.length - 1].taken;
    const at = open ? locate(doc, k.source, 0, taken) : null;
    if (at) {
      const t = d.board().revive({ mode: "deep", note, source: k.source, request: k.rounds[0].request, prompt: "", math: false, auto: false }, answers.map(r => r.answer), k.paths);
      const last = k.rounds[k.rounds.length - 1];
      if (last.asked) t.asked = last.answer;
      d.talks.revive(t.id, note, t.id, { rounds: k.rounds, seen: k.seen, pick: k.pick, deep: true });
      d.history.bind(t.id, k.key);
      picksBack(t.id, k);
      taken.push(at);
      d.placed(t.id, at.from);
      effects.push(markTask.of({ id: t.id, from: at.from, to: at.to }));
      back = true;
      continue;
    }
    const last = [...answers].reverse().find(r => r.taken)?.answer ?? "";
    const i = last ? doc.indexOf(last) : -1;
    if (i >= 0 && doc.indexOf(last, i + 1) < 0) {
      const id = --anchorIds;
      d.talks.revive(id, note, id, { rounds: k.rounds, seen: k.seen, pick: k.pick, deep: true });
      d.history.bind(id, k.key);
      picksBack(id, k);
      back = true;
      continue;
    }
    // Its request line and its answer are both gone: nothing to go on with
    d.history.forget(k.key);
  }
  if (effects.length) view.dispatch({ effects });
  return back;
}

/** What was kept with the keyboard in its answers comes back too. */
function picksBack(talk: number, k: KeptTalk) {
  for (const [round, items] of k.picks ?? []) {
    const answer = k.rounds[round]?.answer;
    if (answer) setPicking(talk, answer, { at: pickingOf(talk, answer).at, picked: new Set(items) });
  }
}
