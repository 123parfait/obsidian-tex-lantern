// Tidying old request lines (stage 3 S6, user 12-20: changing your own notes, so only when you ask, after a preview,
// and one Ctrl+Z gives the text back). Nothing here ever sends anything to AI. For each line found you choose:
//   talk   a line that carries a discussion (on the line now, or kept for it): the line leaves the note and the
//          discussion stays at that place, as if asked from the request box (its lantern at the end of the line
//          above, everything it had kept, found again after a restart). The discussion is the one already kept: none
//          is made twice.
//   strip  only the signs go: ";;;why is this so" becomes "why is this so" (the question stays as your text)
//   cut    the whole line goes
// A line that may not be a request at all is left as it is unless you tick it.
import { roundCount } from "../discuss/round-count";
import type { EditorView } from "@codemirror/view";
import type { ChangeSet, Text } from "@codemirror/state";
import { markTask, taskMarks } from "../editor/task-marks";
import type { KeptTalk } from "../discuss/history";
import type { Talks } from "../discuss/talks";
import type { TaskBoard } from "../tasks/board";
import { cutsOf, findOldRequests, type OldRequest } from "./old-requests";
import { relinkAt } from "./task-revive";
import type { TaskService } from "./task-service";

export type OldDo = "talk" | "strip" | "cut";

export interface OldLine extends OldRequest {
  /** The task of the discussion standing on this line. */
  task?: number;
  /** A discussion kept for this line that is not on it now (its name). */
  key?: string;
  /** How many rounds that discussion has (0 = only the question). */
  rounds: number;
}

/** What tidying needs of the discussions. */
export interface OldDeps {
  board: TaskBoard;
  talks: Talks;
  /** Kept discussions of the note shown in `view`. */
  kept(view: EditorView): readonly KeptTalk[];
  /** Is this kept discussion open now? */
  live(key: string): boolean;
  /** Put a kept discussion (its answer not taken yet) at `at`, as asked from the box. False = could not. */
  relink(view: EditorView, key: string, at: number): boolean;
  /** Something about this discussion changed: note it (kept as a box discussion with its place from now on). */
  changed(talk: number): void;
}

const waits = (k: KeptTalk) => { const a = k.rounds.filter(r => !r.asked); return a.length > 0 && !a[a.length - 1].taken; };

/** Every old request line of the note shown in `view`, with its discussion, if it has one. */
export function oldLinesIn(view: EditorView, trigger: string, d?: OldDeps): OldLine[] {
  const s = view.state, marks = s.field(taskMarks, false) ?? [];
  const kept = d ? d.kept(view).filter(k => !k.boxed && waits(k) && !d.live(k.key)) : [];
  const used = new Set<string>();
  return findOldRequests(s.doc, trigger).map((r): OldLine => {
    const line = s.doc.line(r.line);
    const m = d ? marks.find(x => !x.point && x.from >= line.from && x.to <= line.to && d.board.get(x.id)) : undefined;
    const t = m && d ? d.board.get(m.id) : undefined;
    if (t && d) return { ...r, task: t.id, rounds: roundCount(d.talks.get(t.talk)?.rounds ?? t.versions.map(() => ({ request: "" }))) };
    const k = kept.find(x => !used.has(x.key) && x.source.replace(/^[;；]+/, "").trim() === r.request && /^[;；]{3}/.test(x.source) === r.deep);
    if (k) { used.add(k.key); return { ...r, key: k.key, rounds: roundCount(k.rounds) }; }
    return { ...r, rounds: 0 };
  });
}

/** What is done with a line unless you choose otherwise. null = left as it is (it may not be a request). */
export function defaultDo(l: OldLine): OldDo | null {
  if (l.unsure) return null;
  return l.task !== undefined || l.key ? "talk" : "strip";
}

/** Where a discussion stands once its line is gone: right after the text above it (blank lines between left out). */
export function placeAfterCut(doc: Text, at: number): number {
  return doc.sliceString(0, at).replace(/\s+$/, "").length;
}

/**
 * Tidy the chosen lines (one transaction: one Ctrl+Z gives the text back). Returns how many lines were tidied and how
 * many discussions stayed; null when nothing could be done (the note and every record are left as they were).
 */
export function tidyOldLines(view: EditorView, chosen: readonly { line: OldLine; how: OldDo }[], d?: OldDeps): { talks: number; done: number } | null {
  if (!chosen.length) return { talks: 0, done: 0 };
  // "talk" for a line with no discussion is "strip": its question stays as text
  const how = new Map<OldRequest, OldDo>(chosen.map(c => [c.line, c.how === "talk" && c.line.task === undefined && !c.line.key ? "strip" : c.how]));
  const lines = chosen.map(c => c.line);
  let changes: ChangeSet, doc: Text;
  try {
    changes = view.state.changes(cutsOf(lines, r => (how.get(r) === "strip" ? "strip" : "cut")));
    doc = changes.apply(view.state.doc);
  } catch { return null; }
  const at = (l: OldLine) => placeAfterCut(doc, changes.mapPos(l.cutFrom, -1));
  const live = d ? lines.filter(l => how.get(l) === "talk" && l.task !== undefined && d.board.get(l.task)) : [];
  const keyed = d ? lines.filter(l => how.get(l) === "talk" && l.task === undefined && l.key) : [];
  try {
    view.dispatch({ changes, effects: live.map(l => markTask.of({ id: l.task!, from: at(l), to: at(l), point: true })), userEvent: "delete.old-requests" });
  } catch { return null; }
  let talks = 0;
  for (const l of live) {
    const t = d!.board.get(l.task!);
    if (!t) continue;
    t.boxed = true; // asked from the box from now on: found by the text around its place
    d!.changed(t.talk);
    talks++;
  }
  // a discussion kept for a line but not standing on it: put where the line was
  for (const l of keyed) if (d!.relink(view, l.key!, Math.min(at(l), view.state.doc.length))) talks++;
  return { talks, done: chosen.length };
}

/** What the 整理旧版请求 window works with (ui/old-requests-modal.ts): finding and tidying, with the plugin's discussions. */
export interface OldTools { deps?: OldDeps; linesIn: typeof oldLinesIn; tidy: typeof tidyOldLines; defaultDo: typeof defaultDo }
export const oldTools = (t?: TaskService): OldTools => ({ ...(t ? { deps: oldDepsOf(t) } : {}), linesIn: oldLinesIn, tidy: tidyOldLines, defaultDo });

/** What tidying needs of the running plugin's discussions. */
export function oldDepsOf(t: TaskService): OldDeps {
  const noteOf = (v: EditorView) => t.host.noteOf(v.state);
  return {
    board: t.board, talks: t.talks,
    kept: v => t.history.store.inNote(noteOf(v)),
    live: key => t.history.live(key),
    relink: (v, key, at) => {
      if (relinkAt(v, { history: t.history, board: () => t.board, talks: t.talks, noteOf, placed: (id, from) => t.places.placed(id, from) }, key, { from: at, to: at }) !== "ok") return false;
      const talk = t.history.talkOf(key);
      if (talk !== undefined) t.history.changed(talk); // kept as a box discussion with its place from now on
      return true;
    },
    changed: talk => t.history.changed(talk),
  };
}

