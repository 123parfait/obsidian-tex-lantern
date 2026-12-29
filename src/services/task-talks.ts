// Discussions in the editors: which discussion a request goes on with (the line right above it), the answers you took
// found again in a reopened note, the line said before a request is sent, and what a discussion box shows.
// The editors and the discussion memory only: nothing is sent from here.
import { hasSvg } from "../core/drawing";
import type { DrawingHost } from "./drawings";
import { roundCount } from "../discuss/round-count";
import { EditorState, Transaction } from "@codemirror/state";
import { isolateHistory } from "@codemirror/commands";
import type { NumberGate } from "./number-gate";
import type { EditorView } from "@codemirror/view";
import type { Suggestion } from "../core";
import { aboutNote } from "../context/identity";
import { Embed, picturesNear } from "../context/images";
import { aiOffFor } from "../context/privacy";
import { type Round, type Talks, putAs } from "../discuss/talks";
import { asPut, forNote } from "../discuss/to-note";
import { selTarget } from "../editor/sel-guard";
import { gapAt, keepBreak } from "../editor/table-range";
import { clearEffect } from "../editor/state";
import { anchorTalk, talkAnchors, untouchedAnswer } from "../editor/talk-anchors";
import { draftOf } from "../editor/talk-draft";
import { swapOf, swapRounds, tookAt } from "../editor/task-undo";
import { foldTalk, talkBlocks } from "../editor/talk-ui";
import { taskMarks } from "../editor/task-marks";
import type { TaskBoard } from "../tasks/board";
import type { Task } from "../tasks/types";
import type { CoachSettings } from "../settings/settings";
import { changeIn } from "./ask";
import { PicsLine, SENDS, offHere, picturesLine, sendsLine } from "../editor/send-line";
import { aiWrote } from "../editor/trace-mark";
import { reviewOver, reviewThing, thingOver } from "../editor/thing-over";
import type { ChangeOwner } from "../editor/change-review";
import { handsOf } from "./thing-talk";
import { type TalkView, restsOf, waitsForYou } from "./talk-view";
export type { TalkView } from "./talk-view";

/** The input side of the discussions (task-follow.ts). */
export interface TalkInput { /** Discussions with no place in an open note. */ floats: ReadonlySet<number>; queued(talk: number): string | undefined; heldIn(talk: number): TalkView["held"]; drafts: Map<number, string> }

/** What the discussions need from the app. */
export interface DeskHost {
  settings(): CoachSettings;
  noteOf(state: EditorState): string;
  /** The AI in use can see pictures: true, false, or undefined = not known yet. */
  seesPictures?(): boolean | undefined;
  /** About how many tokens these pictures cost with the AI in use (null = it does not say, or not known yet). */
  pictureTokens?(note: string, embeds: readonly Embed[]): number | null;
  /** An answer was put into the note from a discussion box (counted like Tab on a gray answer). */
  took?(kind: "quick" | "deep"): void;
  drawings?: DrawingHost;
}
/** Right before a round goes in: may it, as the notes stand now? (fresh-gate.ts) */
export type MayPut = (view: EditorView, talk: number, round: number, text: string | undefined, again: () => boolean) => boolean;

export class TalkDesk {
  constructor(private board: () => TaskBoard, private talks: Talks, private host: DeskHost, private input?: () => TalkInput, private may?: MayPut, private numbers?: NumberGate) {}

  /**
   * The discussion a request at `at` goes on with: the line right above it (no empty line between) holds a request
   * or an answer you took, and nothing stands before the request on its own line. undefined = a new discussion.
   */
  talkAbove(state: EditorState, at: number): number | undefined {
    const doc = state.doc, line = doc.lineAt(at);
    if (line.number < 2 || doc.sliceString(line.from, at).trim()) return undefined;
    const above = doc.line(line.number - 1);
    if (!above.text.trim()) return undefined;
    const on = (to: number) => to >= above.from && to <= above.to;
    const m = state.field(taskMarks, false)?.find(x => on(x.to));
    const t = m && this.board().get(m.id);
    if (t) return t.talk;
    const a = state.field(talkAnchors, false)?.find(x => on(x.to));
    return a && this.talks.get(a.talk) ? a.talk : undefined;
  }

  /** A note opened again: the answers you took there are found by their text (only where it stands once). */
  findAnswers(view: EditorView, not: (talk: number) => boolean = () => false) {
    if (!this.talks.size) return;
    const state = view.state, note = this.host.noteOf(state), have = state.field(talkAnchors, false);
    if (!note || !have) return;
    const doc = state.doc.toString(), effects = [];
    for (const talk of this.talks.inNote(note)) {
      const text = this.talks.lastTaken(talk.id);
      if (!text || have.some(a => a.talk === talk.id) || not(talk.id)) continue;
      const at = doc.indexOf(text);
      if (at >= 0 && doc.indexOf(text, at + 1) < 0) effects.push(anchorTalk.of({ talk: talk.id, from: at, to: at + text.length }));
    }
    if (effects.length) view.dispatch({ effects });
  }

  /**
   * Gray text that would send a request (";;request", Tab): one more line says what goes along with it, or, where AI
   * is off, it says so instead and nothing can be sent.
   */
  sendLine(state: EditorState, items: Suggestion[]): Suggestion[] {
    const first = items[0];
    if (!first || !SENDS.includes(first.id)) return items;
    const s = this.host.settings(), note = this.host.noteOf(state);
    if (aiOffFor(note, s.aiOffPaths)) return [offHere(first), ...items.slice(1).filter(x => !SENDS.includes(x.id))];
    const target = state.field(selTarget, false), head = state.selection.main.head;
    const onSel = !!target && head > target.to && head <= target.end; // a request about selected text opens its own discussion
    const talk = first.task === undefined && !onSel ? this.talkAbove(state, first.from) : undefined;
    const rounds = talk === undefined ? -1 : roundCount(this.talks.get(talk)?.rounds ?? []);
    const line = sendsLine(aboutNote(note, state.doc, first.from, s.aiContext), rounds);
    const withLine = (x: Suggestion, more = "") => { const all = [line, more].filter(Boolean).join("\n"); return all ? { ...x, sends: all } : x; };
    const near = first.id === "ask-deep" && first.task === undefined && !onSel ? picturesNear(state.doc, first.from, first.pos).send : [];
    if (!near.length) return [withLine(first), ...items.slice(1)];
    // Pictures near a ";;;" request: said before anything goes, and the first time you choose what happens to them
    const blind = this.host.seesPictures?.() === false, tokens = blind ? null : this.host.pictureTokens?.(note, near) ?? null;
    const say = (how: PicsLine) => picturesLine(near.length, how, tokens);
    if (blind) return [withLine(first, say("blind")), ...items.slice(1)];
    if (s.aiImages !== "ask") return [withLine(first, say(s.aiImages === "always" ? "set-always" : "set-never")), ...items.slice(1)];
    const choices = (["once", "always", "none"] as const).map(pics => ({ ...withLine(first, say(pics)), pics }));
    return [...choices, ...items.slice(1)];
  }

  /** The newest request of a discussion still on the board (at work, or its answer waiting), if any. */
  liveOf(talk: number): Task | undefined {
    let live: Task | undefined;
    for (const t of this.board().list()) if (t.talk === talk && (!live || t.id > live.id)) live = t;
    return live;
  }

  /** Where a discussion stands in an editor: the end of its request, or of the answer you took (null = not there). */
  standsAt(state: EditorState, talk: number): { talk: number; to: number } | null {
    const at = state.field(taskMarks, false)?.find(m => this.board().get(m.id)?.talk === talk) ?? state.field(talkAnchors, false)?.find(a => a.talk === talk);
    return at ? { talk, to: at.to } : null;
  }
  /**
   * This request has a discussion drawn at it, open or folded: then the discussion says how it is going and shows its
   * answers, and the old gray answer is never drawn there. What you are typing after an answer keeps its own hint.
   */
  boxOf(state: EditorState, s?: Suggestion): "open" | "folded" | undefined {
    const t = s?.task === undefined || !["task", "task-run", "task-queue", "task-ask", "task-need", "task-error"].includes(s.id) ? undefined : this.board().get(s.task);
    const b = t === undefined ? undefined : talkBlocks(state, { talkOf: id => this.board().get(id)?.talk, view: x => this.view(x) }).find(x => x.talk === t.talk);
    if (!b || !t) return undefined;
    if (b.open) return "open";
    // Folded: a discussion written as a deep ";;;" request never falls back to the old gray answer (user, 12-18).
    // A quick ";;" keeps its compact gray text and version keys, as before
    const m = state.field(taskMarks, false)?.find(x => x.id === t.id);
    return m && changeIn(state.doc.sliceString(m.from, m.to), this.host.settings().askTrigger)?.deep ? "folded" : undefined;
  }

  /**
   * "Put into note": a round (the chosen one when none is named), or only `text` out of it. While its request still
   * stands in the note, the answer takes the place of that request, as with Tab on it. Once an answer of the
   * discussion is in the note, more goes in below that answer, as its own paragraph: nothing you wrote is ever
   * replaced. Either way it is one step to undo, and the box folds.
   */
  put(view: EditorView, talk: number, index?: number, text?: string): boolean {
    const tk = this.talks.get(talk), i = index ?? this.talks.picked(talk), r = tk?.rounds[i], 
      words = r ? forNote(text ?? (draftOf(talk, r.answer) || r.answer), r).trim() : ""; // a whole round goes in as you edited it (sentences changed or ignored); a number found nowhere never does
    if (!tk || !r || r.asked || !words) return false;
    // AI asked you something and no round was chosen: there is no answer to take yet
    if (index === undefined && tk.pick === undefined && tk.rounds[tk.rounds.length - 1]?.asked) return false;
    if (this.may && !this.may(view, talk, i, text, () => this.put(view, talk, i, text))) return false; // a note it rests on was changed: you are asked
    // A sketch in it is kept as a picture first; the text that shows it goes in then
    if (hasSvg(words) && this.host.drawings) { void this.host.drawings.save(words, tk.note, r.request).then(t => { if (t !== null) this.put(view, talk, i, t); }); return true; }
    // The request this round answered: while it still stands in the note with its answer ready, the answer takes its place
    const live = this.board().get(r.task), m = live && view.state.field(taskMarks, false)?.find(x => x.id === live.id);
    if (!live || !m || live.loose || live.state !== "ready") return (text === undefined && this.review(view, talk, i, words)) || this.putOver(view, talk, tk.rounds, r, words) || this.putBelow(view, talk, r, words);
    // A table or a drawing was selected: what changes in it is shown first, here as with Tab
    if (m.sel !== undefined && text === undefined && reviewThing(view, m.sel, view.state.sliceDoc(m.sel, m.from), words, { owner: live.id, hands: this.hands(live.id, view.state.sliceDoc(m.sel, m.from)), drop: { from: m.from, to: m.to }, cells: live.cells, nodes: live.nodes })) return true;
    const from = m.sel ?? m.from, gap = m.sel !== undefined || live.math ? null : gapAt(view.state.doc, from, m.to, words),
      insert = m.sel === undefined ? (gap?.lead ?? "") + words + (gap?.tail ?? "") : keepBreak(view.state.sliceDoc(from, m.from), words);
    // Your own text goes: numbers it had and the answer has not, or the other way round, are named first (number-gate.ts)
    if (m.sel !== undefined && this.numbers?.pass({ old: view.state.sliceDoc(from, m.from), neu: insert, asked: tk.rounds.map(x => x.request).join("\n"), r, text }, () => this.put(view, talk, i, text), () => view.focus()) === false) return false;
    // Put in from somewhere else (the side-by-side panel): the cursor and what you see stay where you are writing
    const here = view.state.selection.main.head, stay = here < view.state.doc.lineAt(from).from || here > view.state.doc.lineAt(m.to).to;
    // Selected text: the request typed after it goes first, outside undo (one undo then gives back the text alone)
    if (m.sel !== undefined) view.dispatch({ changes: { from: m.from, to: m.to }, annotations: Transaction.addToHistory.of(false) });
    view.dispatch({ changes: { from, to: m.sel !== undefined ? m.from : m.to, insert }, ...(stay ? {} : { selection: { anchor: from + insert.length }, scrollIntoView: true }), effects: [clearEffect.of(null), ...(m.sel === undefined ? tookAt(view, live.id, talk, from, from + insert.length) : [])],
      userEvent: "input.complete", annotations: [isolateHistory.of("full"), aiWrote.of({ talk, round: i, kind: m.sel !== undefined ? "rewrite" : "insert", ...(m.sel !== undefined ? { before: view.state.sliceDoc(from, m.sel !== undefined ? m.from : m.to) } : {}) })] });
    this.talks.wentIn(talk, r);
    this.host.took?.(live.mode);
    this.board().remove(live.id);
    view.dispatch({ effects: [anchorTalk.of({ talk, from, to: from + insert.length }), foldTalk.of(talk)] });
    view.focus();
    return true;
  }

  /**
   * The answer taken from this discussion still stands in the note as it was (you did not change it): the round put in
   * now takes its place. One undo gives the old one back. (User, 12-18: changing one AI answer anywhere in a note.)
   */
  private putOver(view: EditorView, talk: number, rounds: Round[], r: Round, insert: string): boolean {
    const a = untouchedAnswer(view.state, talk, rounds);
    if (!a) return false;
    const old = view.state.doc.sliceString(a.from, a.to), here = view.state.selection.main.head;
    const stay = here < view.state.doc.lineAt(a.from).from || here > view.state.doc.lineAt(a.to).to;
    const out = rounds.filter(x => x !== r && x.taken && asPut(x) === old), swap = swapOf(talk, r, out);
    view.dispatch({ changes: { from: a.from, to: a.to, insert }, ...(stay ? {} : { selection: { anchor: a.from + insert.length }, scrollIntoView: true }), userEvent: "input.complete",
      annotations: [isolateHistory.of("full"), aiWrote.of({ talk, round: rounds.indexOf(r), kind: "insert" })], effects: [anchorTalk.of({ talk, from: a.from, to: a.from + insert.length }), foldTalk.of(talk), swapRounds.of(swap)] });
    this.talks.wentIn(talk, r, undefined, out);
    this.host.took?.("deep");
    view.focus();
    return true;
  }

  /** The table or drawing of the discussion, and this answer is it anew: what changes is shown over it first (editor/thing-over.ts). */
  hands(owner: ChangeOwner, now: string) { return handsOf(owner, now, this.talks, this.board()); }
  private review(view: EditorView, talk: number, i: number, answer: string): boolean {
    const t = thingOver(view.state, talk, answer);
    return !!t && reviewOver(view, t, answer, { owner: { talk, round: i }, hands: this.hands({ talk, round: i }, view.state.sliceDoc(t.from, t.to)) });
  }
  /** What taking it changes for the rounds, for its undo (null = it went where the discussion does not stand). */
  swapOver(talk: number, round: number, text: string) { const r = this.talks.get(talk)?.rounds[round]; return r && !this.input?.().floats.has(talk) ? swapOf(talk, r, [], putAs(r, text)) : null; }
  /** …and you took it: it stands at [from, to) now. */
  tookOver(view: EditorView, talk: number, round: number, from: number, to: number) {
    const r = this.talks.get(talk)?.rounds[round];
    if (!r) return;
    this.talks.wentIn(talk, r, view.state.sliceDoc(from, to));
    this.host.took?.("deep");
    // (one with no place of its own, put over what you selected from its tab, keeps none: 关联 is what links it)
    if (!this.input?.().floats.has(talk)) view.dispatch({ effects: [anchorTalk.of({ talk, from, to }), foldTalk.of(talk)] });
  }

  private putBelow(view: EditorView, talk: number, r: Round, insert: string): boolean {
    const doc = view.state.doc, a = view.state.field(talkAnchors, false)?.find(x => x.talk === talk);
    if (!a) return false;
    const line = doc.lineAt(a.to), next = line.number < doc.lines ? doc.line(line.number + 1).text.trim() : "";
    const from = line.to + 2, to = from + insert.length;
    const here = view.state.selection.main.head, stay = here < doc.lineAt(a.from).from || here > line.to, swap = swapOf(talk, r);
    view.dispatch({ changes: { from: line.to, insert: "\n\n" + insert + (next ? "\n" : "") }, ...(stay ? {} : { selection: { anchor: to }, scrollIntoView: true }), userEvent: "input.complete",
      annotations: [isolateHistory.of("full"), aiWrote.of({ talk, kind: "insert", parts: [[from, to]] })], effects: [anchorTalk.of({ talk, from: a.from, to }), foldTalk.of(talk), swapRounds.of(swap)] });
    this.talks.wentIn(talk, r);
    this.host.took?.("deep");
    view.focus();
    return true;
  }

  /** Another round is the chosen one (to = its place, or one step: the answer before or after). */
  pick(talk: number, to: number | "prev" | "next", redraw: (talk: number) => void): boolean {
    const tk = this.talks.get(talk);
    if (!tk) return false;
    let i = typeof to === "number" ? to : this.talks.picked(talk);
    if (typeof to !== "number") do { i += to === "prev" ? -1 : 1; } while (tk.rounds[i]?.asked);
    if (!this.talks.pick(talk, i)) return false;
    // A round of the request still in the note: that is the answer Tab takes there
    const live = this.liveOf(talk), r = tk.rounds[i], v = live && r.task === live.id ? live.versions.lastIndexOf(r.answer) : -1;
    if (live && v >= 0) live.shown = v;
    if (live) this.board().touch(live.id); else redraw(talk);
    return true;
  }

  view(talk: number): TalkView {
    const live = this.liveOf(talk), at = this.talks.picked(talk), input = this.input?.();
    const rounds = (this.talks.get(talk)?.rounds ?? []).map((r, i) => ({ request: r.request, answer: r.answer, taken: r.taken, asked: !!r.asked, quote: r.quote ?? "", shown: i === at, own: !!live && !live.loose && r.task === live.id, ...restsOf(r) }));
    return { talk, rounds, seen: this.talks.seenIn(talk), unread: !!this.talks.get(talk)?.unread, asks: waitsForYou(live?.asked, live ? undefined : rounds.at(-1)),
      queued: input?.queued(talk), held: [...(input?.heldIn(talk) ?? [])], draft: !!input?.drafts.get(talk)?.trim(),
      ...(live ? { live: { id: live.id, state: live.state, mode: live.mode, partial: live.partial, error: live.error, startedAt: live.startedAt, asked: live.asked, partly: live.partly,
        asking: live.asking, round: live.round, loose: live.loose, quote: live.quote } } : {}) };
  }
}
