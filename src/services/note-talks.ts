// 「这篇笔记的讨论」 (stage 3 S3, design baseline 1.0 board 9): every discussion of the note an editor shows, in one
// list. Those in the note come first, in the order they stand there, each with its 灯痕 state and where it is; then the
// ones kept on this device whose place is gone ("原文位置已失效") or that you took off their place, newest first.
// What you can do with one: go there, keep its question or its answer in the note, save the whole discussion as a
// note of its own, take it off its place, delete it, and link a lost one again where the cursor is. Nothing here
// sends anything; only "delete" forgets a discussion, and only when you ask for it.
import { roundCount } from "../discuss/round-count";
import { isolateHistory } from "@codemirror/commands";
import type { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import type { KeptRound } from "../discuss/history-format";
import { noPlaceWords } from "../discuss/free-note";
import { type Compared, asPut, forNote } from "../discuss/to-note";
import type { LampKind } from "../editor/lamps";
import { placeWords } from "../editor/panel-dom";
import { unanchorTalk, talkAnchors } from "../editor/talk-anchors";
import { foldTalk, openTalk, talkUi } from "../editor/talk-ui";
import { openTask, taskMarks } from "../editor/task-marks";
import { type AiWrite, aiWrote } from "../editor/trace-mark";
import { T } from "../i18n";
import { lampsIn } from "./task-hosts";
import { TalkTabs } from "./talk-tabs";
import { relinkAt } from "./task-revive";
import type { TaskService } from "./task-service";

/** lost = its place cannot be found any more; loose = you took it off its place. */
export type PastKind = LampKind | "lost" | "loose";

/** One line of the list. */
export interface PastRow {
  /** Its kept name (none for a request just sent that has no answer yet). */
  key?: string;
  /** Its discussion in this session, when it is in the note. */
  talk?: number;
  kind: PastKind;
  /** lost, but several places could be it (「位置不确定」): you point at the right one. */
  unsure?: boolean;
  request: string;
  /** Where it is, said as you think of it ("「极限」第 2 段"), or why it has no place. */
  where: string;
  /** When it was asked (ms). */
  when: number;
  /** Where the cursor goes for it (in the note only). */
  to?: number;
  rounds: number;
  /** Its newest answer ("" = none yet). */
  answer: string;
}

export type PastAct = "open" | "question" | "answer" | "note" | "unlink" | "delete" | "relink";

const lastAnswer = (rounds: readonly (Compared & { asked?: boolean })[]) => { const r = [...rounds].reverse().find(x => !x.asked); return r ? forNote(r.answer, r) : ""; };

/**
 * The discussions of the note shown in this editor (see the top of the file). Each has exactly one row, whatever just
 * happened to its text: the one of its place while it has one, else that of a discussion with no place (also in the
 * moment before that is kept, and while it goes on in a tab).
 */
export function pastRows(t: TaskService, state: EditorState, note: string, now = Date.now()): PastRow[] {
  const rows: PastRow[] = [], here = new Set<string>();
  for (const l of lampsIn(t, state)) {
    const key = t.history.nameOf(l.talk), rec = key ? t.history.store.get(key) : undefined, d = t.talks.get(l.talk);
    if (key) here.add(key);
    rows.push({ ...(key ? { key } : {}), talk: l.talk, kind: l.kind, request: l.request || rec?.rounds[0]?.request || "", where: placeWords(state, l.to),
      when: rec?.startedAt ?? now, to: l.to, rounds: roundCount(d?.rounds ?? []), answer: lastAnswer(d?.rounds ?? []) });
  }
  rows.sort((a, b) => (a.to ?? 0) - (b.to ?? 0));
  for (const k of note ? t.history.store.inNote(note) : []) {
    const open = t.history.talkOf(k.key);
    if (here.has(k.key) || (open !== undefined && t.places.viewOf(open))) continue;
    rows.push({ key: k.key, kind: k.place ? "lost" : "loose", ...(k.place && k.unsure ? { unsure: true } : {}), request: k.rounds[0]?.request || k.source,
      where: noPlaceWords(k),
      when: k.startedAt, rounds: roundCount(k.rounds), answer: lastAnswer(k.rounds) });
  }
  return rows;
}

/** A discussion as a note of its own: what was asked and what came back, and where it is from. */
export function talkNoteText(rounds: readonly KeptRound[], from: string, when: number): string {
  const name = from.replace(/^.*\//, "").replace(/\.md$/i, ""), day = new Date(when).toISOString().slice(0, 10);
  const out = [`# ${oneLine(rounds[0]?.request ?? "")}`, "", name ? `> ${T("讨论，来自", "Discussion from")} [[${name}]] · ${day}` : `> ${T("讨论", "Discussion")} · ${day}`, ""];
  for (const r of rounds) out.push(`**${r.asked ? T("AI 问", "AI asked") : T("问", "Q")}：** ${oneLine(r.request)}`, "", asPut(r), "");
  return out.join("\n");
}
const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();

/** A file name for it (no characters a file name may not have; not too long). */
export function talkNoteName(request: string): string {
  const base = oneLine(request).replace(/[\\/:*?"<>|#^[\]]/g, " ").replace(/\s+/g, " ").trim().slice(0, 40).trim();
  return T("讨论 - ", "Discussion - ") + (base || T("未命名", "untitled"));
}

/** Text put into the note as its own line at `pos` (on the line below when that line has text). One undo. */
/** `ai`: AI's words (an answer), kept as AI 痕迹 like every other way in (T5). */
function putLine(view: EditorView, pos: number, text: string, ai?: AiWrite): { from: number; to: number } {
  const line = view.state.doc.lineAt(pos), at = line.text.trim() ? line.to : pos, lead = line.text.trim() ? "\n" : "";
  const from = at + lead.length;
  view.dispatch({ changes: { from: at, insert: lead + text }, userEvent: "input.lantern", scrollIntoView: true,
    ...(ai ? { annotations: [isolateHistory.of("full"), aiWrote.of({ ...ai, parts: [[from, from + text.length]] })] } : {}) });
  return { from: at + lead.length, to: at + lead.length + text.length };
}

/** What the actions need besides the task service. */
export interface PastDeps {
  /** Make a note with this name and text next to `from` (resolves to the path made, or null). */
  saveNote?(name: string, text: string, from: string): Promise<string | null>;
  noteOf(view: EditorView): string;
  /** Tell you something short (a notice). */
  say?(text: string): void;
}

/** Do one thing with one discussion of the list. False = nothing could be done (it says why where it matters). */
export function pastAct(t: TaskService, deps: PastDeps, view: EditorView, row: PastRow, act: PastAct): boolean {
  const live = row.talk !== undefined && row.to !== undefined;
  const rec = row.key ? t.history.store.get(row.key) : undefined;
  // Its text went a moment ago: kept as one with no place from now on, not only at the next saving
  const open = live || !row.key ? undefined : t.history.talkOf(row.key), tab = open !== undefined && t.follow.floats.has(open);
  if (open !== undefined && (act === "relink" || act === "answer")) {
    const asked = t.desk.liveOf(open)?.state;
    if (asked === "queued" || asked === "running") { deps.say?.(T("AI 还在回答，等它答完再关联", "AI is still answering: link it when the answer is back")); return false; }
    if (!tab) t.history.lose(open);
  }
  /** Linked in this note: one open in a tab goes on there as the same discussion. */
  const link = (on?: { from: number; to: number }) => {
    if (!tab) return relinkAt(view, reviveDeps(t, deps), row.key!, on);
    const r = new TalkTabs(t, { noteOf: v => deps.noteOf(v), lastEditor: () => view, say: s => deps.say?.(s), copy() { /* never without a note */ } }).link(open, on);
    return typeof r === "number" ? "ok" : r === "nowhere" ? "empty" : "no";
  };
  switch (act) {
    case "open": {
      if (!live) return false;
      view.dispatch({ selection: { anchor: row.to! }, effects: [openTask.of(null), openTalk.of(row.talk!), EditorView.scrollIntoView(row.to!, { y: "center" })], userEvent: "select.panel" });
      view.focus();
      return true;
    }
    case "question": {
      if (!row.request) return false;
      putLine(view, live ? row.to! : view.state.selection.main.head, row.request);
      return true;
    }
    case "answer": {
      if (!row.answer) return false;
      if (live) return t.put(view, row.talk!);
      // a lost one: its answer goes in at the cursor, and the discussion is reached from it again
      const round = [...(rec?.rounds ?? t.talks.get(row.talk ?? NaN)?.rounds ?? [])].reverse().find(x => !x.asked);
      if (!t.gate.pass(view, round, undefined, { again: () => { pastAct(t, deps, view, row, act); } })) return false;
      const r = putLine(view, view.state.selection.main.head, row.answer, { kind: "insert", ...(row.talk !== undefined ? { talk: row.talk } : {}), ...(row.key ? { key: row.key } : {}) });
      if (row.key) link(r);
      return true;
    }
    case "note": {
      const rounds = rec?.rounds ?? t.talks.get(row.talk ?? NaN)?.rounds;
      if (!rounds?.length || !deps.saveNote) return false;
      const from = deps.noteOf(view);
      void deps.saveNote(talkNoteName(row.request), talkNoteText(rounds, from, row.when), from).then(p => deps.say?.(p ? T("已存为笔记：", "Saved as a note: ") + p : T("没能存成笔记", "Could not save it as a note")));
      return true;
    }
    case "unlink": {
      if (!live) return false;
      if (row.key) t.history.unlink(row.talk!); else t.history.lose(row.talk!);
      takeOff(t, view, row.talk!);
      return true;
    }
    case "delete": {
      removeTalk(t, row);
      return true;
    }
    case "relink": {
      if (live || !row.key) return false;
      const r = link();
      if (r === "empty") deps.say?.(T("先把光标放到要关联的那段文字上（或选中它）", "Put the cursor on the text to link it to (or select it) first"));
      return r === "ok";
    }
  }
}

/** Its record goes, for good; notes are not changed. A request of it at work stops. withTraces = the records of what it wrote into notes go too. */
export function removeTalk(t: TaskService, what: { talk?: number; key?: string }, withTraces = false) {
  const key = what.key ?? (what.talk === undefined ? undefined : t.history.nameOf(what.talk));
  // Also as the talk it was before its place went: Ctrl+Z must not bring a deleted discussion back
  for (const talk of new Set([what.talk, key && t.history.talkOf(key), key && t.history.wasTalk(key)])) if (typeof talk === "number") { t.history.lose(talk); t.follow.floats.delete(talk); for (const v of [...t.places.views]) takeOff(t, v, talk); t.talks.remove(talk); }
  if (key) t.history.forget(key, withTraces);
}

/** The discussion leaves the note (its request at work is stopped; the note itself is not changed). */
function takeOff(t: TaskService, view: EditorView, talk: number) {
  for (const m of view.state.field(taskMarks, false) ?? []) if (t.board.get(m.id)?.talk === talk) t.board.remove(m.id);
  if (view.state.field(talkAnchors, false)?.some(a => a.talk === talk)) view.dispatch({ effects: unanchorTalk.of(talk) });
  if (view.state.field(talkUi, false)?.open.includes(talk)) view.dispatch({ effects: foldTalk.of(talk) });
  t.talks.remove(talk);
}

const reviveDeps = (t: TaskService, deps: PastDeps) => ({ history: t.history, board: () => t.board, talks: t.talks, noteOf: (v: EditorView) => deps.noteOf(v), placed: (id: number, from: number) => t.places.placed(id, from), carry: (from: number, to: number) => t.follow.carry(from, to) });
