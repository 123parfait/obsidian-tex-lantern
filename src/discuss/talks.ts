// The discussion layer: what each discussion remembers. Every request opens a discussion where it stands; a request
// typed right below it (no empty line between) goes on with it. A discussion remembers only its own back-and-forth
// (what was asked, what came back): discussions never share memory, the note itself is the only way between them.
// Kept in memory; deep ones are also kept on this device by discuss/history.ts (told through `changed`). No Obsidian, no editor here.

import type { KeptRound } from "./round-format";
export type { ReadPart } from "./round-format";
import type { Review } from "../core/review";
import type { Mark } from "../core/source";
import { newRoundId, timeOf } from "./round-id";
import { movedSources } from "./round-merge";
import { later, markTaken } from "./last-wins";
import { PINS_MAX, RECALL_ANSWER, clip } from "./choose";
import { type Recall, type RecallHow, recallOf } from "./recall";
import { asPut, forNote, stood } from "./to-note";

/** One round: what was asked and what came back (as it is kept, round-format.ts), and the task that asked it. */
export interface Round extends KeptRound { readonly task: number }

/** More about a round that came back. */
export interface RoundMore extends Pick<KeptRound, "asked" | "lacks" | "quote" | "read" | "sources" | "marks" | "stands" | "loose" | "think" | "partly" | "along" | "brought" | "lines" | "rules" | "saw"> { deep?: boolean; scope?: string }

export interface Talk {
  readonly id: number;
  note: string;
  rounds: Round[];
  /** What AI read in the pictures of its last deep request (reused by later rounds; the pictures are not sent again). */
  seen: string;
  /** Its last request was a deep one (";;;"): going on with it from its box is deep as well. */
  deep: boolean;
  /** An answer came back in its box and you have not opened it since. */
  unread: boolean;
  /** The round you chose (the one "put into note" takes); left out = the newest answer. */
  pick?: number;
  /** Last time something happened in it (for letting the oldest go first). */
  usedAt: number;
  /** The 「笔记范围」 range its last request went with (follow-ups go on with it). */
  scope?: string;
}

export { type Recall, bareParts } from "./recall";
export { PINS_MAX, RECALL_ANSWER, RECALL_LAST, RECALL_TOTAL, RECALL_WHOLE, clip, pickRounds } from "./choose";
/** All discussions together keep about this many characters in memory; past that the oldest finished ones are let go (what is kept on this device stays). */
export const KEEP_TOTAL = 3_000_000;

/** What stands in the note, when that is not the answer itself. */
export const putAs = (r: Pick<KeptRound, "answer" | "marks">, put?: string) => { const text = put?.trim(); return text && text !== asPut(r) ? text : undefined; };

const sizeOf = (t: Talk) => t.rounds.reduce((n, r) => n + r.request.length + r.answer.length, t.seen.length);

export class Talks {
  private talks = new Map<number, Talk>();
  constructor(private opts: { now?: () => number; keep?: number; busy?: (talk: number) => boolean; changed?: (talk: number) => void; stay?: (talk: number) => boolean } = {}) {}
  private told(id: number) { this.opts.changed?.(id); }

  private now() { return this.opts.now ? this.opts.now() : Date.now(); }

  get(id: number): Talk | undefined { return this.talks.get(id); }
  list(): Talk[] { return [...this.talks.values()]; }
  get size(): number { return this.talks.size; }

  /** A round came back (task = who asked it). The discussion is opened when it is its first round. Every round stays, however many there are. */
  answered(id: number, note: string, task: number, request: string, answer: string, more: RoundMore = {}) {
    let t = this.talks.get(id);
    if (!t) { t = { id, note, rounds: [], seen: "", deep: false, unread: false, usedAt: 0 }; this.talks.set(id, t); }
    t.deep = !!more.deep;
    if (more.scope) t.scope = more.scope;
    t.pick = undefined; // a new round: it is the one chosen again
    // Always later than the round before it, also when that one came from a device whose clock is ahead
    t.rounds.push({ id: newRoundId(Math.max(this.now(), ...t.rounds.map(r => timeOf(r) + 1))), task, request, answer, taken: false, ...(more.asked ? { asked: true } : {}), ...(more.lacks ? { lacks: more.lacks } : {}), ...(more.quote ? { quote: more.quote } : {}), ...(more.read?.length ? { read: more.read } : {}),
      ...(more.sources?.length ? { sources: more.sources } : {}), ...(more.marks ? { marks: more.marks } : {}), ...(more.stands?.length ? { stands: more.stands } : {}), ...(more.loose?.length ? { loose: more.loose } : {}), ...(more.think ? { think: more.think } : {}), ...(more.partly ? { partly: true } : {}), ...(more.along?.length ? { along: more.along } : {}), ...(more.brought?.length ? { brought: more.brought } : {}), ...(more.lines?.length ? { lines: more.lines } : {}), ...(more.rules ? { rules: more.rules } : {}), ...(more.saw ? { saw: more.saw } : {}) });
    t.usedAt = this.now();
    this.told(id);
    this.trim(id);
  }

  /** A discussion kept on this device comes back as talk `id` (its rounds now belong to task `task`; none = taken). */
  revive(id: number, note: string, task: number, from: { rounds: readonly Omit<Round, "task">[]; seen: string; pick?: number; deep: boolean }) {
    const was = this.talks.get(id)?.rounds; // brought back under its own number: a round keeps the task that asked it (Ctrl+Z goes by it)
    const t: Talk = { id, note, rounds: from.rounds.map(r => ({ ...r, task: (r.id && was?.find(x => x.id === r.id)?.task) || task })), seen: from.seen, deep: from.deep, unread: false, usedAt: this.now(), ...(from.pick !== undefined ? { pick: from.pick } : {}) };
    this.talks.set(id, t);
  }

  /** A task's answer went into the note: its last round counts as taken (the answer kept, the request line gone). */
  taken(id: number, task: number, answer?: string, put?: string) {
    const t = this.talks.get(id);
    if (!t) return;
    for (let i = t.rounds.length - 1; i >= 0; i--) {
      const r = t.rounds[i];
      if (r.task !== task) continue;
      // A piece taken first: the round that is taken is the answer as it stood (what went in counts)
      if (answer === undefined || r.answer.endsWith(answer) || r.answer === answer) { markTaken(r, true, this.now(), putAs(r, put)); break; }
    }
    t.usedAt = this.now();
    this.told(id);
  }

  /** This round went into the note from the box (`put` = as it stands there), in place of `out`: kept at once, so that it does not wait there again after a restart. */
  wentIn(id: number, r: { taken: boolean } & Pick<KeptRound, "answer" | "marks">, put?: string, out: readonly { taken: boolean }[] = []) {
    for (const x of out) if (x !== r) markTaken(x, false, this.now());
    markTaken(r, true, this.now(), putAs(r, put));
    this.told(id);
  }

  /** Rounds (by id) whose words stand in the note from now on, and those that do not any more: kept that way, so after a restart none is taken for an answer that still waits. */
  stands(id: number, on: readonly string[], off: readonly string[], puts: Readonly<Record<string, string>> = {}) {
    const t = this.talks.get(id);
    if (!t) return;
    for (const r of t.rounds) if (r.id && (on.includes(r.id) || off.includes(r.id))) markTaken(r, on.includes(r.id), this.now(), puts[r.id]);
    t.usedAt = this.now();
    this.told(id);
  }

  /** Ctrl+Z gave back a request whose answer was taken: that round is not taken any more. */
  untaken(id: number, task: number) {
    const t = this.talks.get(id);
    const r = t && [...t.rounds].reverse().find(x => x.task === task && x.taken);
    if (!r) return;
    markTaken(r, false, this.now());
    this.told(id);
  }

  /**
   * A task ended. Its answer went in: all its rounds stay (they led to it). It did not (cancelled, its request
   * deleted or changed): what it was told is not remembered. A discussion that has nothing left is gone.
   */
  ended(id: number, task: number) {
    const t = this.talks.get(id);
    if (!t) return;
    if (!t.rounds.some(r => r.task === task && r.taken)) t.rounds = t.rounds.filter(r => r.task !== task);
    // A new discussion in a tab (`stay`) stays while it has nothing yet: its first question may simply be asked again
    if (!t.rounds.length && !this.opts.stay?.(id)) this.talks.delete(id);
    this.told(id);
  }

  /** What a discussion sends back to AI with a question (recall.ts). */
  recall(id: number, how: RecallHow<Round> = {}): Recall[] { return recallOf(this.talks.get(id)?.rounds ?? [], how); }

  /** Which round is chosen: the one you picked, else the newest answer (-1 = it has no answer yet). */
  picked(id: number): number {
    const t = this.talks.get(id);
    if (!t) return -1;
    if (t.pick !== undefined && t.rounds[t.pick] && !t.rounds[t.pick].asked) return t.pick;
    for (let i = t.rounds.length - 1; i >= 0; i--) if (!t.rounds[i].asked) return i;
    return -1;
  }
  /** Choose a round (an answer, never a question of AI's). */
  pick(id: number, index: number): boolean {
    const t = this.talks.get(id);
    if (!t || !t.rounds[index] || t.rounds[index].asked) return false;
    t.pick = index;
    this.told(id);
    return true;
  }

  /** 固定: this round goes along with every question (again: no longer). "full" = there are PINS_MAX already. */
  pin(id: number, index: number): "on" | "off" | "full" | "no" {
    const t = this.talks.get(id), r = t?.rounds[index];
    if (!t || !r) return "no";
    if (!r.pin && t.rounds.filter(x => x.pin).length >= PINS_MAX) return "full";
    t.rounds[index] = { ...r, pin: !r.pin, pinAt: later(this.now(), r.pinAt) };
    this.told(id);
    return r.pin ? "off" : "on";
  }

  /** 「用 88 ℃」: what goes in in place of a marked number. One that is in the note already stays there as it is. Which discussion it was, or none. */
  use(all: readonly Mark[], these: readonly { mark: Mark; use?: string }[]): number | undefined {
    for (const t of this.talks.values()) {
      const i = t.rounds.findIndex(r => r.marks === all), r = t.rounds[i];
      if (!r) continue;
      const marks = all.map(m => { const x = these.find(y => y.mark === m); if (!x) return m; const { use: _, ...rest } = m; return x.use ? { ...rest, use: x.use } : rest; });
      t.rounds[i] = { ...r, marks, ...(r.taken ? { put: stood(r) } : {}) };
      this.told(t.id);
      return t.id;
    }
    return undefined;
  }

  /** 「复核」: what a second look said of a round (by its id), or none any more. One that is in the note already stays there as it is. */
  reviewed(id: number, round: string, review: Review | undefined): boolean {
    const t = this.talks.get(id), i = t?.rounds.findIndex(r => r.id === round) ?? -1, r = t?.rounds[i];
    if (!t || !r) return false;
    const { review: _, ...rest } = r;
    t.rounds[i] = { ...rest, ...(review ? { review } : {}), ...(r.taken ? { put: stood(r) } : {}) };
    this.told(id);
    return true;
  }

  /** An answer came back in the box of a discussion (not at a request line): said on its line until you open it. */
  unread(id: number, on: boolean) { const t = this.talks.get(id); if (t) t.unread = on; }

  /** AI read pictures for a deep request of this discussion: kept for its later rounds (the newest reading replaces the older). */
  saw(id: number, seen: string) { const t = this.talks.get(id); if (t && seen) { t.seen = clip(seen, RECALL_ANSWER); this.told(id); } }
  seenIn(id: number): string { return this.talks.get(id)?.seen ?? ""; }

  /** The answer taken last in a discussion, as it went into the note (to find it again when that is opened again), or "". */
  lastTaken(id: number): string {
    const t = this.talks.get(id);
    for (let i = (t?.rounds.length ?? 0) - 1; i >= 0; i--) if (t?.rounds[i].taken && !t.rounds[i].asked) return stood(t.rounds[i]);
    return "";
  }

  /** The round of a task that gave this answer (what it rests on), and that answer as it goes into a note. */
  roundOf(id: number, task: number, answer: string): Round | undefined { return this.talks.get(id)?.rounds.find(r => r.task === task && !r.asked && r.answer === answer); }
  /** For a task: the round of the answer it shows, and the last one in which AI only said something. */
  ofTask<T extends { id: number; talk: number }>(answerOf: (t: T) => string) {
    return { roundOf: (t: T) => this.roundOf(t.talk, t.id, answerOf(t)), askedOf: (t: T) => this.talks.get(t.talk)?.rounds.filter(r => r.task === t.id && r.asked).pop() };
  }
  forNote(id: number, task: number, answer: string): string { return forNote(answer, this.roundOf(id, task, answer) ?? { answer }); }

  inNote(note: string): Talk[] { return this.list().filter(t => t.note === note); }
  remove(id: number) { this.talks.delete(id); }
  moved(from: string, to: string) {
    for (const t of this.talks.values()) { if (t.note === from) t.note = to; const r = movedSources(t.rounds, from, to); if (r) t.rounds = t.rounds.map((x, i) => ({ ...r[i], task: x.task })); }
  }
  deleted(note: string) { for (const t of this.list()) if (t.note === note) this.talks.delete(t.id); }
  clear() { this.talks.clear(); }

  /**
   * Too much kept: the discussions untouched longest go first. Never one still at work (a request running or
   * waiting, an answer not taken yet): those are not finished. Never the one just used, however long it is.
   */
  private trim(used: number) {
    const keep = this.opts.keep ?? KEEP_TOTAL;
    let total = 0;
    for (const t of this.talks.values()) total += sizeOf(t);
    if (total <= keep) return;
    for (const t of this.list().sort((a, b) => a.usedAt - b.usedAt)) {
      if (total <= keep) return;
      if (t.id === used || this.opts.busy?.(t.id)) continue;
      total -= sizeOf(t);
      this.talks.delete(t.id);
    }
  }
}
